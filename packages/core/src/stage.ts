// Gerador de cenários em camadas (parallax). Contrato: docs/STAGES.md.
// Puro: sem DOM. Qualquer mudança aqui exige a mesma mudança em palito_stage.gd e nos goldens.
import { fmt, INK, LW, num, path, shade } from "./math.ts";
import type { Stage, StageCatalog, StageTheme, StageTime } from "./types.ts";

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

/** Forma chapada, sem contorno (silhuetas ao fundo). */
function shape(d: string, fill: string): string {
  return `<path d="${d}" fill="${fill}"/>`;
}

/** Triângulo com a base em y0 e a ponta em (cx, y1). */
function tri(cx: number, hw: number, y0: number, y1: number): string {
  return `M${fmt(cx - hw)} ${fmt(y0)}L${fmt(cx)} ${fmt(y1)}L${fmt(cx + hw)} ${fmt(y0)}Z`;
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
            lit[f * cols + c] ? t.lit : t.window!,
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
        let s = glow ? circle(px + 41, G - 150, 46, t.lamp!, ".25") : "";
        s += box(px + 8, G - 172, 8, 174, "#3d4150");
        s += box(px + 8, G - 172, 30, 8, "#3d4150");
        s += box(px + 30, G - 166, 22, 12, t.lamp!);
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

// Floresta (style "forest"): céu e nuvens são os mesmos da cidade.

function forestFar(t: StageTime, rng: StageRng): string {
  let out = "";
  let x = 0;
  while (x < STAGE_W) {
    const w = rng.int(320, 560);
    const h = rng.int(200, 380);
    const cap = rng.next() < 0.5;
    const top = STAGE_GROUND - h;
    // neve: 22% da altura, seguindo as encostas até a base (y = STAGE_H)
    const dy = h * 0.22;
    const hw = ((w / 2) * dy) / (STAGE_H - top);
    out += wrapped(x, w, (mx) => {
      let m = shape(tri(mx + w / 2, w / 2, STAGE_H, top), t.far);
      if (cap) m += shape(tri(mx + w / 2, hw, top + dy, top), shade(t.far, 0.35));
      return m;
    });
    x += Math.floor((w * 3) / 5) + rng.int(0, 80);
  }
  const pine = shade(t.far, -0.15);
  x = 0;
  while (x < STAGE_W) {
    const h = rng.int(50, 110);
    const w = h / 2;
    out += wrapped(x, w, (px) =>
      shape(tri(px + w / 2, w / 2, STAGE_GROUND + 12, STAGE_GROUND - h), pine),
    );
    x += rng.int(14, 34);
  }
  return out;
}

function forestMid(t: StageTime, rng: StageRng): string {
  const G = STAGE_GROUND;
  const trunk = t.trunk!;
  let out = "";
  let x = rng.int(0, 60);
  while (x < STAGE_W) {
    const kind = rng.int(0, 2);
    const h = rng.int(200, 340);
    const color = rng.pick(t.mid);
    if (kind < 2) {
      // pinheiro: tronco e 3 andares
      const w = Math.floor((h * 11) / 20);
      out += wrapped(x - 12, w + 24, (ox) => {
        const cx = ox + 12 + w / 2;
        let s = box(cx - 9, G - 40, 18, 42, trunk);
        for (let i = 0; i < 3; i++) {
          const by = G - 30 - i * h * 0.25;
          s += path(tri(cx, (w / 2) * (1 - i * 0.22), by, by - h * 0.45), color);
        }
        return s;
      });
      x += w + rng.int(-10, 50);
    } else {
      // árvore de copa redonda
      const w = Math.floor((h * 3) / 5);
      out += wrapped(x - 12, w + 24, (ox) => {
        const cx = ox + 12 + w / 2;
        return (
          box(cx - 10, G - h * 0.55, 20, h * 0.55 + 2, trunk) +
          blob(
            [
              [cx, G - h + w * 0.35, w * 0.35],
              [cx - w * 0.28, G - h * 0.62, w * 0.26],
              [cx + w * 0.28, G - h * 0.6, w * 0.27],
            ],
            color,
          )
        );
      });
      x += w + rng.int(0, 60);
    }
  }
  return out;
}

function forestNear(t: StageTime, rng: StageRng): string {
  const G = STAGE_GROUND;
  const trunk = t.trunk!;
  const trail = t.path!;
  let out = rect(0, G, STAGE_W, STAGE_H - G, t.ground);
  out += rect(0, G, STAGE_W, 10, shade(t.ground, -0.2));
  out += rect(0, G + 40, STAGE_W, 34, trail);
  const pebble = shade(trail, -0.2);
  for (let i = 0; i < 40; i++) {
    const px = rng.next() * STAGE_W;
    const py = G + 46 + rng.next() * 22;
    const r = rng.int(2, 4);
    out += wrapped(px - r, r * 2, (qx) => circle(qx + r, py, r, pebble));
  }
  let x = rng.int(20, 120);
  while (x < STAGE_W) {
    const kind = rng.int(0, 4);
    let w: number;
    if (kind === 0) {
      w = 90;
      const bush = shade(t.tree, -0.1);
      out += wrapped(x, w, (px) =>
        blob(
          [
            [px + 22, G - 14, 22],
            [px + 46, G - 22, 26],
            [px + 70, G - 12, 20],
          ],
          bush,
        ),
      );
    } else if (kind === 1) {
      w = 66;
      const rock = shade(trail, -0.35);
      out += wrapped(x, w, (px) =>
        blob(
          [
            [px + 20, G - 12, 18],
            [px + 42, G - 18, 24],
          ],
          rock,
        ),
      );
    } else if (kind === 2) {
      w = 70;
      const n = rng.int(3, 5);
      const flowers: [number, number, string][] = [];
      for (let i = 0; i < n; i++)
        flowers.push([rng.int(0, w - 6), rng.int(18, 44), rng.pick(t.flowers!)]);
      const stem = shade(t.tree, -0.2);
      out += wrapped(x, w, (px) =>
        flowers
          .map(
            ([fx, fh, c]) =>
              rect(px + fx, G - fh, 3, fh, stem) +
              circle(px + fx + 1.5, G - fh, 6 + LW, INK) +
              circle(px + fx + 1.5, G - fh, 6, c) +
              circle(px + fx + 1.5, G - fh, 2.5, shade(c, -0.3)),
          )
          .join(""),
      );
    } else if (kind === 3) {
      w = 126;
      out += wrapped(
        x,
        w,
        (px) =>
          box(px, G - 26, 110, 26, trunk) +
          circle(px + 110, G - 13, 15, INK) +
          circle(px + 110, G - 13, 11, shade(trunk, 0.35)) +
          circle(px + 110, G - 13, 4, trunk),
      );
    } else {
      w = 40;
      out += wrapped(
        x,
        w,
        (px) =>
          box(px + 14, G - 22, 12, 24, "#e7e3da") +
          path(
            `M${fmt(px)} ${fmt(G - 20)}A20 20 0 0 1 ${fmt(px + 40)} ${fmt(G - 20)}Z`,
            "#e8443a",
          ) +
          circle(px + 12, G - 30, 3, "#ffffff") +
          circle(px + 26, G - 33, 3.5, "#ffffff") +
          circle(px + 20, G - 24, 2.5, "#ffffff"),
      );
    }
    x += w + rng.int(50, 200);
  }
  // vaga-lumes: quantidade proporcional a lit_chance
  const n = Math.round(t.lit_chance * 40);
  for (let i = 0; i < n; i++) {
    const fx = rng.next() * STAGE_W;
    const fy = G - 30 - rng.next() * 300;
    out += wrapped(
      fx - 9,
      18,
      (qx) => circle(qx + 9, fy, 9, t.lit, ".3") + circle(qx + 9, fy, 3, t.lit),
    );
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
  const theme: StageTheme = stages.themes[stage.theme]!;
  const t = theme.times[stage.time]!;
  const forest = theme.style === "forest";
  const index = STAGE_LAYERS.findIndex((l) => l.id === layer);
  if (index < 0) throw new Error(`camada desconhecida: "${layer}"`);
  const rng = layerRng(stage.seed, index);
  switch (layer) {
    case "sky":
      return sky(t, stage.time, rng);
    case "clouds":
      return clouds(t, stage.time, rng);
    case "far":
      return forest ? forestFar(t, rng) : far(t, rng);
    case "mid":
      return forest ? forestMid(t, rng) : mid(t, rng);
    default:
      return forest ? forestNear(t, rng) : near(t, rng);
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
