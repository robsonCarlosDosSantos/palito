// Tela "Autoria de peças" (WEB_TOOL.md): carrega uma peça local, valida com o mesmo código do build,
// mostra a peça sobre o corpo-fantasma e numa grade com todas as animações e 3 personagens de teste.
import {
  frameCount,
  renderCharacter,
  sampleFrame,
  type Animation,
  type Catalog,
  type Character,
} from "@palito/core";
import { createValidators } from "@palito/validate";
import {
  CATEGORIES,
  checkPart,
  ghostWith,
  groupParts,
  wearing,
  type CheckedPart,
  type LoadedFile,
  type PartFolder,
} from "./authoring-core.ts";
import { localName, t } from "./i18n.ts";
import type { Store } from "./store.ts";
import { makeZip } from "./zip.ts";

const GHOST_SKIN = "#c9d6e8";
const TEST_SLUGS = ["leo", "nina", "kai"];
const GRID_FRAMES = 8;
const POLL_MS = 1000;
const REF_LINES =
  `<g opacity=".7"><path d="M-10 32 H210 M-10 80 H210 M-10 296 H210" fill="none" stroke="#e8443a" stroke-width="1" stroke-dasharray="4 4"/>` +
  `<path d="M100 -40 V316" fill="none" stroke="#e8443a" stroke-width="1" stroke-dasharray="2 6"/></g>`;

const templateModules = import.meta.glob<string>("../../../tools/templates/*/*", {
  query: "?raw",
  import: "default",
  eager: true,
});

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// --- leitura de arquivos (arrastar, escolher, File System Access) ---

async function readEntry(entry: FileSystemEntry, out: LoadedFile[], depth = 0): Promise<void> {
  if (depth > 4) return;
  if (entry.isFile) {
    const file = await new Promise<File>((res, rej) =>
      (entry as FileSystemFileEntry).file(res, rej),
    );
    out.push({ path: entry.fullPath.replace(/^\//, ""), text: await file.text() });
  } else if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((res, rej) =>
        reader.readEntries(res, rej),
      );
      if (!batch.length) break;
      for (const e of batch) await readEntry(e, out, depth + 1);
    }
  }
}

const wanted = (name: string): boolean => name === "def.json" || /\.svg$/i.test(name);

interface DirHandle {
  name: string;
  kind: "directory";
  values(): AsyncIterable<DirHandle | FileHandle>;
}
interface FileHandle {
  name: string;
  kind: "file";
  getFile(): Promise<File>;
}
type DirPicker = () => Promise<DirHandle>;

async function readHandle(
  dir: DirHandle,
  prefix: string,
  out: { path: string; file: File }[],
  depth = 0,
): Promise<void> {
  if (depth > 3) return;
  for await (const h of dir.values()) {
    if (h.kind === "file") {
      if (wanted(h.name)) out.push({ path: prefix + h.name, file: await h.getFile() });
    } else if (!h.name.startsWith(".") && h.name !== "node_modules") {
      await readHandle(h, `${prefix}${h.name}/`, out, depth + 1);
    }
  }
}

// --- tela ---

export interface AuthoringOptions {
  catalog: Catalog;
  examples: { slug: string; character: Character }[];
  store: Store;
  animations: Animation[];
}

export function mountAuthoring(root: HTMLElement, opts: AuthoringOptions): void {
  const { catalog: base, examples, store, animations } = opts;
  const validators = createValidators();
  const testChars = TEST_SLUGS.map((s) => examples.find((e) => e.slug === s))
    .filter((e): e is { slug: string; character: Character } => !!e)
    .concat(examples)
    .slice(0, 3);
  const supportsPicker =
    typeof (window as { showDirectoryPicker?: unknown }).showDirectoryPicker === "function";

  root.innerHTML = `<div class="wrap">
    <h2 data-a="title"></h2>
    <p class="muted" data-a="hint"></p>
    <div class="drop" id="a-drop" tabindex="0">
      <p data-a="drop"></p>
      <div class="row">
        <button id="a-watch" ${supportsPicker ? "" : "hidden"}></button>
        <label class="filebtn"><span data-a="pickFolder"></span><input type="file" id="a-folder" webkitdirectory multiple hidden></label>
        <label class="filebtn"><span data-a="pickFiles"></span><input type="file" id="a-files" accept=".json,.svg,application/json,image/svg+xml" multiple hidden></label>
      </div>
      <p class="muted" id="a-status" aria-live="polite"></p>
    </div>
    <div class="row">
      <label class="inline"><span data-a="template"></span>
        <select id="a-tplcat"></select></label>
      <button id="a-tpl" data-a="templateBtn"></button>
    </div>
    <div id="a-result" hidden>
      <div class="row" id="a-pick"></div>
      <h3 id="a-name"></h3>
      <ul class="problems" id="a-problems"></ul>
      <p class="ok" id="a-ok"></p>
      <div class="authgrid">
        <figure class="solo"><svg id="a-solo" viewBox="-10 -40 220 356" role="img"></svg><figcaption data-a="solo"></figcaption></figure>
        <div class="authside">
          <div class="row">
            <label class="inline" id="a-colorlab"><span data-a="color"></span><input type="color" id="a-color"></label>
            <label class="inline"><input type="checkbox" id="a-lines" checked><span data-a="lines"></span></label>
          </div>
          <div class="row" id="a-chars" role="group"></div>
          <div class="framegrid" id="a-grid"></div>
        </div>
      </div>
    </div>
  </div>`;

  const $ = <T extends HTMLElement = HTMLElement>(id: string): T =>
    root.querySelector<T>(`#a-${id}`)!;

  let parts: PartFolder[] = [];
  let selected = 0;
  let checked: CheckedPart | null = null;
  let color: string | undefined;
  let charIndex = 0;
  let watchTimer: number | undefined;
  let lastSignature = "";
  let source = "";

  function texts(): void {
    root
      .querySelectorAll<HTMLElement>("[data-a]")
      .forEach((n) => (n.textContent = t(`author.${n.dataset.a!}`)));
    $("watch").textContent = watchTimer ? t("author.stopWatch") : t("author.watch");
    $("tplcat").innerHTML = CATEGORIES.map(
      (c) => `<option value="${c}">${esc(t(`tab.${c}`))}</option>`,
    ).join("");
    $("solo").setAttribute("aria-label", t("author.solo"));
    $("chars").setAttribute("aria-label", t("author.testChars"));
  }

  function setStatus(msg: string): void {
    $("status").textContent = msg;
  }

  function load(files: LoadedFile[], from: string): void {
    source = from;
    const prevDir = parts[selected]?.dir;
    parts = groupParts(files);
    if (!parts.length) {
      $("result").hidden = true;
      setStatus(t("author.noDef"));
      return;
    }
    const keep = parts.findIndex((p) => p.dir === prevDir);
    selected = keep >= 0 ? keep : 0;
    analyze();
  }

  function analyze(): void {
    const part = parts[selected];
    if (!part) return;
    const prevId = checked?.result.id;
    checked = checkPart(base, part, validators.asset);
    const asset = checked.result.asset;
    if (!color || checked.result.id !== prevId) color = asset?.default_color ?? "#e8443a";
    draw();
  }

  function draw(): void {
    $("result").hidden = false;
    const time = new Date().toLocaleTimeString();
    setStatus(t("author.loaded", { source, n: parts.length, time }));
    $("pick").innerHTML =
      parts.length > 1
        ? parts
            .map(
              (p, i) =>
                `<button data-part="${i}" aria-pressed="${i === selected}">${esc(p.dir || "def.json")}</button>`,
            )
            .join("")
        : "";
    const r = checked!.result;
    const asset = r.asset;
    $("name").textContent = asset
      ? `${localName(asset.name, r.id!)} (${r.id}, ${t(`tab.${asset.category}`)})`
      : t("author.invalid");
    $("problems").innerHTML = r.problems.map((p) => `<li>${esc(p)}</li>`).join("");
    $("ok").textContent = r.problems.length
      ? ""
      : checked!.replaces
        ? t("author.okReplaces", { id: r.id! })
        : t("author.ok");
    const cat = checked!.catalog;
    const colorLab = $("colorlab");
    colorLab.hidden = !asset?.colorable;
    $<HTMLInputElement>("color").value = color ?? "#e8443a";
    if (!cat || !asset || !r.id) {
      $("solo").innerHTML = "";
      $("grid").innerHTML = "";
      $("chars").innerHTML = "";
      return;
    }
    const lines = $<HTMLInputElement>("lines").checked ? REF_LINES : "";
    const rest = sampleFrame(animations[0]!, 0);
    try {
      $("solo").innerHTML =
        renderCharacter(cat, ghostWith(r.id, asset, GHOST_SKIN, color), rest) + lines;
    } catch (e) {
      $("solo").innerHTML = "";
      $("problems").innerHTML += `<li>${esc((e as Error).message)}</li>`;
    }

    $("chars").innerHTML = testChars
      .map(
        (c, i) =>
          `<button data-char="${i}" aria-pressed="${i === charIndex}">${esc(c.character.name ?? c.slug)}</button>`,
      )
      .join("");
    const ch = wearing(testChars[charIndex]!.character, r.id, asset, color);
    let grid = `<div></div>${Array.from({ length: GRID_FRAMES }, (_, i) => `<div class="fh">${i + 1}</div>`).join("")}`;
    for (const a of animations) {
      grid += `<div class="rh">${esc(t(`anim.${a.id}`) === `anim.${a.id}` ? a.id : t(`anim.${a.id}`))}</div>`;
      const n = frameCount(a);
      for (let i = 0; i < GRID_FRAMES; i++) {
        if (i >= n) {
          grid += `<div></div>`;
          continue;
        }
        let svg = "";
        try {
          svg = renderCharacter(cat, ch, sampleFrame(a, i)) + lines;
        } catch {
          /* o erro aparece na vista isolada */
        }
        grid += `<svg viewBox="-10 -40 220 356" aria-hidden="true">${svg}</svg>`;
      }
    }
    $("grid").innerHTML = grid;
  }

  // --- entradas ---
  async function fromFileList(list: FileList, from: string): Promise<void> {
    const files: LoadedFile[] = [];
    for (const f of Array.from(list)) {
      const path = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      if (wanted(f.name)) files.push({ path, text: await f.text() });
    }
    load(files, from);
  }

  $<HTMLInputElement>("folder").addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    if (input.files?.length) void fromFileList(input.files, t("author.fromFolder"));
    input.value = "";
  });
  $<HTMLInputElement>("files").addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    if (input.files?.length) void fromFileList(input.files, t("author.fromFiles"));
    input.value = "";
  });

  const drop = $("drop");
  drop.addEventListener("dragover", (e) => {
    e.preventDefault();
    drop.classList.add("over");
  });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault();
    drop.classList.remove("over");
    const items = Array.from(e.dataTransfer?.items ?? []);
    const entries = items
      .map((i) => i.webkitGetAsEntry?.())
      .filter((x): x is FileSystemEntry => !!x);
    void (async () => {
      if (entries.length) {
        const files: LoadedFile[] = [];
        for (const en of entries) await readEntry(en, files);
        load(
          files.filter((f) => wanted(f.path.split("/").pop()!)),
          t("author.fromDrop"),
        );
      } else if (e.dataTransfer?.files.length) {
        await fromFileList(e.dataTransfer.files, t("author.fromDrop"));
      }
    })();
  });

  // Abrir pasta e acompanhar: relê a cada segundo e só redesenha se algo mudou.
  $("watch").addEventListener("click", () => {
    if (watchTimer) {
      clearInterval(watchTimer);
      watchTimer = undefined;
      texts();
      return;
    }
    void (async () => {
      let dir: DirHandle;
      try {
        dir = await (window as unknown as { showDirectoryPicker: DirPicker }).showDirectoryPicker();
      } catch {
        return; // cancelado
      }
      const tick = async (): Promise<void> => {
        const found: { path: string; file: File }[] = [];
        try {
          await readHandle(dir, `${dir.name}/`, found);
        } catch {
          setStatus(t("author.watchLost"));
          clearInterval(watchTimer);
          watchTimer = undefined;
          texts();
          return;
        }
        const sig = found
          .map((f) => `${f.path}:${f.file.size}:${f.file.lastModified}`)
          .sort()
          .join("|");
        if (sig === lastSignature) return;
        lastSignature = sig;
        load(
          await Promise.all(found.map(async (f) => ({ path: f.path, text: await f.file.text() }))),
          t("author.fromWatch", { dir: dir.name }),
        );
      };
      lastSignature = "";
      await tick();
      watchTimer = window.setInterval(() => void tick(), POLL_MS);
      texts();
    })();
  });

  $("pick").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-part]");
    if (!b) return;
    selected = Number(b.dataset.part);
    analyze();
  });
  $("chars").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-char]");
    if (!b) return;
    charIndex = Number(b.dataset.char);
    draw();
  });
  $<HTMLInputElement>("color").addEventListener("input", (e) => {
    color = (e.target as HTMLInputElement).value;
    draw();
  });
  $("lines").addEventListener("change", () => draw());

  // Baixar template: zip com <categoria>/<id>/..., pronto para copiar para assets/src/parts/.
  $("tpl").addEventListener("click", () => {
    const category = $<HTMLSelectElement>("tplcat").value;
    const files: Record<string, string> = {};
    const prefix = `../../../tools/templates/${category}/`;
    const def = templateModules[`${prefix}def.json`];
    const id = def ? (JSON.parse(def) as { id: string }).id : `new_${category}`;
    for (const [path, text] of Object.entries(templateModules)) {
      if (path.startsWith(prefix)) files[`${category}/${id}/${path.slice(prefix.length)}`] = text;
    }
    const blob = new Blob([makeZip(files) as BlobPart], { type: "application/zip" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `palito-template-${category}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  texts();
  let lang = store.state.lang;
  store.subscribe((s) => {
    if (s.lang === lang) return;
    lang = s.lang;
    texts();
    if (checked) draw();
  });
}
