// Tela "Cenários" (WEB_TOOL.md, STAGES.md): monta um stage.json (tema, hora, semente) e mostra as
// camadas em parallax, com o personagem atual andando na calçada.
import {
  fps,
  frameCount,
  renderStageLayerSvg,
  renderSvg,
  sampleFrame,
  STAGE_GROUND,
  STAGE_H,
  STAGE_LAYERS,
  STAGE_W,
  type Animation,
  type Catalog,
  type Stage,
  type StageCatalog,
} from "@palito/core";
import { localName, t } from "./i18n.ts";
import type { Store } from "./store.ts";

const STORAGE_KEY = "palito.stage";
/** Velocidade da câmera na prévia, em unidades do cenário por segundo. */
const CAMERA_SPEED = 160;
/** Personagem na prévia: altura da prancheta (356) em unidades do cenário. */
const CHARACTER_SCALE = 0.55;
const MAX_SEED = 4294967295;

export interface StagesOptions {
  catalog: Catalog;
  stages: StageCatalog;
  store: Store;
  animations: Animation[];
  /** Baixa um arquivo (mesma função do resto da ferramenta). */
  download: (name: string, data: string, type: string) => void;
}

/** Sementes de 1 a 999999: fáceis de anotar e de digitar. */
export function randomSeed(rand: () => number = Math.random): number {
  return 1 + Math.floor(rand() * 999999);
}

export function defaultStage(stages: StageCatalog): Stage {
  const theme = Object.keys(stages.themes).sort()[0] ?? "city";
  const times = Object.keys(stages.themes[theme]?.times ?? { day: 0 });
  return {
    format: "palito.stage/1",
    name: "",
    theme,
    time: times.includes("day") ? "day" : times[0]!,
    seed: 42,
  };
}

/** stage.json como o jogo recebe: só escolhas, sem nome vazio. */
export function toStageJson(s: Stage): string {
  const out: Stage = { format: "palito.stage/1", theme: s.theme, time: s.time, seed: s.seed };
  if (s.name?.trim()) out.name = s.name.trim();
  return JSON.stringify(out, null, 2) + "\n";
}

function loadSaved(stages: StageCatalog): Stage {
  const base = defaultStage(stages);
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<Stage> | null;
    if (!raw) return base;
    const theme = raw.theme && stages.themes[raw.theme] ? raw.theme : base.theme;
    const times = stages.themes[theme]!.times;
    return {
      ...base,
      theme,
      time: raw.time && times[raw.time] ? raw.time : Object.keys(times)[0]!,
      seed: Number.isInteger(raw.seed) && raw.seed! >= 0 && raw.seed! <= MAX_SEED ? raw.seed! : 42,
      name: typeof raw.name === "string" ? raw.name : "",
    };
  } catch {
    return base;
  }
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function mountStages(root: HTMLElement, opts: StagesOptions): void {
  const { catalog, stages, store, animations } = opts;
  let stage = loadSaved(stages);
  let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  let camera = 0;
  let last = performance.now();
  let layerUrls: string[] = [];

  root.innerHTML = `<div class="wrap">
    <h2 data-s="title"></h2>
    <p class="muted" data-s="hint"></p>
    <div class="scene-controls row">
      <label><span data-s="theme"></span> <select id="s-theme"></select></label>
      <div class="row" id="s-times" role="group"></div>
      <label><span data-s="seed"></span> <input id="s-seed" type="number" min="0" max="${MAX_SEED}" step="1" inputmode="numeric"></label>
      <button id="s-shuffle" data-s="shuffle"></button>
      <label><span data-s="name"></span> <input id="s-name" maxlength="60"></label>
    </div>
    <div class="scene-view" id="s-view">
      ${STAGE_LAYERS.map((l) => `<div class="scene-layer" data-layer="${l.id}"></div>`).join("")}
      <div class="scene-actor" id="s-actor" aria-hidden="true"></div>
    </div>
    <div class="row">
      <button id="s-play"></button>
      <button id="s-copy" data-s="copy"></button>
      <button id="s-download" data-s="download"></button>
      <span class="muted" id="s-status" aria-live="polite"></span>
    </div>
    <pre class="scene-json" id="s-json"></pre>
  </div>`;

  const $ = <T extends HTMLElement = HTMLElement>(id: string): T =>
    root.querySelector<T>(`#${id}`)!;
  const view = $("s-view");
  const layers = [...root.querySelectorAll<HTMLElement>(".scene-layer")];
  const actor = $("s-actor");

  function save(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stage));
  }

  function drawTexts(): void {
    root.querySelectorAll<HTMLElement>("[data-s]").forEach((n) => {
      n.textContent = t(`scene.${n.dataset.s!}`);
    });
    view.setAttribute("aria-label", t("scene.view"));
    $("s-times").setAttribute("aria-label", t("scene.time"));
    $("s-play").textContent = t(playing ? "scene.pause" : "scene.play");
    drawControls();
  }

  function drawControls(): void {
    $<HTMLSelectElement>("s-theme").innerHTML = Object.values(stages.themes)
      .map(
        (th) =>
          `<option value="${esc(th.id)}"${th.id === stage.theme ? " selected" : ""}>${esc(localName(th.name, th.id))}</option>`,
      )
      .join("");
    const times = stages.themes[stage.theme]!.times;
    $("s-times").innerHTML = Object.entries(times)
      .map(
        ([id, tm]) =>
          `<button class="opt" data-time="${esc(id)}" aria-pressed="${id === stage.time}">${esc(localName(tm.name, id))}</button>`,
      )
      .join("");
    $<HTMLInputElement>("s-seed").value = String(stage.seed);
    $<HTMLInputElement>("s-name").value = stage.name ?? "";
    $("s-json").textContent = toStageJson(stage);
  }

  /** Refaz as imagens das camadas (só quando tema, hora ou semente mudam). */
  function drawLayers(): void {
    for (const u of layerUrls) URL.revokeObjectURL(u);
    layerUrls = STAGE_LAYERS.map((l) =>
      URL.createObjectURL(
        new Blob([renderStageLayerSvg(stages, stage, l.id)], { type: "image/svg+xml" }),
      ),
    );
    layers.forEach((n, i) => (n.style.backgroundImage = `url("${layerUrls[i]}")`));
    drawControls();
    save();
  }

  // Personagem: quadros de walk (câmera andando) ou idle (parada), já em SVG.
  const animOf = (id: string): Animation | undefined => animations.find((a) => a.id === id);
  let actorFrames: string[] = [];
  let actorAnim: Animation | undefined;
  function drawActor(): void {
    actorAnim = animOf(playing ? "walk" : "idle") ?? animations[0];
    const ch = store.state.character;
    actorFrames = actorAnim
      ? Array.from({ length: frameCount(actorAnim) }, (_, i) =>
          renderSvg(catalog, ch, sampleFrame(actorAnim!, i), "side"),
        )
      : [];
  }
  // Posição do personagem: pé (y = 296 na prancheta, 336 a partir do topo) na calçada, no centro.
  const k = CHARACTER_SCALE;
  Object.assign(actor.style, {
    left: `${((STAGE_W / 2 - 110 * k) / STAGE_W) * 100}%`,
    top: `${((STAGE_GROUND - 336 * k) / STAGE_H) * 100}%`,
    width: `${((220 * k) / STAGE_W) * 100}%`,
    height: `${((356 * k) / STAGE_H) * 100}%`,
  });

  let shownFrame = -1;
  function tick(now: number): void {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) camera += CAMERA_SPEED * dt;
    const px = view.clientHeight / STAGE_H;
    layers.forEach((n, i) => {
      const x = -((camera * STAGE_LAYERS[i]!.scroll) % STAGE_W) * px;
      n.style.backgroundPositionX = `${x.toFixed(1)}px`;
    });
    if (actorAnim && actorFrames.length) {
      const f = Math.floor((now / 1000) * fps(actorAnim)) % actorFrames.length;
      if (f !== shownFrame) {
        actor.innerHTML = actorFrames[f]!;
        shownFrame = f;
      }
    }
    requestAnimationFrame(tick);
  }

  // Eventos
  $<HTMLSelectElement>("s-theme").addEventListener("change", (e) => {
    const theme = (e.target as HTMLSelectElement).value;
    const times = Object.keys(stages.themes[theme]!.times);
    stage = { ...stage, theme, time: times.includes(stage.time) ? stage.time : times[0]! };
    drawLayers();
  });
  $("s-times").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-time]");
    if (!b) return;
    stage = { ...stage, time: b.dataset.time! };
    drawLayers();
  });
  $<HTMLInputElement>("s-seed").addEventListener("change", (e) => {
    const v = Math.floor(Number((e.target as HTMLInputElement).value));
    if (Number.isFinite(v) && v >= 0 && v <= MAX_SEED) stage = { ...stage, seed: v };
    drawLayers();
  });
  $("s-shuffle").addEventListener("click", () => {
    stage = { ...stage, seed: randomSeed() };
    drawLayers();
  });
  $<HTMLInputElement>("s-name").addEventListener("input", (e) => {
    stage = { ...stage, name: (e.target as HTMLInputElement).value };
    $("s-json").textContent = toStageJson(stage);
    save();
  });
  $("s-play").addEventListener("click", () => {
    playing = !playing;
    $("s-play").textContent = t(playing ? "scene.pause" : "scene.play");
    drawActor();
    shownFrame = -1;
  });
  const status = (msg: string): void => {
    $("s-status").textContent = msg;
    setTimeout(() => ($("s-status").textContent = ""), 3000);
  };
  const fileName = (): string =>
    `${
      (stage.name ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "") || `${stage.theme}_${stage.time}_${stage.seed}`
    }.stage.json`;
  $("s-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(toStageJson(stage));
      status(t("scene.copied"));
    } catch {
      status(t("export.copyFailed"));
    }
  });
  $("s-download").addEventListener("click", () => {
    const name = fileName();
    opts.download(name, toStageJson(stage), "application/json");
    status(t("export.downloaded", { file: name }));
  });

  let lang = store.state.lang;
  let character = store.state.character;
  store.subscribe((s) => {
    if (s.lang !== lang) {
      lang = s.lang;
      drawTexts();
    }
    if (s.character !== character) {
      character = s.character;
      drawActor();
      shownFrame = -1;
    }
  });

  drawLayers();
  drawActor();
  drawTexts();
  requestAnimationFrame(tick);
}
