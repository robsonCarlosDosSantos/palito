// Tela "Criaturas" (WEB_TOOL.md, CREATURES.md): escolhe tipo e semente de uma criatura, mostra as animações
// ao lado do personagem atual (mesma escala) e baixa o creature.json.
import {
  actSeconds,
  actTime,
  CREATURE_ACTS,
  CREATURE_KINDS,
  creatureProblems,
  drawCreature,
  renderCharacter,
  renderCreature,
  renderCreatureSheet,
  sampleFrame,
  type Animation,
  type Catalog,
  type Creature,
  type CreatureAct,
  type CreatureSheet,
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

const STORAGE_KEY = "palito.creature";
const MAX_SEED = 4294967295;
/** Altura máxima da prévia, em px de CSS. */
const VIEW_MAX = 420;
/** Pixels de arte por unidade do desenho: a mesma escala do personagem em pixel art. */
const ART_SCALE = ART_HEIGHT / 356;
/** Espaço para o personagem à esquerda da criatura, em unidades. */
const ACTOR_SPACE = 160;
/** Pausa antes de repetir uma animação que não é um ciclo, em segundos. */
const HOLD = 0.7;

export interface CreaturesOptions {
  catalog: Catalog;
  store: Store;
  animations: Animation[];
  download: (name: string, data: string, type: string) => void;
}

export function toCreatureJson(c: Creature): string {
  const out: Creature = { format: "palito.creature/1", kind: c.kind, seed: c.seed };
  return JSON.stringify(out, null, 2) + "\n";
}

function loadSaved(): Creature {
  const base: Creature = { format: "palito.creature/1", kind: "slime", seed: 1 };
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<Creature> | null;
    const c: Creature = { ...base, kind: raw!.kind!, seed: raw!.seed! };
    return creatureProblems(c).length ? base : c;
  } catch {
    return base;
  }
}

/** Quadro de uma animação depois de `elapsed` segundos. */
function frameAt(act: CreatureAct, seconds: number, elapsed: number): number {
  const at = act.loop ? elapsed % seconds : elapsed % (seconds + HOLD);
  return Math.min(act.frames - 1, Math.floor((at / seconds) * act.frames));
}

export function mountCreatures(root: HTMLElement, opts: CreaturesOptions): void {
  const { catalog, store, animations } = opts;
  let creature = loadSaved();
  let act = CREATURE_ACTS[0]!;
  let started = performance.now();
  let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const idle = animations.find((a) => a.id === "idle") ?? animations[0]!;

  root.innerHTML = `<div class="wrap">
    <h2 data-s="title"></h2>
    <p class="muted" data-s="hint"></p>
    <div class="opts prop-kinds" id="cr-kinds" role="group"></div>
    <div class="scene-controls row">
      <label><span data-s="seed"></span> <input id="cr-seed" type="number" min="0" max="${MAX_SEED}" step="1" inputmode="numeric"></label>
      <button id="cr-shuffle" data-s="shuffle"></button>
      <label class="prop-check"><input id="cr-body" type="checkbox"> <span data-s="body"></span></label>
    </div>
    <div class="row" id="cr-acts" role="group"></div>
    <div class="row" id="cr-looks" role="group"></div>
    <p class="muted" id="cr-tip"></p>
    <div class="prop-view"><div class="prop-stage" id="cr-view" role="img"></div></div>
    <div class="row">
      <button id="cr-copy" data-s="copy"></button>
      <button id="cr-download" data-s="download"></button>
      <span class="muted" id="cr-status" aria-live="polite"></span>
    </div>
    <pre class="scene-json" id="cr-json"></pre>
  </div>`;

  const $ = <T extends HTMLElement = HTMLElement>(id: string): T =>
    root.querySelector<T>(`#${id}`)!;
  const view = $("cr-view");
  const kindOf = () => CREATURE_KINDS.find((k) => k.id === creature.kind)!;
  const status = (msg: string): void => {
    $("cr-status").textContent = msg;
    setTimeout(() => ($("cr-status").textContent = ""), 3000);
  };

  function drawKinds(): void {
    $("cr-kinds").innerHTML = CREATURE_KINDS.map(
      ({ id, name }) =>
        `<button class="opt" data-kind="${id}" aria-pressed="${id === creature.kind}">${renderCreature({ ...creature, kind: id })}<span>${localName(name, id)}</span></button>`,
    ).join("");
  }

  /** Área da prévia, com o chão em y = 0. Múltiplos de 4 (1 pixel de arte). */
  function area(): [number, number, number, number] {
    const [bx, by, bw, bh] = kindOf().board;
    const x = Math.floor((bx - ACTOR_SPACE + 60) / 4) * 4;
    const y = Math.min(Math.floor(by / 4) * 4, -340);
    return [x, y, Math.ceil((bx + bw - x) / 4) * 4, Math.ceil((by + bh - y) / 4) * 4];
  }

  const svgTag = (body: string, extra = ""): string => {
    const [x, y, w, h] = area();
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}"${extra}>${body}</svg>`;
  };

  /** Desenha um quadro na prévia; muda com o visual (vetor ou pixel art). */
  let paint: ((frame: number) => void) | null = null;
  let run = 0;

  async function drawView(): Promise<void> {
    const mine = ++run;
    const [x, y, w, h] = area();
    const colors = lookColors(store.state.look);
    const actor = renderCharacter(catalog, store.state.character, sampleFrame(idle, 0), "side");
    const back =
      `<path d="M${x} 2 H${x + w}" fill="none" stroke="#1d1d22" stroke-width="4"/>` +
      `<g transform="translate(${x + ACTOR_SPACE / 2 - 100} -296)">${actor}</g>`;
    let k = Math.min(VIEW_MAX / h, (view.parentElement!.clientWidth - 24) / w);
    let art: { back: HTMLCanvasElement; sheet: HTMLCanvasElement; meta: CreatureSheet } | null =
      null;
    if (colors !== null) {
      const meta = renderCreatureSheet(creature, ART_SCALE);
      try {
        const [b, s] = await Promise.all([
          pixelCanvas(svgTag(back), w * ART_SCALE, h * ART_SCALE, colors),
          pixelCanvas(meta.svg, meta.size[0], meta.size[1], colors),
        ]);
        art = { back: b, sheet: s, meta };
      } catch (e) {
        status(t("error.render", { msg: (e as Error).message }));
      }
      if (mine !== run) return; // outra mudança chegou antes
      k = (crispZoom(k * h, h * ART_SCALE) * h * ART_SCALE) / h;
    }
    view.style.width = `${w * k}px`;
    view.style.height = `${h * k}px`;
    if (art) {
      const { meta, sheet } = art;
      const canvas = document.createElement("canvas");
      canvas.width = w * ART_SCALE;
      canvas.height = h * ART_SCALE;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      const [cw, ch] = meta.cell;
      const [ox, oy] = [-x * ART_SCALE - meta.origin[0], -y * ART_SCALE - meta.origin[1]];
      const { back: bg } = art;
      view.replaceChildren(canvas);
      paint = (frame) => {
        const n = meta.acts.find((a) => a.id === act.id)!.first + frame;
        const [sx, sy] = [(n % meta.columns) * cw, Math.floor(n / meta.columns) * ch];
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bg, 0, 0);
        ctx.drawImage(sheet, sx, sy, cw, ch, ox, oy, cw, ch);
      };
    } else {
      view.innerHTML = svgTag(`${back}<g></g>`);
      const g = view.querySelector<SVGGElement>("svg > g:last-child")!;
      paint = (frame) => {
        g.innerHTML = drawCreature(creature, act.id, actTime(act, frame)).svg;
      };
    }
    if ($<HTMLInputElement>("cr-body").checked) {
      const [bx, by, bw, bh] = drawCreature(creature).body;
      view.insertAdjacentHTML(
        "beforeend",
        svgTag(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}"/>`, ' class="prop-solid"'),
      );
    }
    shown = "";
    tick();
  }

  let shown = "";
  function tick(): void {
    // parado (menos movimento): um quadro que mostra bem a animação escolhida
    const frame = playing
      ? frameAt(act, actSeconds(kindOf(), act), (performance.now() - started) / 1000)
      : Math.floor(act.frames / 2);
    if (shown === `${act.id} ${frame}`) return;
    shown = `${act.id} ${frame}`;
    paint?.(frame);
    view.dataset.frame = shown;
  }

  // Só anima com a prévia na tela.
  let visible = false;
  let raf = 0;
  const loop = (): void => {
    raf = 0;
    if (!visible || !playing) return;
    tick();
    raf = requestAnimationFrame(loop);
  };
  new IntersectionObserver((entries) => {
    visible = entries.at(-1)!.isIntersecting;
    if (visible && !raf) loop();
  }).observe(view.parentElement!);

  function drawControls(): void {
    const { look } = store.state;
    $<HTMLInputElement>("cr-seed").value = String(creature.seed);
    $("cr-json").textContent = toCreatureJson(creature);
    $("cr-looks").innerHTML = lookButtons(look);
    $("cr-acts").innerHTML =
      CREATURE_ACTS.map(
        (a) =>
          `<button data-act="${a.id}" aria-pressed="${a === act}">${localName(a.name, a.id)}</button>`,
      ).join("") +
      `<button id="cr-play">${t(playing ? "creature.pause" : "creature.play")}</button>`;
    const tip = lookTip(look, "look.creatureTip");
    $("cr-tip").textContent = tip;
    $("cr-tip").hidden = !tip;
    view.setAttribute(
      "aria-label",
      t("creature.view", { name: localName(kindOf().name, creature.kind) }),
    );
  }

  function drawTexts(): void {
    root.querySelectorAll<HTMLElement>("[data-s]").forEach((n) => {
      n.textContent = t(`creature.${n.dataset.s!}`);
    });
    $("cr-kinds").setAttribute("aria-label", t("creature.title"));
    $("cr-acts").setAttribute("aria-label", t("creature.acts"));
    $("cr-looks").setAttribute("aria-label", t("look.label"));
    draw();
  }

  function draw(): void {
    drawKinds();
    drawControls();
    void drawView();
  }

  function change(patch: Partial<Creature>): void {
    creature = { ...creature, ...patch };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(creature));
    started = performance.now();
    draw();
  }

  // Eventos. As listas são redesenhadas: o foco do teclado volta para o mesmo botão.
  const refocus = (selector: string): void =>
    root.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  $("cr-kinds").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-kind]");
    if (!b) return;
    change({ kind: b.dataset.kind! });
    refocus(`[data-kind="${creature.kind}"]`);
  });
  $("cr-acts").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button");
    if (!b) return;
    if (b.id === "cr-play") playing = !playing;
    else act = CREATURE_ACTS.find((a) => a.id === b.dataset.act)!;
    started = performance.now();
    drawControls();
    tick();
    if (!raf) loop();
    refocus(b.id === "cr-play" ? "#cr-play" : `[data-act="${act.id}"]`);
  });
  $<HTMLInputElement>("cr-seed").addEventListener("change", (e) => {
    const seed = Math.floor(Number((e.target as HTMLInputElement).value));
    change(seed >= 0 && seed <= MAX_SEED ? { seed } : {});
  });
  $("cr-shuffle").addEventListener("click", () => change({ seed: randomSeed() }));
  $("cr-body").addEventListener("change", () => void drawView());
  $("cr-looks").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-look]");
    if (b) store.set({ look: b.dataset.look as Look });
  });
  $("cr-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(toCreatureJson(creature));
      status(t("creature.copied"));
    } catch {
      status(t("export.copyFailed"));
    }
  });
  $("cr-download").addEventListener("click", () => {
    const file = `${creature.kind}_${creature.seed}.creature.json`;
    opts.download(file, toCreatureJson(creature), "application/json");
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
