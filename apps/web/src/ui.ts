// Interface do criador: palco animado, painel de peças, elenco e exportação. TS puro, sem framework.
import { mountAuthoring } from "./authoring.ts";
import { stages } from "./catalog.ts";
import { mountCreatures } from "./creatures.ts";
import { mountProps } from "./props.ts";
import { mountStages } from "./stages.ts";
import {
  bodyShape,
  characterCredits,
  creditsCsv,
  frameCount,
  renderCharacter,
  renderSheet,
  renderSvg,
  sample,
  sampleFrame,
  type Animation,
  type Catalog,
  type Character,
  type Pose,
  type View,
} from "@palito/core";
import {
  assetsOf,
  encodeShare,
  randomCharacter,
  REQUIRED,
  setAccessoryColor,
  setColor,
  setPart,
  skinPalette,
  applyColorSet,
  bodiesOf,
  hasColorSet,
  setBody,
  toCharacterJson,
  toggleAccessory,
  type SingleCategory,
} from "./character.ts";
import { getLang, localName, setLang, t } from "./i18n.ts";
import {
  ART_HEIGHT,
  crispZoom,
  lookButtons,
  lookColors,
  lookTip,
  pixelSheet,
  rasterize,
  type Look,
  type PixelSheet,
} from "./pixels.ts";
import type { Store, Tab } from "./store.ts";

const TABS: Tab[] = [
  "species",
  "body",
  "hair",
  "hat",
  "face",
  "top",
  "bottom",
  "shoes",
  "item",
  "accessory",
  "colors",
  "skin",
];
/** Recorte da miniatura de cada aba (viewBox). */
const THUMB_VB: Record<Tab, string> = {
  species: "10 -44 180 270",
  body: "-10 -44 220 360",
  hair: "28 -44 150 180",
  hat: "28 -44 150 180",
  face: "40 20 120 110",
  top: "40 110 120 170",
  bottom: "40 180 120 136",
  shoes: "50 250 100 66",
  item: "85 140 110 110",
  accessory: "20 30 160 220",
  colors: "-10 -44 220 360",
  skin: "-10 -40 220 356",
};
/** O recorte acompanha a parte do corpo: a cabeça ou o quadril. */
const HEAD_TABS: ReadonlySet<Tab> = new Set(["hair", "hat", "face"]);
const HIP_TABS: ReadonlySet<Tab> = new Set(["top", "item"]);
const ANIM_ORDER = [
  "idle",
  "walk",
  "run",
  "jump",
  "jump_up",
  "jump_fall",
  "land",
  "crouch",
  "sweep",
  "punch",
  "attack_sword",
  "shoot",
  "talk",
  "wave",
  "cheer",
];
const VIEWS: View[] = ["side", "front"];
const STAGE_FPS = 30;
const SPEEDS = [0.25, 0.5, 1, 1.5, 2];

const esc = (s: string): string =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  html = "",
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (html) e.innerHTML = html;
  return e;
}

function download(name: string, data: Blob | string, type = "application/octet-stream"): void {
  const blob = typeof data === "string" ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slugify(name: string | undefined): string {
  const s = (name ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return s || "personagem";
}

export function orderedAnimations(cat: Catalog, view: View = "side"): Animation[] {
  const all = cat.animations[view] ?? {};
  const ids = Object.keys(all).sort((a, b) => {
    const ia = ANIM_ORDER.indexOf(a);
    const ib = ANIM_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
  return ids.map((id) => all[id]!);
}

function animName(a: Animation): string {
  const key = `anim.${a.id}`;
  const s = t(key);
  return s === key ? (a.name_pt ?? a.id) : s;
}

export interface AppOptions {
  catalog: Catalog;
  examples: { slug: string; character: Character }[];
  store: Store;
  reducedMotion: boolean;
}

export function mountApp(root: HTMLElement, opts: AppOptions): void {
  const { catalog: cat, examples, store } = opts;
  const byView = { side: orderedAnimations(cat), front: orderedAnimations(cat, "front") };
  const viewAnims = (): Animation[] => byView[store.state.view];
  const restPose = (): Pose => sampleFrame(viewAnims()[0]!, 0);

  root.innerHTML = `
  <header class="band"><div class="wrap">
    <div><h1 data-i18n="app.title"></h1><p data-i18n="app.subtitle"></p></div>
    <nav class="row"><a href="#cenarios" class="ghost" data-i18n="scene.nav"></a><a href="#objetos" class="ghost" data-i18n="prop.nav"></a><a href="#criaturas" class="ghost" data-i18n="creature.nav"></a><a href="#autoria" class="ghost" data-i18n="author.nav"></a><button id="lang" class="ghost"></button></nav>
  </div></header>
  <main class="wrap studio">
    <section class="stagecol">
      <div class="stagebox"><svg id="stage" viewBox="-10 -40 220 356" role="img"></svg><canvas id="pixels" role="img"></canvas></div>
      <div class="row" id="views" role="group"></div>
      <p class="muted" id="viewtip"></p>
      <div class="row" id="anims" role="group"></div>
      <div class="row" id="looks" role="group"></div>
      <p class="muted" id="looktip"></p>
      <div class="row player">
        <button id="prev" class="icon">◀︎</button>
        <button id="play" class="icon"></button>
        <button id="next" class="icon">▶︎</button>
        <span id="frame" class="muted" aria-live="polite"></span>
        <label class="inline"><span data-i18n="play.speed"></span>
          <select id="speed">${SPEEDS.map((s) => `<option value="${s}">${s}×</option>`).join("")}</select></label>
        <label class="inline"><input type="checkbox" id="onion"><span data-i18n="play.onion"></span></label>
      </div>
      <div class="row acts">
        <input type="text" id="name" maxlength="24">
        <button id="save"></button>
        <button id="random"></button>
        <button id="undo"></button>
        <button id="redo"></button>
        <button id="share"></button>
      </div>
      <p id="msg" class="msg" role="status"></p>
    </section>
    <section class="panel">
      <div class="tabs" id="tabs" role="tablist"></div>
      <p class="lab" id="optlab"></p>
      <div class="opts" id="opts"></div>
      <div id="acctarget" class="row"></div>
      <p class="lab" id="collab"></p>
      <div class="sw" id="sw"></div>
      <p class="muted" id="tip"></p>
    </section>
  </main>
  <section class="cast"><div class="wrap">
    <div class="head"><h2 data-i18n="cast.title"></h2><p data-i18n="cast.hint"></p></div>
    <div class="castrow" id="cast"></div>
  </div></section>
  <section class="export"><div class="wrap">
    <h2 data-i18n="export.title"></h2>
    <p data-i18n="export.hint"></p>
    <div class="row">
      <button data-x="json" data-i18n="export.json"></button>
      <button data-x="jsondl" data-i18n="export.jsonDownload"></button>
      <button data-x="svg" data-i18n="export.svg"></button>
      <button data-x="png" data-i18n="export.png"></button>
      <label class="inline"><span data-i18n="export.height"></span>
        <select id="sheeth"><option>${ART_HEIGHT}</option><option>96</option><option>128</option><option selected>178</option><option>356</option></select></label>
      <button data-x="credits" data-i18n="export.credits"></button>
    </div>
    <p id="ok" class="ok" aria-live="polite"></p>
    <textarea id="out" readonly></textarea>
  </div></section>
  <section class="scenes" id="cenarios"></section>
  <section class="scenes" id="objetos"></section>
  <section class="scenes" id="criaturas"></section>
  <section class="authoring" id="autoria"></section>`;

  const $ = <T extends HTMLElement = HTMLElement>(id: string): T =>
    root.querySelector<T>(`#${id}`)!;
  const stage = root.querySelector<SVGSVGElement>("#stage")!;
  const pixels = root.querySelector<HTMLCanvasElement>("#pixels")!;
  const box = root.querySelector<HTMLElement>(".stagebox")!;

  const flash = (node: HTMLElement, text: string, ms = 1500): void => {
    node.textContent = text;
    if (ms) setTimeout(() => (node.textContent === text ? (node.textContent = "") : null), ms);
  };
  const showError = (msg: string): void => flash($("msg"), msg, 6000);

  // ---------- textos ----------
  function drawTexts(): void {
    document.title = t("app.title");
    root
      .querySelectorAll<HTMLElement>("[data-i18n]")
      .forEach((n) => (n.textContent = t(n.dataset.i18n!)));
    $("lang").textContent = t("lang.switch");
    stage.setAttribute("aria-label", t("stage.label"));
    pixels.setAttribute("aria-label", t("stage.label"));
    $("looks").setAttribute("aria-label", t("look.label"));
    $("views").setAttribute("aria-label", t("view.label"));
    $("anims").setAttribute("aria-label", t("anim.label"));
    $("prev").setAttribute("aria-label", t("play.prev"));
    $("next").setAttribute("aria-label", t("play.next"));
    const name = $<HTMLInputElement>("name");
    name.placeholder = t("actions.name");
    name.setAttribute("aria-label", t("actions.name"));
    $("save").textContent = t("actions.save");
    $("random").textContent = t("actions.random");
    $("undo").textContent = t("actions.undo");
    $("redo").textContent = t("actions.redo");
    $("share").textContent = t("actions.share");
    $("out").setAttribute("aria-label", t("export.title"));
  }

  // ---------- palco ----------
  let tNorm = 0;
  let last = performance.now();
  let lastDraw = 0;

  const currentAnim = (): Animation =>
    viewAnims().find((a) => a.id === store.state.anim) ?? viewAnims()[0]!;
  const currentIndex = (): number => {
    const a = currentAnim();
    return store.state.playing
      ? Math.floor(tNorm * frameCount(a)) % frameCount(a)
      : store.state.frame;
  };

  // Em pixel art os quadros da animação atual são convertidos de uma vez, como no jogo.
  let art: PixelSheet | null = null;
  let artKey = "";
  function updateArt(): void {
    const colors = lookColors(store.state.look);
    if (colors === null) return;
    const { character, view } = store.state;
    const id = currentAnim().id;
    const key = JSON.stringify([character, id, colors, view]);
    if (key === artKey) return;
    artKey = key;
    pixelSheet(cat, character, [id], ART_HEIGHT, colors, view)
      .then((s) => {
        if (key !== artKey) return; // outra mudança chegou antes
        art = s;
        fitPixels();
        drawStage();
      })
      .catch((e: Error) => showError(t("error.render", { msg: e.message })));
  }

  /** Ampliação inteira: todos os pixels da arte ficam do mesmo tamanho na tela. */
  function fitPixels(): void {
    if (!art) return;
    const [w, h] = art.meta.cell;
    const zoom = crispZoom(box.clientHeight, h);
    pixels.style.width = `${w * zoom}px`;
    pixels.style.height = `${h * zoom}px`;
  }
  new ResizeObserver(fitPixels).observe(box);

  function drawPixels(i: number, ghosts: number[]): void {
    const page = art?.pages[0];
    if (!page) return;
    const [w, h] = art!.meta.cell;
    if (i * w >= page.width) return; // folha da animação anterior: a nova já vem
    if (pixels.width !== w) pixels.width = w;
    if (pixels.height !== h) pixels.height = h;
    const ctx = pixels.getContext("2d")!;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 0.25;
    for (const k of ghosts) ctx.drawImage(page, k * w, 0, w, h, 0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.drawImage(page, i * w, 0, w, h, 0, 0, w, h);
  }

  function drawStage(): void {
    const { character, playing, onion, look, view } = store.state;
    const a = currentAnim();
    const n = frameCount(a);
    const i = currentIndex();
    const nb = a.loop
      ? [(i - 1 + n) % n, (i + 1) % n]
      : [Math.max(0, i - 1), Math.min(n - 1, i + 1)];
    const ghosts = onion ? nb.filter((k) => k !== i) : [];
    $("frame").textContent = t("play.frame", { i: i + 1, n });
    if (look !== "vector") {
      drawPixels(i, ghosts);
      return;
    }
    try {
      let svg = ghosts
        .map(
          (k) => `<g opacity=".25">${renderCharacter(cat, character, sampleFrame(a, k), view)}</g>`,
        )
        .join("");
      svg += renderCharacter(cat, character, playing ? sample(a, tNorm) : sampleFrame(a, i), view);
      stage.innerHTML = svg;
    } catch (e) {
      stage.innerHTML = "";
      showError(t("error.render", { msg: (e as Error).message }));
    }
  }

  function loop(now: number): void {
    const dt = (now - last) / 1000;
    last = now;
    if (store.state.playing) {
      tNorm = (tNorm + (dt * store.state.speed) / currentAnim().duration) % 1;
    }
    if (now - lastDraw >= 1000 / STAGE_FPS - 1) {
      lastDraw = now;
      if (store.state.playing) drawStage();
    }
    requestAnimationFrame(loop);
  }

  function drawPlayer(): void {
    const { playing, speed, onion, look, view } = store.state;
    $("views").innerHTML = VIEWS.map(
      (v) =>
        `<button data-view="${v}" aria-pressed="${v === view}">${esc(t(`view.${v}`))}</button>`,
    ).join("");
    $("viewtip").textContent = view === "front" ? t("view.tip") : "";
    $("anims").innerHTML = viewAnims()
      .map(
        (a) =>
          `<button data-anim="${a.id}" aria-pressed="${a.id === currentAnim().id}">${esc(animName(a))}</button>`,
      )
      .join("");
    const play = $("play");
    play.textContent = playing ? "❚❚" : "▶";
    play.setAttribute("aria-label", playing ? t("play.pause") : t("play.play"));
    play.setAttribute("aria-pressed", String(playing));
    $<HTMLSelectElement>("speed").value = String(speed);
    $<HTMLInputElement>("onion").checked = onion;
    $<HTMLButtonElement>("undo").disabled = !store.canUndo();
    $<HTMLButtonElement>("redo").disabled = !store.canRedo();
    $("looks").innerHTML = lookButtons(look);
    $("looktip").textContent = lookTip(look, "look.tip");
    box.classList.toggle("pixel", look !== "vector");
    updateArt();
    drawStage();
  }

  // ---------- painel ----------
  const thumb = (ch: Character, vb: string): string => {
    try {
      return `<svg viewBox="${vb}" aria-hidden="true">${renderCharacter(cat, ch, restPose(), store.state.view)}</svg>`;
    } catch {
      return `<svg viewBox="${vb}" aria-hidden="true"></svg>`;
    }
  };

  const shifted = (vb: string, dy: number): string => {
    const [x, y, w, h] = vb.split(" ").map(Number);
    return `${x} ${y! + Math.round(dy)} ${w} ${h}`;
  };

  function drawPanel(): void {
    const { character: ch, tab, accTarget } = store.state;
    $("tabs").innerHTML = TABS.map(
      (k) =>
        `<button role="tab" data-tab="${k}" aria-selected="${k === tab}" aria-pressed="${k === tab}">${t(`tab.${k}`)}</button>`,
    ).join("");
    $("optlab").textContent =
      tab === "skin"
        ? t("panel.skin")
        : tab === "accessory"
          ? t("panel.accessories")
          : tab === "colors"
            ? t("panel.colorSets")
            : t("panel.model");

    const shape = bodyShape(cat, ch);
    const hipY = shape.hip[1] - 212;
    let opts = "";
    if (tab === "body") {
      opts = bodiesOf(cat)
        .map(
          (id) =>
            `<button class="opt" data-body="${id}" aria-pressed="${ch.body === id}">${thumb(setBody(ch, id), THUMB_VB.body)}<span>${esc(localName(cat.bodies[id]!.name, id))}</span></button>`,
        )
        .join("");
    } else if (tab === "colors") {
      opts = Object.entries(cat.color_sets ?? {})
        .map(
          ([id, set]) =>
            `<button class="opt" data-colors="${id}" aria-pressed="${hasColorSet(cat, ch, id)}">${thumb(applyColorSet(cat, ch, id), THUMB_VB.colors)}<span>${esc(localName(set.name, id))}</span></button>`,
        )
        .join("");
    } else if (tab === "accessory") {
      const equipped = new Set((ch.parts.accessories ?? []).map((a) => a.id));
      opts = assetsOf(cat, "accessory")
        .map((id) => {
          const preview = equipped.has(id) ? ch : toggleAccessory(cat, ch, id);
          const a = cat.assets[id]!;
          return `<button class="opt" data-acc="${id}" aria-pressed="${equipped.has(id)}">${thumb(preview, a.layers.some((l) => l.slot === "body_accessory") ? shifted("30 90 140 140", hipY) : shifted("40 20 120 110", shape.headY))}<span>${esc(localName(a.name, id))}</span></button>`;
        })
        .join("");
    } else if (tab !== "skin") {
      const cur = ch.parts[tab]?.id ?? null;
      const vb = shifted(
        THUMB_VB[tab],
        HEAD_TABS.has(tab) ? shape.headY : HIP_TABS.has(tab) ? hipY : 0,
      );
      const ids: (string | null)[] = [...(REQUIRED.has(tab) ? [] : [null]), ...assetsOf(cat, tab)];
      opts = ids
        .map((id) => {
          const preview = setPart(cat, ch, tab, id);
          const label = id === null ? t("panel.none") : localName(cat.assets[id]!.name, id);
          return `<button class="opt" data-part="${id ?? ""}" aria-pressed="${cur === id}">${thumb(preview, vb)}<span>${esc(label)}</span></button>`;
        })
        .join("");
    }
    $("opts").innerHTML = opts;
    $("opts").hidden = !opts;

    // alvo da cor na aba de acessórios
    const colorableAcc = (ch.parts.accessories ?? []).filter((a) => a.color);
    let target = accTarget;
    if (tab === "accessory" && !colorableAcc.some((a) => a.id === target))
      target = colorableAcc[0]?.id ?? null;
    $("acctarget").innerHTML =
      tab === "accessory" && colorableAcc.length > 1
        ? `<span class="muted">${t("panel.colorOf")}</span>` +
          colorableAcc
            .map(
              (a) =>
                `<button data-target="${a.id}" aria-pressed="${a.id === target}">${esc(localName(cat.assets[a.id]?.name, a.id))}</button>`,
            )
            .join("")
        : "";

    // cores
    let current: string | undefined;
    if (tab === "skin") current = ch.skin;
    else if (tab === "body" || tab === "colors") current = undefined;
    else if (tab === "accessory") current = colorableAcc.find((a) => a.id === target)?.color;
    else {
      const p = ch.parts[tab];
      current = p && cat.assets[p.id]?.colorable ? p.color : undefined;
    }
    const palette = tab === "skin" ? skinPalette(cat, ch) : (cat.palettes.general ?? []);
    $("collab").textContent = tab === "skin" ? t("panel.skin") : t("panel.color");
    $("collab").hidden = current === undefined;
    $("sw").innerHTML =
      current === undefined
        ? ""
        : palette
            .map(
              (c) =>
                `<button data-color="${c}" style="background:${c}" aria-label="${t("panel.colorName", { c })}" aria-pressed="${c === current}"></button>`,
            )
            .join("") +
          `<label class="inline">${t("panel.other")} <input type="color" id="picker" value="${current}"></label>`;
    $("tip").textContent = t(`tip.${tab}`) === `tip.${tab}` ? "" : t(`tip.${tab}`);
    const name = $<HTMLInputElement>("name");
    if (document.activeElement !== name) name.value = ch.name ?? "";
  }

  function applyColor(color: string): void {
    const { character: ch, tab, accTarget } = store.state;
    if (tab === "accessory") {
      const colorable = (ch.parts.accessories ?? []).filter((a) => a.color);
      const target = colorable.some((a) => a.id === accTarget) ? accTarget : colorable[0]?.id;
      if (target) store.edit(setAccessoryColor(ch, target, color));
    } else {
      store.edit(setColor(ch, tab === "skin" ? "skin" : (tab as SingleCategory), color));
    }
  }

  // ---------- elenco ----------
  function drawCast(): void {
    const items = [
      ...store.state.cast.map((s) => ({ ch: s.character, saved: s.id })),
      ...examples.map((e) => ({ ch: e.character, saved: null as string | null })),
    ];
    $("cast").innerHTML = items
      .map(({ ch, saved }, i) => {
        const name = ch.name || t("cast.unnamed");
        return `<div class="who"><button class="pick" data-cast="${i}">${thumb(ch, "-10 -44 220 360")}<b>${esc(name)}</b><small>${saved ? t("cast.saved") : t("cast.example")}</small></button>${
          saved
            ? `<button class="x" data-del="${saved}" aria-label="${esc(t("cast.delete", { name }))}">✕</button>`
            : ""
        }</div>`;
      })
      .join("");
    $("cast").onclick = (e) => {
      const target = e.target as HTMLElement;
      const del = target.closest<HTMLElement>("[data-del]");
      if (del) {
        store.set({ cast: store.state.cast.filter((c) => c.id !== del.dataset.del) });
        return;
      }
      const b = target.closest<HTMLElement>("[data-cast]");
      if (!b) return;
      const item = items[Number(b.dataset.cast)];
      if (item) {
        store.edit(toCharacterJson(item.ch));
        box.scrollIntoView({ behavior: opts.reducedMotion ? "auto" : "smooth", block: "center" });
      }
    };
  }

  // ---------- exportação ----------
  async function copy(text: string): Promise<void> {
    $<HTMLTextAreaElement>("out").value = text;
    try {
      await navigator.clipboard.writeText(text);
      flash($("ok"), t("export.copied"), 2500);
    } catch {
      flash($("ok"), t("export.copyFailed"), 4000);
    }
  }

  async function exportPng(): Promise<void> {
    const { character: ch, look, view } = store.state;
    const height = Number($<HTMLSelectElement>("sheeth").value);
    const ids = viewAnims().map((a) => a.id);
    const colors = lookColors(look);
    let out: PixelSheet;
    if (colors === null) {
      const sheet = renderSheet(cat, ch, { height, animations: ids, view });
      out = { pages: [], meta: sheet.meta };
      for (const p of sheet.pages) out.pages.push(await rasterize(p.svg, p.size[0], p.size[1]));
    } else out = await pixelSheet(cat, ch, ids, height, colors, view);
    const base = `${slugify(ch.name)}${view === "front" ? "_front" : ""}${colors === null ? "" : "_pixel"}_sheet`;
    for (const [i, canvas] of out.pages.entries()) {
      const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), "image/png"));
      const file = out.pages.length > 1 ? `${base}_${i}.png` : `${base}.png`;
      download(file, blob);
      flash($("ok"), t("export.downloaded", { file }), 3000);
    }
    $<HTMLTextAreaElement>("out").value = JSON.stringify(out.meta, null, 2);
  }

  root.querySelector(".export .row")!.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-x]");
    if (!b) return;
    const ch = store.state.character;
    const json = JSON.stringify(toCharacterJson(ch), null, 2) + "\n";
    const base = slugify(ch.name);
    switch (b.dataset.x) {
      case "json":
        void copy(json);
        break;
      case "jsondl":
        $<HTMLTextAreaElement>("out").value = json;
        download(`${base}.json`, json, "application/json");
        flash($("ok"), t("export.downloaded", { file: `${base}.json` }), 3000);
        break;
      case "svg": {
        const a = currentAnim();
        const svg = renderSvg(cat, ch, sampleFrame(a, currentIndex()), store.state.view, {
          ids: true,
        });
        $<HTMLTextAreaElement>("out").value = svg;
        download(`${base}_${a.id}_${currentIndex()}.svg`, svg, "image/svg+xml");
        flash(
          $("ok"),
          t("export.downloaded", { file: `${base}_${a.id}_${currentIndex()}.svg` }),
          3000,
        );
        break;
      }
      case "png":
        void exportPng().catch((err: Error) => showError(err.message));
        break;
      case "credits": {
        const csv = creditsCsv(characterCredits(cat, ch));
        $<HTMLTextAreaElement>("out").value = csv;
        download(`${base}_creditos.csv`, csv, "text/csv");
        flash($("ok"), t("export.downloaded", { file: `${base}_creditos.csv` }), 3000);
        break;
      }
    }
  });

  // ---------- eventos ----------
  $("lang").addEventListener("click", () => {
    const next = getLang() === "pt-BR" ? "en" : "pt-BR";
    setLang(next);
    store.set({ lang: next });
    drawTexts();
    drawAll();
  });
  $("anims").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-anim]");
    if (b) {
      tNorm = 0;
      store.set({ anim: b.dataset.anim!, frame: 0 });
    }
  });
  $("views").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-view]");
    if (!b || b.dataset.view === store.state.view) return;
    const view = b.dataset.view as View;
    const keep = byView[view].some((a) => a.id === store.state.anim);
    tNorm = 0;
    store.set({ view, frame: 0, anim: keep ? store.state.anim : "idle" });
  });
  $("looks").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-look]");
    if (b) store.set({ look: b.dataset.look as Look });
  });
  $("play").addEventListener("click", () => {
    if (store.state.playing) store.set({ playing: false, frame: currentIndex() });
    else {
      tNorm = store.state.frame / frameCount(currentAnim());
      last = performance.now();
      store.set({ playing: true });
    }
  });
  const step = (d: number): void => {
    const n = frameCount(currentAnim());
    store.set({ playing: false, frame: (currentIndex() + d + n) % n });
  };
  $("prev").addEventListener("click", () => step(-1));
  $("next").addEventListener("click", () => step(1));
  $("speed").addEventListener("change", (e) =>
    store.set({ speed: Number((e.target as HTMLSelectElement).value) }),
  );
  $("onion").addEventListener("change", (e) =>
    store.set({ onion: (e.target as HTMLInputElement).checked }),
  );

  $("tabs").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-tab]");
    if (b) store.set({ tab: b.dataset.tab as Tab });
  });
  $("opts").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button");
    if (!b) return;
    const { character: ch, tab } = store.state;
    if (b.dataset.body) store.edit(setBody(ch, b.dataset.body));
    else if (b.dataset.colors) store.edit(applyColorSet(cat, ch, b.dataset.colors));
    else if (b.dataset.acc) {
      const next = toggleAccessory(cat, ch, b.dataset.acc);
      const added = next.parts.accessories?.find((a) => a.id === b.dataset.acc);
      store.edit(next);
      if (added?.color) store.set({ accTarget: added.id });
    } else if (
      b.dataset.part !== undefined &&
      tab !== "skin" &&
      tab !== "body" &&
      tab !== "colors" &&
      tab !== "accessory"
    ) {
      store.edit(setPart(cat, ch, tab, b.dataset.part || null));
    }
  });
  $("acctarget").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-target]");
    if (b) store.set({ accTarget: b.dataset.target! });
  });
  $("sw").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-color]");
    if (b) applyColor(b.dataset.color!);
  });
  $("sw").addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    if (input.id === "picker") applyColor(input.value.toLowerCase());
  });
  $("name").addEventListener("change", (e) => {
    const name = (e.target as HTMLInputElement).value.trim().slice(0, 24);
    store.edit({ ...store.state.character, name });
  });
  $("save").addEventListener("click", () => {
    const name = $<HTMLInputElement>("name").value.trim().slice(0, 24);
    const character = toCharacterJson({
      ...store.state.character,
      name: name || `${t("cast.unnamed")} ${store.state.cast.length + 1}`,
    });
    store.set({
      character,
      cast: [{ id: Date.now().toString(36), character }, ...store.state.cast],
    });
    flash($("save"), t("actions.saved"), 1200);
    setTimeout(() => ($("save").textContent = t("actions.save")), 1250);
  });
  $("random").addEventListener("click", () => store.edit(randomCharacter(cat)));
  $("undo").addEventListener("click", () => store.undo());
  $("redo").addEventListener("click", () => store.redo());
  $("share").addEventListener("click", async () => {
    const hash = encodeShare(store.state.character);
    history.replaceState(null, "", hash);
    try {
      await navigator.clipboard.writeText(location.href);
    } catch {
      /* o link já está na barra de endereço */
    }
    flash($("msg"), t("actions.shared"), 2500);
  });
  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || (e.key.toLowerCase() !== "z" && e.key.toLowerCase() !== "y"))
      return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    e.preventDefault();
    if (e.key.toLowerCase() === "y" || e.shiftKey) store.redo();
    else store.undo();
  });

  // ---------- desenho ----------
  /** A folha PNG segue a prévia: 89 px em pixel art, 178 em vetor (dá para trocar depois). */
  function syncSheetHeight(): void {
    $<HTMLSelectElement>("sheeth").value =
      store.state.look === "vector" ? "178" : String(ART_HEIGHT);
  }
  let prevState = store.state;
  function drawAll(): void {
    drawPanel();
    drawPlayer();
    drawCast();
  }
  store.subscribe((s) => {
    const p = prevState;
    prevState = s;
    if (
      p.view !== s.view ||
      p.character !== s.character ||
      p.tab !== s.tab ||
      p.accTarget !== s.accTarget
    )
      drawPanel();
    if (p.cast !== s.cast || p.lang !== s.lang) drawCast();
    if (p.look !== s.look) syncSheetHeight();
    drawPlayer();
  });

  setLang(store.state.lang);
  drawTexts();
  drawAll();
  syncSheetHeight();
  requestAnimationFrame(loop);

  mountStages(root.querySelector<HTMLElement>("#cenarios")!, {
    catalog: cat,
    stages,
    store,
    animations: byView.side,
    download: (name, data, type) => download(name, data, type),
  });

  mountProps(root.querySelector<HTMLElement>("#objetos")!, {
    catalog: cat,
    store,
    animations: byView.side,
    download: (name, data, type) => download(name, data, type),
  });

  mountCreatures(root.querySelector<HTMLElement>("#criaturas")!, {
    catalog: cat,
    store,
    animations: byView.side,
    download: (name, data, type) => download(name, data, type),
  });

  mountAuthoring(root.querySelector<HTMLElement>("#autoria")!, {
    catalog: cat,
    examples,
    store,
    animations: byView.side,
  });
}
