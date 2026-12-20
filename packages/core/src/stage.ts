// Gerador de cenários em camadas (parallax). Contrato: docs/STAGES.md.
// Puro: sem DOM. Qualquer mudança aqui exige a mesma mudança em palito_stage.gd e nos goldens.
import { fmt, INK, LW, num, shade } from "./math.ts";
import type { Stage, StageCatalog, StageTime } from "./types.ts";

/** Versão do desenho dos cenários. Suba quando a saída mudar (entra na chave de cache do Godot). */
export const STAGE_VERSION = 1;

/** Tamanho de cada camada em unidades (px na escala 1). As camadas se repetem na horizontal. */
export const STAGE_W = 1920;
export const STAGE_H = 720;
/** Topo da calçada. */
export const STAGE_GROUND = 600;

export interface StageLayer {
  id: string;
  /** Fator de parallax: 0 = parada na tela, 1 = anda junto com o mundo. */
  scroll: number;
}

/** Camadas, de trás para frente. */
export const STAGE_LAYERS: readonly StageLayer[] = [
  { id: "sky", scroll: 0 },
  { id: "clouds", scroll: 0.1 },
  { id: "far", scroll: 0.3 },
  { id: "mid", scroll: 0.6 },
  { id: "near", scroll: 0.85 },
];

const TWO32 = 4294967296;

/** Sorteio reproduzível: LCG de 32 bits (exato em double e em int de 64 bits no GDScript). */
export class StageRng {
  private s: number;
  constructor(seed: number) {
    this.s = seed % TWO32;
    // descarta os primeiros valores, muito ligados à semente
    for (let i = 0; i < 3; i++) this.next();
  }
  /** Número em [0, 1). */
  next(): number {
    this.s = (this.s * 1664525 + 1013904223) % TWO32;
    return this.s / TWO32;
  }
  /** Inteiro em [lo, hi]. */
  int(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }
  pick<T>(list: readonly T[]): T {
    return list[this.int(0, list.length - 1)]!;
  }
}

/** Uma sequência de sorteio por camada: mudar uma camada não mexe nas outras. */
export function layerRng(seed: number, layerIndex: number): StageRng {
  return new StageRng((seed + (layerIndex + 1) * 1000003) % TWO32);
}

// Primitivas (formato exato do texto em docs/STAGES.md §Primitivas)

function rect(x: number, y: number, w: number, h: number, fill: string, rx = 0): string {
  const r = rx > 0 ? ` rx="${fmt(rx)}"` : "";
  return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}"${r} fill="${fill}"/>`;
}

function box(x: number, y: number, w: number, h: number, fill: string, sw = LW): string {
  return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="${fill}" stroke="${INK}" stroke-width="${num(sw)}" stroke-linejoin="round"/>`;
}

function circle(cx: number, cy: number, r: number, fill: string, opacity = ""): string {
  const o = opacity ? ` opacity="${opacity}"` : "";
  return `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}" fill="${fill}"${o}/>`;
}

/** Círculos unidos com um contorno só por fora (copa de árvore, arbusto). */
function blob(circles: readonly (readonly [number, number, number])[], fill: string): string {
  return (
    circles.map(([x, y, r]) => circle(x, y, r + LW, INK)).join("") +
    circles.map(([x, y, r]) => circle(x, y, r, fill)).join("")
  );
}

/** Desenha em x e, se passar da borda direita, de novo em x - STAGE_W (para emendar). */
function wrapped(x: number, w: number, draw: (x: number) => string): string {
  let out = draw(x);
  if (x + w > STAGE_W) out += draw(x - STAGE_W);
  return out;
}

// Camadas

function sky(t: StageTime, time: string, rng: StageRng): string {
  let out =
    rect(0, 0, STAGE_W, STAGE_H, t.sky[2]) +
    rect(0, 0, STAGE_W, STAGE_H * 0.75, t.sky[1]) +
    rect(0, 0, STAGE_W, STAGE_H * 0.45, t.sky[0]);
  if (time === "night") {
    for (let i = 0; i < 70; i++) {
      const x = rng.next() * STAGE_W;
      const y = rng.next() * STAGE_H * 0.55;
      out += circle(x, y, rng.int(1, 2) + 0.5, "#f3f1e6");
    }
  }
  const x = 240 + rng.next() * (STAGE_W - 480);
  if (time === "dusk") {
    out += circle(x, 430, 80, t.sun);
  } else if (time === "night") {
    const y = 110 + rng.next() * 80;
    out += circle(x, y, 40, t.sun) + circle(x + 18, y - 10, 36, t.sky[0]);
  } else {
    const y = 120 + rng.next() * 80;
    out += circle(x, y, 70, t.sun, ".25") + circle(x, y, 50, t.sun);
  }
  return out;
}

function clouds(t: StageTime, time: string, rng: StageRng): string {
  let out = "";
  const n = time === "night" ? 4 : 7;
  for (let i = 0; i < n; i++) {
    const x = rng.next() * STAGE_W;
    const y = 70 + rng.next() * 220;
    const s = 0.7 + rng.next() * 0.6;
    out += wrapped(
      x,
      130 * s,
      (cx) =>
        rect(cx, y, 130 * s, 32 * s, t.cloud, 16 * s) +
        circle(cx + 34 * s, y + 4 * s, 28 * s, t.cloud) +
        circle(cx + 72 * s, y - 6 * s, 38 * s, t.cloud) +
        circle(cx + 104 * s, y + 8 * s, 24 * s, t.cloud),
    );
  }
  return out;
}

function far(t: StageTime, rng: StageRng): string {
  let out = "";
  let x = 0;
  while (x < STAGE_W) {
    const w = rng.int(70, 170);
    const h = rng.int(150, 340);
    const top = STAGE_GROUND - h;
    const roof = rng.int(0, 3);
    out += wrapped(x, w, (bx) => {
      let s = rect(bx, top, w, STAGE_H - top, t.far);
      if (roof === 1) s += rect(bx + w / 2 - 2, top - 44, 4, 44, t.far);
      else if (roof === 2) s += rect(bx + w * 0.2, top - 26, w * 0.6, 26, t.far);
      else if (roof === 3) s += rect(bx + w * 0.55, top - 18, w * 0.3, 18, t.far);
      return s;
    });
    x += w - rng.int(0, 24);
  }
  return out;
}

function mid(t: StageTime, rng: StageRng): string {
  let out = "";
  let x = rng.int(0, 40);
  while (x < STAGE_W) {
    const w = rng.int(150, 260);
    const floors = rng.int(3, 7);
    const h = floors * 56 + 30;
    const top = STAGE_GROUND - h;
    const color = rng.pick(t.mid);
    const cols = Math.floor((w - 24) / 38);
    const left = (w - (cols * 38 - 16)) / 2;
    const lit: boolean[] = [];
    for (let i = 0; i < (floors - 1) * cols; i++) lit.push(rng.next() < t.lit_chance);
    const awning = rng.next() < 0.5 ? rng.pick(t.mid) : "";
    const roof = rng.int(0, 2);
    out += wrapped(x - 8, w + 16, (ox) => {
      const bx = ox + 8;
      let s = box(bx, top, w, h + 8, color);
      s += box(bx - 6, top - 10, w + 12, 14, shade(color, -0.15));
      for (let f = 0; f < floors - 1; f++)
        for (let c = 0; c < cols; c++)
          s += box(
            bx + left + c * 38,
            top + 24 + f * 56,
            22,
            28,
            lit[f * cols + c] ? t.lit : t.window,
            3,
          );
      s += box(bx + w / 2 - 16, STAGE_GROUND - 46, 32, 46, shade(color, -0.3));
      if (awning) s += box(bx + 12, STAGE_GROUND - 66, w - 24, 12, awning);
      if (roof === 1) {
        s += box(bx + w * 0.25, top - 54, 40, 34, shade(color, -0.25));
        s +=
          box(bx + w * 0.25 + 6, top - 20, 6, 10, INK, 2) +
          box(bx + w * 0.25 + 28, top - 20, 6, 10, INK, 2);
      } else if (roof === 2) {
        s +=
          box(bx + w * 0.7, top - 62, 4, 52, INK, 2) +
          circle(bx + w * 0.7 + 2, top - 64, 5, "#e8443a");
      }
      return s;
    });
    x += w + rng.int(30, 90);
  }
  return out;
}

function near(t: StageTime, rng: StageRng): string {
  const lineColor = shade(t.ground, -0.12);
  let out = rect(0, STAGE_GROUND, STAGE_W, STAGE_H - STAGE_GROUND, t.ground);
  for (let x = 40; x < STAGE_W; x += 80)
    out += rect(x, STAGE_GROUND + 10, 3, STAGE_H - STAGE_GROUND - 10, lineColor);
  out += rect(0, STAGE_GROUND, STAGE_W, 10, shade(t.ground, -0.25));
  const glow = t.lit_chance > 0;
  const G = STAGE_GROUND;
  let x = rng.int(20, 120);
  while (x < STAGE_W) {
    const kind = rng.int(0, 3);
    let w: number;
    if (kind === 0) {
      w = 90;
      out += wrapped(
        x,
        w,
        (px) =>
          box(px + 37, G - 92, 16, 94, "#8a5a3b") +
          blob(
            [
              [px + 45, G - 128, 40],
              [px + 20, G - 100, 28],
              [px + 70, G - 100, 28],
            ],
            t.tree,
          ),
      );
    } else if (kind === 1) {
      w = 60;
      out += wrapped(x, w, (px) => {
        let s = glow ? circle(px + 41, G - 150, 46, t.lamp, ".25") : "";
        s += box(px + 8, G - 172, 8, 174, "#3d4150");
        s += box(px + 8, G - 172, 30, 8, "#3d4150");
        s += box(px + 30, G - 166, 22, 12, t.lamp);
        return s;
      });
    } else if (kind === 2) {
      w = 90;
      out += wrapped(x, w, (px) =>
        blob(
          [
            [px + 22, G - 14, 22],
            [px + 46, G - 22, 26],
            [px + 70, G - 12, 20],
          ],
          shade(t.tree, -0.1),
        ),
      );
    } else {
      w = 80;
      out += wrapped(
        x,
        w,
        (px) =>
          box(px + 8, G - 26, 6, 28, "#3d4150") +
          box(px + 66, G - 26, 6, 28, "#3d4150") +
          box(px, G - 60, 80, 10, "#8a5a3b") +
          box(px, G - 36, 80, 10, "#8a5a3b"),
      );
    }
    x += w + rng.int(60, 220);
  }
  return out;
}

/** Problemas do stage.json em relação aos temas (vazio quando válido). */
export function stageProblems(stages: StageCatalog, stage: Stage): string[] {
  const theme = stages.themes[stage.theme];
  if (!theme) return [`tema desconhecido: "${stage.theme}"`];
  if (!theme.times[stage.time]) return [`hora "${stage.time}" não existe no tema "${stage.theme}"`];
  if (!Number.isInteger(stage.seed) || stage.seed < 0 || stage.seed >= TWO32)
    return [`semente inválida: ${stage.seed}`];
  return [];
}

/** Conteúdo de uma camada (sem o <svg>). */
export function renderStageLayer(stages: StageCatalog, stage: Stage, layer: string): string {
  const problems = stageProblems(stages, stage);
  if (problems.length) throw new Error(`cenário inválido: ${problems.join("; ")}`);
  const t = stages.themes[stage.theme]!.times[stage.time]!;
  const index = STAGE_LAYERS.findIndex((l) => l.id === layer);
  if (index < 0) throw new Error(`camada desconhecida: "${layer}"`);
  const rng = layerRng(stage.seed, index);
  switch (layer) {
    case "sky":
      return sky(t, stage.time, rng);
    case "clouds":
      return clouds(t, stage.time, rng);
    case "far":
      return far(t, rng);
    case "mid":
      return mid(t, rng);
    default:
      return near(t, rng);
  }
}

/** Uma camada como SVG completo (STAGE_W × STAGE_H). */
export function renderStageLayerSvg(stages: StageCatalog, stage: Stage, layer: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${STAGE_W} ${STAGE_H}" width="${STAGE_W}" height="${STAGE_H}">${renderStageLayer(stages, stage, layer)}</svg>`;
}

/** Todas as camadas empilhadas, sem deslocamento (miniaturas e prévia estática). */
export function renderStageSvg(stages: StageCatalog, stage: Stage): string {
  const body = STAGE_LAYERS.map(
    (l) => `<g id="${l.id}">${renderStageLayer(stages, stage, l.id)}</g>`,
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${STAGE_W} ${STAGE_H}" width="${STAGE_W}" height="${STAGE_H}">${body}</svg>`;
}
