// Tela "Objetos" (WEB_TOOL.md, PROPS.md): escolhe tipo, semente e luz de um objeto de cenário, mostra ao
// lado do personagem atual (mesma escala) e baixa o prop.json.
import {
  drawProp,
  PROP_KINDS,
  propProblems,
  renderCharacter,
  renderProp,
  sampleFrame,
  type Animation,
  type Catalog,
  type Prop,
  type PropRect,
} from "@palito/core";
import { localName, t } from "./i18n.ts";
import {
  ART_HEIGHT,
  crispZoom,
  lookButtons,
  lookColors,
  lookTip,
  pixelCanvas,
  type Look,
} from "./pixels.ts";
import { randomSeed } from "./stages.ts";
import type { Store } from "./store.ts";

const STORAGE_KEY = "palito.prop";
const MAX_SEED = 4294967295;
/** Altura máxima da prévia, em px de CSS. */
const VIEW_MAX = 420;
/** Pixels de arte por unidade do desenho: a mesma escala do personagem em pixel art. */
const ART_SCALE = ART_HEIGHT / 356;
/** Espaço para o personagem à esquerda do objeto, em unidades. */
const ACTOR_SPACE = 190;

export interface PropsOptions {
  catalog: Catalog;
  store: Store;
  animations: Animation[];
  download: (name: string, data: string, type: string) => void;
}

/** prop.json como o jogo recebe: `lit` só entra quando muda o desenho. */
export function toPropJson(p: Prop): string {
  const out: Prop = { format: "palito.prop/1", kind: p.kind, seed: p.seed };
  if (p.lit && PROP_KINDS.find((k) => k.id === p.kind)?.light) out.lit = true;
  return JSON.stringify(out, null, 2) + "\n";
}

function loadSaved(): Prop {
  const base: Prop = { format: "palito.prop/1", kind: "crate", seed: 1, lit: false };
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<Prop> | null;
    const p: Prop = { ...base, kind: raw!.kind!, seed: raw!.seed!, lit: raw!.lit === true };
    return propProblems(p).length ? base : p;
  } catch {
    return base;
  }
}

export function mountProps(root: HTMLElement, opts: PropsOptions): void {
  const { catalog, store, animations } = opts;
  let prop = loadSaved();
  const idle = animations.find((a) => a.id === "idle") ?? animations[0]!;

  root.innerHTML = `<div class="wrap">
    <h2 data-s="title"></h2>
    <p class="muted" data-s="hint"></p>
    <div class="opts prop-kinds" id="p-kinds" role="group"></div>
    <div class="scene-controls row">
      <label><span data-s="seed"></span> <input id="p-seed" type="number" min="0" max="${MAX_SEED}" step="1" inputmode="numeric"></label>
      <button id="p-shuffle" data-s="shuffle"></button>
      <label class="prop-check"><input id="p-lit" type="checkbox"> <span data-s="lit"></span></label>
      <label class="prop-check"><input id="p-solid" type="checkbox"> <span data-s="solid"></span></label>
    </div>
    <div class="row" id="p-looks" role="group"></div>
    <p class="muted" id="p-tip"></p>
    <div class="prop-view"><div class="prop-stage" id="p-view" role="img"></div></div>
    <div class="row">
      <button id="p-copy" data-s="copy"></button>
      <button id="p-download" data-s="download"></button>
      <span class="muted" id="p-status" aria-live="polite"></span>
    </div>
    <pre class="scene-json" id="p-json"></pre>
  </div>`;

  const $ = <T extends HTMLElement = HTMLElement>(id: string): T =>
    root.querySelector<T>(`#${id}`)!;
  const view = $("p-view");
  const kindOf = () => PROP_KINDS.find((k) => k.id === prop.kind)!;
  const status = (msg: string): void => {
    $("p-status").textContent = msg;
    setTimeout(() => ($("p-status").textContent = ""), 3000);
  };

  function drawKinds(): void {
    $("p-kinds").innerHTML = PROP_KINDS.map(
      ({ id, name }) =>
        `<button class="opt" data-kind="${id}" aria-pressed="${id === prop.kind}">${renderProp({ ...prop, kind: id }).svg}<span>${localName(name, id)}</span></button>`,
    ).join("");
  }

  /** Objeto e personagem num SVG só, na mesma escala, com o chão em y = 0. */
  function scene(): { svg: string; area: PropRect; solid: PropRect | null } {
    const { svg, box, solid } = drawProp(prop);
    const x = box[0] - ACTOR_SPACE;
    const y = Math.min(box[1], -340);
    // múltiplos de 4 (1 pixel de arte): a prévia em pixel art não perde a borda
    const w = Math.ceil((box[2] + ACTOR_SPACE + 20) / 4) * 4;
    const h = Math.ceil((24 - y) / 4) * 4;
    const actor = renderCharacter(catalog, store.state.character, sampleFrame(idle, 0), "side");
    const foot = x + ACTOR_SPACE / 2;
    const body =
      `<path d="M${x} 2 H${x + w}" fill="none" stroke="#1d1d22" stroke-width="4"/>` +
      `<g transform="translate(${foot - 100} -296)">${actor}</g>${svg}`;
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}">${body}</svg>`,
      area: [x, y, w, h],
      solid,
    };
  }

  let run = 0;
  async function drawView(): Promise<void> {
    const mine = ++run;
    const { svg, area, solid } = scene();
    const [x, y, w, h] = area;
    const colors = lookColors(store.state.look);
    let k = Math.min(VIEW_MAX / h, (view.parentElement!.clientWidth - 24) / w);
    let picture: HTMLElement | null = null;
    if (colors !== null) {
      const [aw, ah] = [Math.round(w * ART_SCALE), Math.round(h * ART_SCALE)];
      try {
        picture = await pixelCanvas(svg, aw, ah, colors);
      } catch (e) {
        status(t("error.render", { msg: (e as Error).message }));
      }
      if (mine !== run) return; // outra mudança chegou antes
      k = (crispZoom(k * h, ah) * ah) / h;
    }
    view.style.width = `${w * k}px`;
    view.style.height = `${h * k}px`;
    view.innerHTML = picture ? "" : svg;
    if (picture) view.append(picture);
    if (solid && $<HTMLInputElement>("p-solid").checked) {
      const [sx, sy, sw, sh] = solid;
      view.insertAdjacentHTML(
        "beforeend",
        `<svg class="prop-solid" viewBox="${x} ${y} ${w} ${h}"><rect x="${sx}" y="${sy}" width="${sw}" height="${sh}"/></svg>`,
      );
    }
  }

  function drawControls(): void {
    const { name, light } = kindOf();
    $<HTMLInputElement>("p-seed").value = String(prop.seed);
    const lit = $<HTMLInputElement>("p-lit");
    lit.checked = prop.lit === true && light === true;
    lit.disabled = !light;
    $("p-json").textContent = toPropJson(prop);
    const { look } = store.state;
    $("p-looks").innerHTML = lookButtons(look);
    const isSolid = drawProp(prop).solid !== null;
    $("p-tip").textContent = [
      t(isSolid ? "prop.isSolid" : "prop.isDecor"),
      lookTip(look, "look.propTip"),
    ].join(" ");
    view.setAttribute("aria-label", t("prop.view", { name: localName(name, prop.kind) }));
  }

  function drawTexts(): void {
    root.querySelectorAll<HTMLElement>("[data-s]").forEach((n) => {
      n.textContent = t(`prop.${n.dataset.s!}`);
    });
    $("p-kinds").setAttribute("aria-label", t("prop.title"));
    $("p-looks").setAttribute("aria-label", t("look.label"));
    draw();
  }

  function draw(): void {
    drawKinds();
    drawControls();
    void drawView();
  }

  function change(patch: Partial<Prop>): void {
    prop = { ...prop, ...patch };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prop));
    draw();
  }

  // Eventos
  $("p-kinds").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-kind]");
    if (!b) return;
    change({ kind: b.dataset.kind! });
    // a lista foi redesenhada: o foco do teclado volta para o mesmo botão
    root.querySelector<HTMLElement>(`[data-kind="${prop.kind}"]`)?.focus({ preventScroll: true });
  });
  $<HTMLInputElement>("p-seed").addEventListener("change", (e) => {
    const seed = Math.floor(Number((e.target as HTMLInputElement).value));
    change(seed >= 0 && seed <= MAX_SEED ? { seed } : {});
  });
  $("p-shuffle").addEventListener("click", () => change({ seed: randomSeed() }));
  $<HTMLInputElement>("p-lit").addEventListener("change", (e) =>
    change({ lit: (e.target as HTMLInputElement).checked }),
  );
  $("p-solid").addEventListener("change", () => void drawView());
  $("p-looks").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-look]");
    if (b) store.set({ look: b.dataset.look as Look });
  });
  $("p-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(toPropJson(prop));
      status(t("prop.copied"));
    } catch {
      status(t("export.copyFailed"));
    }
  });
  $("p-download").addEventListener("click", () => {
    const file = `${prop.kind}_${prop.seed}.prop.json`;
    opts.download(file, toPropJson(prop), "application/json");
    status(t("export.downloaded", { file }));
  });

  let { lang, character, look } = store.state;
  store.subscribe((s) => {
    if (s.lang !== lang) {
      lang = s.lang;
      drawTexts();
    }
    if (s.character !== character || s.look !== look) {
      ({ character, look } = s);
      drawControls();
      void drawView();
    }
  });
  let width = 0;
  new ResizeObserver(([entry]) => {
    if (entry!.contentRect.width === width) return;
    width = entry!.contentRect.width;
    void drawView();
  }).observe(view.parentElement!);

  drawTexts();
}
