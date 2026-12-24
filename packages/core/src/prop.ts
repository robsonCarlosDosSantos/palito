// Gerador de objetos de cenário por semente. Contrato: docs/PROPS.md.
// Puro: sem DOM. Qualquer mudança aqui exige a mesma mudança em palito_prop_renderer.gd e nos goldens.
import { fmt, INK, LW, num, shade } from "./math.ts";
import { StageRng } from "./stage.ts";
import type { Prop } from "./types.ts";

/** Versão do desenho dos objetos. Suba quando a saída mudar de propósito. */
export const PROP_VERSION = 1;

export interface PropKind {
  id: string;
  name: { "pt-BR": string; en: string };
  /** Temas de cenário em que o objeto combina. */
  themes: readonly string[];
  /** Muda com `lit` (luzes acesas). */
  light?: true;
}

/** Tipos de objeto. A posição entra no sorteio: acrescente no fim e não reordene. */
export const PROP_KINDS: readonly PropKind[] = [
  { id: "crate", name: { "pt-BR": "Caixote", en: "Crate" }, themes: ["city", "forest"] },
  { id: "barrel", name: { "pt-BR": "Barril", en: "Barrel" }, themes: ["city", "forest"] },
  { id: "chest", name: { "pt-BR": "Baú", en: "Chest" }, themes: ["forest"] },
  { id: "lamp", name: { "pt-BR": "Poste", en: "Street lamp" }, themes: ["city"], light: true },
  { id: "bench", name: { "pt-BR": "Banco", en: "Bench" }, themes: ["city"] },
  { id: "bin", name: { "pt-BR": "Lixeira", en: "Trash bin" }, themes: ["city"] },
  { id: "hydrant", name: { "pt-BR": "Hidrante", en: "Hydrant" }, themes: ["city"] },
  { id: "mailbox", name: { "pt-BR": "Caixa de correio", en: "Mailbox" }, themes: ["city"] },
  { id: "cone", name: { "pt-BR": "Cone", en: "Cone" }, themes: ["city"] },
  { id: "sign", name: { "pt-BR": "Placa", en: "Road sign" }, themes: ["city"] },
  {
    id: "vending",
    name: { "pt-BR": "Máquina de bebidas", en: "Vending machine" },
    themes: ["city"],
    light: true,
  },
  { id: "car", name: { "pt-BR": "Carro", en: "Car" }, themes: ["city"], light: true },
  { id: "planter", name: { "pt-BR": "Vaso", en: "Planter" }, themes: ["city"] },
  { id: "tree", name: { "pt-BR": "Árvore", en: "Tree" }, themes: ["forest"] },
  { id: "bush", name: { "pt-BR": "Arbusto", en: "Bush" }, themes: ["forest"] },
  { id: "rock", name: { "pt-BR": "Pedra", en: "Rock" }, themes: ["forest"] },
  { id: "log", name: { "pt-BR": "Tronco", en: "Log" }, themes: ["forest"] },
  { id: "mushroom", name: { "pt-BR": "Cogumelo", en: "Mushroom" }, themes: ["forest"] },
  { id: "campfire", name: { "pt-BR": "Fogueira", en: "Campfire" }, themes: ["forest"] },
  { id: "tent", name: { "pt-BR": "Barraca", en: "Tent" }, themes: ["forest"] },
  { id: "fence", name: { "pt-BR": "Cerca", en: "Fence" }, themes: ["city", "forest"] },
];

/** [x, y, largura, altura] na escala do personagem: x = 0 no meio do objeto, y = 0 no chão. */
export type PropRect = [number, number, number, number];

export interface PropDrawing {
  svg: string;
  /** Área que contém o desenho inteiro, em unidades inteiras. */
  box: PropRect;
  /** Caixa de colisão; null = só enfeite. */
  solid: PropRect | null;
}

const WOOD = ["#8a5a3b", "#a8694a", "#6b4430", "#c98a5a"];
const STEEL = ["#3d4150", "#4a4e5a", "#6b7280"];
const PAINT = [
  "#e8443a",
  "#ff8a3d",
  "#ffd23f",
  "#4cb86a",
  "#2f8f9d",
  "#3f6fa8",
  "#6b5bd2",
  "#e85d9e",
  "#e7e3da",
];
const LEAF = ["#4cb86a", "#3f8a5a", "#8bc34a", "#2f8f9d", "#ff8a3d", "#e85d9e"];

// Primitivas (formato exato do texto em docs/PROPS.md)

function border(sw: number): string {
  if (sw <= 0) return "";
  return ` stroke="${INK}" stroke-width="${num(sw)}" stroke-linejoin="round" stroke-linecap="round"`;
}

function ell(
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  sw = LW,
  alpha = "",
): string {
  const o = alpha ? ` opacity="${alpha}"` : "";
  return `<ellipse cx="${fmt(x)}" cy="${fmt(y)}" rx="${fmt(rx)}" ry="${fmt(ry)}" fill="${fill}"${border(sw)}${o}/>`;
}

function circ(x: number, y: number, r: number, fill: string, sw = LW, alpha = ""): string {
  return ell(x, y, r, r, fill, sw, alpha);
}

function rect(x: number, y: number, w: number, h: number, fill: string, rx = 0, sw = LW): string {
  return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(rx)}" fill="${fill}"${border(sw)}/>`;
}

function shape(d: string, fill: string, sw = LW, alpha = ""): string {
  const o = alpha ? ` opacity="${alpha}"` : "";
  return `<path d="${d}" fill="${fill}"${border(sw)}${o}/>`;
}

function stroke(d: string, color: string, w: number): string {
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${num(w)}" stroke-linejoin="round" stroke-linecap="round"/>`;
}

/** Traço colorido com contorno por fora. */
function cord(d: string, color: string, w: number): string {
  return stroke(d, INK, w + 2 * LW) + stroke(d, color, w);
}

/** Texto de um path: P`M${x} 0` passa cada valor por fmt. */
function P(s: TemplateStringsArray, ...v: number[]): string {
  return s.reduce((out, text, i) => out + text + (i < v.length ? fmt(v[i]!) : ""), "");
}

/** Formas unidas com um contorno só por fora: [x, y, rx, ry] é elipse; [path, largura] é traço. */
type Blob = [number, number, number, number] | [string, number];
function merge(parts: readonly Blob[], fill: string): string {
  let s = "";
  for (const b of parts)
    s +=
      b.length === 2
        ? stroke(b[0], INK, b[1] + 2 * LW)
        : ell(b[0], b[1], b[2] + LW, b[3] + LW, INK, 0);
  for (const b of parts)
    s += b.length === 2 ? stroke(b[0], fill, b[1]) : ell(b[0], b[1], b[2], b[3], fill, 0);
  return s;
}

/** Desenho centrado em x = 0. half e top: alcance do traço; sw × sh: caixa de colisão (0 = enfeite). */
function made(svg: string, half: number, top: number, sw: number, sh: number): PropDrawing {
  const w = Math.ceil(half);
  const h = Math.ceil(top);
  const box: PropRect = [-w, -h, 2 * w, h + 4];
  return { svg, box, solid: sw > 0 ? [-sw / 2, -sh, sw, sh] : null };
}

// <objetos> Cada função sorteia sempre na mesma ordem; a luz (lit) só troca cores e brilhos.

function crate(rng: StageRng): PropDrawing {
  const q = rng.int(92, 132);
  const c = rng.pick([...WOOD, "#6b7280"]);
  const t = rng.int(0, 3);
  const b = 17;
  const m = q / 2;
  let s = rect(-m, -q, q, q - 1, shade(c, -0.16), 3);
  if (t === 0) {
    s += shape(
      P`M${b - m} ${-b - 12} L${m - b - 12} ${b - q} H${m - b} V${b + 12 - q} L${b + 12 - m} ${-b} H${b - m} Z`,
      c,
    );
    s += shape(
      P`M${m - b} ${-b - 12} L${b + 12 - m} ${b - q} H${b - m} V${b + 12 - q} L${m - b - 12} ${-b} H${m - b} Z`,
      c,
    );
  } else if (t === 1) {
    for (const u of [0.33, 0.55, 0.77]) s += stroke(P`M${b - m} ${q * u - q} H${m - b}`, INK, 3.5);
  } else if (t === 2) {
    s += shape(
      P`M0 ${-q * 0.75} L${q * 0.21} ${-q * 0.5} H${q * 0.08} V${-q * 0.26} H${-q * 0.08} V${-q * 0.5} H${-q * 0.21} Z`,
      "#e8443a",
    );
  } else {
    s += shape(P`M0 ${-q * 0.78} L${q * 0.27} ${-q * 0.3} H${-q * 0.27} Z`, "#ffd23f");
    s += stroke(P`M0 ${-q * 0.6} V${-q * 0.48}`, INK, 7) + circ(0, -q * 0.38, 4, INK, 0);
  }
  s += rect(-m, -q, q, b, shade(c, 0.12), 3) + rect(-m, -b - 1, q, b, c, 3);
  s += rect(-m, b - q, b, q - 2 * b - 1, c) + rect(m - b, b - q, b, q - 2 * b - 1, c);
  for (const x of [8.5 - m, m - 8.5])
    s += circ(x, 8.5 - q, 2.6, INK, 0) + circ(x, -9.5, 2.6, INK, 0);
  return made(s, m + 3, q + 3, q, q);
}

function barrel(rng: StageRng): PropDrawing {
  const h = rng.int(108, 134);
  const w = rng.int(80, 98);
  const metal = rng.int(0, 2) === 0;
  const c = metal ? rng.pick(["#3f6fa8", "#e8443a", "#4cb86a", "#ffd23f"]) : rng.pick(WOOD);
  const k = metal ? shade(c, 0.22) : "#6b7280";
  const bulge = metal ? 0 : 9;
  const dark = rng.int(0, 1) === 1;
  const full = rng.int(0, 1) === 1;
  const m = w / 2;
  let s = shape(
    P`M${6 - m} ${-h} Q${-m - bulge} ${-h / 2} ${6 - m} -2 H${m - 6} Q${m + bulge} ${-h / 2} ${m - 6} ${-h} Z`,
    c,
  );
  if (!metal) {
    s += stroke(
      P`M${-w * 0.17} ${8 - h} Q${-w * 0.23} ${-h / 2} ${-w * 0.17} -8`,
      shade(c, -0.28),
      3.5,
    );
    s += stroke(
      P`M${w * 0.17} ${8 - h} Q${w * 0.23} ${-h / 2} ${w * 0.17} -8`,
      shade(c, -0.28),
      3.5,
    );
  }
  const over = metal ? 2 : -1;
  for (const u of [0.24, 0.76]) s += rect(over - m, -h * u - 6, w - 2 * over, 12, k, 3);
  if (metal) s += shape(P`M0 ${-h * 0.64} L15 ${-h * 0.4} H-15 Z`, dark ? "#1d1d22" : "#ffffff", 3);
  s += ell(0, -h, m - 6, 9, shade(c, metal ? 0.3 : -0.2));
  if (full) s += ell(0, -h, m - 14, 5, metal ? "#8bc34a" : "#4f7fb5", 0);
  return made(s, m + 7, h + 12, w, h);
}

function chest(rng: StageRng): PropDrawing {
  const w = rng.int(122, 152);
  const h = rng.int(58, 72);
  const c = rng.pick([...WOOD, "#6b5bd2", "#e8443a"]);
  const g = rng.pick(["#ffd23f", "#9aa0a6"]);
  const open = rng.int(0, 1) === 1;
  const m = w / 2;
  let s = "";
  if (open) {
    s += shape(P`M${-m} ${-h} L${10 - m} ${-h - 50} H${m - 10} L${m} ${-h} Z`, shade(c, -0.35));
    for (let i = 0; i < 8; i++)
      s += circ(20 - m + i * ((w - 40) / 7), -h - 5 - ((i * 5) % 4) * 4, 11, "#ffd23f");
    s += shape(P`M-8 ${-h - 20} L4 ${-h - 34} L16 ${-h - 20} L4 ${-h - 6} Z`, "#7fe3ff");
  } else {
    s += shape(
      P`M${-m} ${-h} V${-h - 14} C${-m} ${-h - 46} ${m} ${-h - 46} ${m} ${-h - 14} V${-h} Z`,
      shade(c, 0.1),
    );
    s += rect(-w * 0.34, -h - 34, 12, 34, g) + rect(w * 0.34 - 12, -h - 34, 12, 34, g);
  }
  s += rect(-m, -h, w, h - 1, c, 4);
  s += rect(-w * 0.34, -h, 12, h - 1, g) + rect(w * 0.34 - 12, -h, 12, h - 1, g);
  s += rect(-13, -h - 7, 26, 28, g, 4) + circ(0, 6 - h, 4.4, INK, 0);
  return made(s, m + 3, h + 53, w, h + (open ? 0 : 34));
}

function lamp(rng: StageRng, lit: boolean): PropDrawing {
  const c = rng.pick(STEEL);
  const h = rng.int(470, 560);
  const t = rng.int(0, 2);
  const on = lit ? "#ffe27a" : "#e7e3da";
  let s = "";
  if (lit && t === 0) s += circ(0, -h - 34, 74, "#ffd23f", 0, ".22");
  if (lit && t === 1) s += circ(78, 6 - h, 74, "#ffd23f", 0, ".22");
  if (lit && t === 2)
    s += circ(-46, -h - 22, 74, "#ffd23f", 0, ".22") + circ(46, -h - 22, 74, "#ffd23f", 0, ".22");
  if (t === 1) s += cord(P`M0 ${4 - h} Q0 ${-h - 40} 40 ${-h - 34} L74 ${-h - 24}`, c, 8);
  if (t === 2)
    s += cord(P`M-46 ${-h - 4} Q-46 ${34 - h} 0 ${34 - h} Q46 ${34 - h} 46 ${-h - 4}`, c, 7);
  s += rect(-6, -h, 12, h, c) + shape("M-22 0 L-15 -26 H15 L22 0 Z", shade(c, -0.15));
  s += rect(-10, -h * 0.42, 20, 9, shade(c, 0.15), 3);
  if (t === 0) {
    s +=
      shape(P`M-19 ${-h - 8} L-28 ${-h - 58} H28 L19 ${-h - 8} Z`, on) +
      stroke(P`M0 ${-h - 58} V${-h - 8}`, INK, 3);
    s +=
      shape(P`M-36 ${-h - 56} L0 ${-h - 86} L36 ${-h - 56} Z`, c) +
      rect(-15, -h - 10, 30, 10, c, 3) +
      circ(0, -h - 88, 5, c);
  } else if (t === 1) {
    s += shape(P`M48 ${-h - 34} L112 ${-h - 18} L106 ${-h - 4} L50 ${-h - 16} Z`, c);
    s += shape(P`M56 ${-h - 14} L102 ${-h - 4} Q80 ${14 - h} 56 ${-h - 14} Z`, on);
  } else {
    s +=
      circ(-46, -h - 22, 22, on) +
      circ(46, -h - 22, 22, on) +
      shape(P`M-9 ${-h} L0 ${-h - 24} L9 ${-h} Z`, c);
  }
  return made(s, lit ? 153 : 116, lit ? h + 109 : h + 96, 0, 0);
}

function bench(rng: StageRng): PropDrawing {
  const w = rng.int(190, 260);
  const c = rng.pick([...WOOD, "#3f8a5a", "#e8443a"]);
  const k = rng.pick(STEEL);
  const n = rng.int(2, 3);
  const arms = rng.int(0, 1) === 1;
  let s = "";
  for (const x of [26 - w / 2, w / 2 - 26]) {
    s +=
      cord(P`M${x - 6} -5 L${x} -66 L${x - 14} ${-84 - n * 24}`, k, 7) +
      cord(P`M${x + 12} -5 L${x + 8} -64`, k, 7);
  }
  for (let i = 0; i < n; i++)
    s += rect(-w / 2, -88 - (i + 1) * 25, w, 19, i % 2 === 1 ? shade(c, -0.08) : c, 5);
  s += rect(-w / 2 - 4, -78, w + 8, 18, shade(c, 0.1), 5);
  if (arms)
    for (const x of [10 - w / 2, w / 2 - 10]) s += cord(P`M${x} -76 V-104 H${x + 14}`, k, 6);
  return made(s, w / 2 + 12, 92 + n * 25, w, 80);
}

function bin(rng: StageRng): PropDrawing {
  const w = rng.int(68, 86);
  const h = rng.int(96, 118);
  const c = rng.pick(["#4cb86a", "#3f6fa8", "#ffd23f", "#e8443a", "#6b7280"]);
  const t = rng.int(0, 2);
  const full = rng.int(0, 2) === 0;
  const m = w / 2;
  let s = "";
  if (t > 0 && full) {
    s += circ(-12, -h - 4, 13, "#e7e3da") + rect(2, -h - 28, 14, 30, "#8fcbf0", 4);
    s += shape(P`M-30 ${2 - h} L-22 ${-h - 24} L-6 ${-h - 6} Z`, "#ffb02e");
  }
  s += shape(P`M${-m} ${-h} H${m} L${m - 9} -2 H${9 - m} Z`, c);
  for (const u of [-0.25, 0, 0.25])
    s += stroke(P`M${w * u} ${22 - h} L${w * u * 0.8} -14`, shade(c, -0.25), 3.5);
  if (t === 0) {
    s += shape(
      P`M${-m - 5} ${-h} C${-m} ${-h - 40} ${m} ${-h - 40} ${m + 5} ${-h} Z`,
      shade(c, 0.15),
    );
    s += rect(-w * 0.24, -h - 20, w * 0.48, 13, INK, 5, 0);
  } else {
    s += rect(-m - 5, -h - 6, w + 10, 15, shade(c, 0.18), 5);
  }
  s += circ(0, -h * 0.48, 13, "#ffffff", 3);
  s += shape(P`M-7 ${5 - h * 0.48} L0 ${-h * 0.48 - 8} L7 ${5 - h * 0.48} Z`, shade(c, -0.1), 0);
  return made(s, m + 8, h + 34, w, h);
}

function hydrant(rng: StageRng): PropDrawing {
  const c = rng.pick(["#e8443a", "#ffd23f", "#3f6fa8", "#4cb86a"]);
  const h = rng.int(96, 120);
  const d = shade(c, -0.2);
  const l = shade(c, 0.2);
  let s = rect(-34, -14, 68, 14, d, 4) + rect(-23, 22 - h, 46, h - 34, c, 4);
  s +=
    rect(-42, -h * 0.66, 18, 24, l, 4) +
    rect(24, -h * 0.66, 18, 24, l, 4) +
    rect(-30, 14 - h, 60, 13, d, 5);
  s +=
    shape(P`M-22 ${14 - h} C-20 ${-h - 12} 20 ${-h - 12} 22 ${14 - h} Z`, c) +
    rect(-7, -h - 16, 14, 13, d, 3);
  s += circ(0, -h * 0.56, 13, l) + circ(0, -h * 0.56, 4.5, INK, 0);
  s += stroke("M-13 -30 V-24 M0 -30 V-24 M13 -30 V-24", d, 4);
  return made(s, 45, h + 19, 60, h);
}

function mailbox(rng: StageRng): PropDrawing {
  const c = rng.pick(["#3f6fa8", "#e8443a", "#ffd23f", "#2f8f9d"]);
  const h = rng.int(120, 150);
  const flag = rng.int(0, 1) === 1;
  let s = rect(-8, -h, 16, h, rng.pick(WOOD));
  s += shape(
    P`M-46 ${8 - h} V${-h - 40} C-46 ${-h - 84} 46 ${-h - 84} 46 ${-h - 40} V${8 - h} Z`,
    c,
  );
  s += shape(
    P`M16 ${8 - h} V${-h - 38} C16 ${-h - 62} 46 ${-h - 62} 46 ${-h - 38} V${8 - h} Z`,
    shade(c, 0.2),
  );
  s += rect(-36, -h - 32, 34, 7, INK, 3, 0);
  if (flag)
    s += rect(-10, -h - 88, 5, 40, "#6b7280", 0, 3) + rect(-10, -h - 90, 22, 15, "#ff8a3d", 2);
  else s += shape(P`M-28 ${-h - 30} L-12 ${-h - 52} L-2 ${-h - 28} Z`, "#ffffff", 3);
  return made(s, 49, h + 93, 0, 0);
}

function cone(rng: StageRng): PropDrawing {
  const h = rng.int(78, 104);
  const c = rng.pick(["#ff8a3d", "#ff8a3d", "#e8443a"]);
  const n = rng.int(1, 2);
  let s = shape(P`M-25 -10 L-6 ${-h} Q0 ${-h - 6} 6 ${-h} L25 -10 Z`, c);
  for (let i = 0; i < n; i++) {
    // faixa entre as alturas a e b (0 a 1); a meia largura vai de 25 a 6
    const a = 0.32 + i * 0.3;
    const b = a + 0.15;
    const wa = 25 - 19 * a;
    const wb = 25 - 19 * b;
    s += shape(
      P`M${-wa} ${-10 - (h - 10) * a} L${-wb} ${-10 - (h - 10) * b} H${wb} L${wa} ${-10 - (h - 10) * a} Z`,
      "#ffffff",
      3,
    );
  }
  s += rect(-38, -12, 76, 12, shade(c, -0.12), 4);
  return made(s, 41, h + 6, 0, 0);
}

function sign(rng: StageRng): PropDrawing {
  const h = rng.int(210, 260);
  const t = rng.int(0, 3);
  const y = -h - 24;
  let s = rect(-5, -h, 10, h, "#9aa0a6");
  if (t === 0) {
    s += circ(0, y, 42, "#e8443a") + circ(0, y, 28, "#ffffff", 0);
    s += stroke(P`M-21 ${y - 21} L21 ${y + 21}`, "#e8443a", 9);
  } else if (t === 1) {
    s += shape(P`M0 ${y - 48} L50 ${y + 36} H-50 Z`, "#ffd23f");
    s += stroke(P`M0 ${y - 18} V${y + 8}`, INK, 10) + circ(0, y + 23, 5.6, INK, 0);
  } else if (t === 2) {
    s += shape(
      P`M-18 ${y - 44} H18 L44 ${y - 18} V${y + 18} L18 ${y + 44} H-18 L-44 ${y + 18} V${y - 18} Z`,
      "#e8443a",
    );
    s += rect(-28, y - 8, 56, 16, "#ffffff", 3, 0);
  } else {
    s += rect(-40, y - 40, 80, 80, "#3f6fa8", 10);
    s += shape(P`M-24 ${y - 8} H2 V${y - 24} L28 ${y} L2 ${y + 24} V${y + 8} H-24 Z`, "#ffffff", 0);
  }
  return made(s, 53, h + 75, 0, 0);
}

function vending(rng: StageRng, lit: boolean): PropDrawing {
  const c = rng.pick(["#e8443a", "#3f6fa8", "#6b5bd2", "#2f8f9d", "#ff8a3d"]);
  const w = rng.int(116, 136);
  const h = rng.int(216, 246);
  const m = w / 2;
  const gw = w - 48;
  const cols = Math.floor(gw / 21);
  const ph = (h - 104) / 3;
  let s = rect(6 - m, -10, 14, 10, INK, 0, 0) + rect(m - 20, -10, 14, 10, INK, 0, 0);
  s +=
    rect(-m, -h, w, h - 8, c, 9) + rect(9 - m, 34 - h, gw, h - 104, lit ? "#fff3b0" : "#cfe7f5", 4);
  s += rect(9 - m, 10 - h, w - 18, 16, shade(c, 0.45), 4);
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < cols; i++) {
      const sold = rng.next() < 0.12;
      const can = rng.pick(PAINT);
      if (!sold)
        s += rect(
          15 - m + i * ((gw - 6) / cols),
          36 - h + (r + 0.24) * ph,
          12,
          ph * 0.62,
          can,
          4,
          2.5,
        );
    }
    s += stroke(P`M${11 - m} ${32 - h + (r + 1) * ph} H${gw + 7 - m}`, INK, 3);
  }
  s +=
    rect(14 - m, -58, gw - 10, 28, INK, 5, 0) +
    rect(m - 32, 44 - h, 21, 26, INK, 3, 0) +
    rect(m - 28, 49 - h, 13, 7, "#4cb86a", 1, 0);
  for (let i = 0; i < 3; i++)
    s +=
      circ(m - 26, 86 - h + i * 12, 3.2, "#ffffff", 0) +
      circ(m - 16, 86 - h + i * 12, 3.2, "#ffffff", 0);
  return made(s, m + 3, h + 3, w, h);
}

function car(rng: StageRng, lit: boolean): PropDrawing {
  const c = rng.pick(PAINT);
  const t = rng.int(0, 2);
  const len = t === 2 ? rng.int(430, 480) : rng.int(400, 470);
  const roof = t === 2 ? 98 : rng.int(62, 78);
  const stripe = rng.int(0, 2) === 0;
  const glass = lit ? "#4f5f7a" : "#cfe7f5";
  const y = -34;
  const x0 = -len / 2;
  const x1 = len / 2;
  const t0 = t === 2 ? y - 74 : y - 64; // linha da cintura
  const top = t0 - roof;
  // cabine: base e topo, de trás para a frente (carro, perua curta, van)
  const a = t === 0 ? x0 + 26 : t === 1 ? x0 + 72 : x0 + 10;
  const b = t === 0 ? x0 + 74 : t === 1 ? x0 + 128 : x0 + 22;
  const d = t === 0 ? x1 - 168 : t === 1 ? x1 - 188 : x1 - 104;
  const e = t === 0 ? x1 - 104 : t === 1 ? x1 - 122 : x1 - 58;
  const mx = (b + d) / 2;
  let s = "";
  if (lit)
    s += shape(P`M${x1 - 4} ${t0 + 24} L${x1 + 150} ${t0 - 2} V${t0 + 86} Z`, "#ffd23f", 0, ".22");
  s += shape(P`M${a} ${t0 + 4} L${b} ${top} H${d} L${e} ${t0 + 4} Z`, shade(c, 0.12));
  s += shape(P`M${a + 22} ${t0 + 1} L${b + 5} ${top + 12} H${mx - 6} V${t0 + 1} Z`, glass);
  s += shape(P`M${mx + 7} ${t0 + 1} V${top + 12} H${d - 4} L${e - 20} ${t0 + 1} Z`, glass);
  s += shape(
    P`M${x0} ${y - 6} V${t0 + 22} Q${x0} ${t0} ${x0 + 24} ${t0} H${e} L${x1 - 24} ${t0 + 9} Q${x1} ${t0 + 14} ${x1} ${t0 + 36} V${y - 6} Q${x1} ${y + 8} ${x1 - 14} ${y + 8} H${x0 + 14} Q${x0} ${y + 8} ${x0} ${y - 6} Z`,
    c,
  );
  if (stripe) s += rect(x0 + 10, y - 26, len - 26, 9, "#ffffff", 0, 0);
  s += stroke(P`M${mx} ${t0 + 4} V${y + 2} M${e - 10} ${t0 + 4} V${y + 2}`, shade(c, -0.3), 3);
  s += rect(mx - 34, t0 + 15, 20, 6, INK, 3, 0) + rect(e - 44, t0 + 15, 20, 6, INK, 3, 0);
  s +=
    rect(x1 - 20, t0 + 22, 18, 17, lit ? "#fff3b0" : "#ffffff", 5) +
    rect(x0 + 2, t0 + 16, 13, 20, "#e8443a", 4);
  s += rect(x0 - 5, y - 10, len + 10, 13, "#9aa0a6", 6);
  for (const x of [x0 + 88, x1 - 88])
    s += circ(x, -38, 38, "#2c2f3a") + circ(x, -38, 20, "#e7e3da", 3.5) + circ(x, -38, 4.5, INK, 0);
  return made(s, len / 2 + (lit ? 150 : 8), 3 - top, len - 30, -t0);
}

function planter(rng: StageRng): PropDrawing {
  const c = rng.pick(["#c96b3f", "#e7e3da", "#3f6fa8", "#6b7280", "#e8443a"]);
  const w = rng.int(64, 92);
  const h = rng.int(50, 72);
  const t = rng.int(0, 3);
  const m = w / 2;
  let s = "";
  if (t === 0) {
    // cacto
    const k = "#4cb86a";
    const p = rng.int(80, 130);
    s += merge(
      [
        [0, -h - p * 0.42, 21, p * 0.56],
        [P`M0 ${-h - p * 0.4} H34 V${-h - p * 0.72}`, 17],
        [P`M0 ${-h - p * 0.22} H-32 V${-h - p * 0.5}`, 15],
      ],
      k,
    );
    s += stroke(
      P`M-7 ${-h - p * 0.76} V${-h - 12} M8 ${-h - p * 0.76} V${-h - 12}`,
      shade(k, -0.25),
      3,
    );
    s += circ(0, -h - p - 2, 8, "#e85d9e");
  } else if (t === 1) {
    // arbusto florido
    s += merge(
      [
        [-20, -h - 18, 24, 24],
        [20, -h - 20, 25, 25],
        [0, -h - 46, 28, 28],
      ],
      rng.pick(["#4cb86a", "#3f8a5a"]),
    );
    for (let i = 0; i < 5; i++) {
      s += circ(
        -26 + i * 13,
        -h - 22 - ((i * 17) % 34),
        6,
        rng.pick(["#e85d9e", "#ffd23f", "#ffffff", "#e8443a"]),
        3,
      );
    }
  } else if (t === 2) {
    // folhas compridas
    for (const [x, p] of [
      [-46, 66],
      [46, 66],
      [-24, 92],
      [24, 92],
      [0, 106],
    ] as [number, number][]) {
      s += shape(
        P`M-7 ${-h} Q${x * 0.5 - 13} ${-h - p * 0.6} ${x} ${-h - p} Q${x * 0.5 + 13} ${-h - p * 0.5} 7 ${-h} Z`,
        p === 92 ? "#3f8a5a" : "#4cb86a",
      );
    }
  } else {
    // flores
    for (const [x, p, k] of [
      [-22, 60, "#e8443a"],
      [4, 84, "#ffd23f"],
      [26, 56, "#e85d9e"],
    ] as [number, number, string][]) {
      s += cord(P`M${x * 0.5} ${4 - h} Q${x * 0.6} ${-h - p * 0.5} ${x} ${-h - p}`, "#4cb86a", 3);
      s += merge(
        [
          [x - 9, -h - p, 8, 8],
          [x + 9, -h - p, 8, 8],
          [x, -h - p - 9, 8, 8],
          [x, 9 - h - p, 8, 8],
        ],
        k,
      );
      s += circ(x, -h - p, 5.5, "#8a5a3b", 0);
    }
  }
  s +=
    shape(P`M${4 - m} ${8 - h} H${m - 4} L${m - 13} -2 H${13 - m} Z`, c) +
    rect(-m - 2, -h - 4, w + 4, 16, shade(c, 0.15), 4);
  return made(s, 54, h + (t === 0 ? 143 : 111), w, h + 4);
}

function tree(rng: StageRng): PropDrawing {
  const t = rng.int(0, 4);
  const h = rng.int(420, 620);
  const k = rng.pick(WOOD);
  const g = rng.pick(LEAF);
  const w = rng.int(34, 48);
  const pine = rng.pick(["#3f8a5a", "#2f8f9d", "#4cb86a"]);
  const snow = rng.int(0, 2) === 0;
  let s = "";
  if (t === 0) {
    s += rect(-w / 2, -h * 0.24, w, h * 0.24, k);
    for (let i = 0; i < 3; i++) {
      const y = -h * (0.14 + i * 0.23);
      const q = h * 0.23 * (1 - i * 0.22);
      const tip = y - h * 0.4;
      s += shape(
        P`M${-q} ${y} Q${-q * 0.4} ${y - h * 0.14} 0 ${tip} Q${q * 0.4} ${y - h * 0.14} ${q} ${y} Q${q * 0.5} ${y + 15} 0 ${y + 3} Q${-q * 0.5} ${y + 15} ${-q} ${y} Z`,
        i === 1 ? shade(pine, 0.08) : pine,
      );
      if (snow) {
        s += shape(
          P`M${-q * 0.24} ${tip + h * 0.14} Q${-q * 0.1} ${tip + h * 0.07} 0 ${tip} Q${q * 0.1} ${tip + h * 0.07} ${q * 0.24} ${tip + h * 0.14} Q${q * 0.1} ${tip + h * 0.1} 0 ${tip + h * 0.15} Q${-q * 0.1} ${tip + h * 0.1} ${-q * 0.24} ${tip + h * 0.14} Z`,
          "#ffffff",
        );
      }
    }
    return made(s, h * 0.23 + 3, h + 3, 0, 0);
  }
  if (t === 4) {
    // árvore seca
    const c = shade(k, -0.1);
    s += cord(
      P`M0 ${-h * 0.4} L-66 ${-h * 0.6} L-82 ${-h * 0.76} M-44 ${-h * 0.54} L-94 ${-h * 0.56}`,
      c,
      13,
    );
    s += cord(
      P`M4 ${-h * 0.36} L58 ${-h * 0.58} L62 ${-h * 0.76} M44 ${-h * 0.52} L98 ${-h * 0.6}`,
      c,
      13,
    );
    s += shape(
      P`M${-w * 0.7} 0 Q${-w * 0.3} -20 ${-w * 0.3} ${-h * 0.5} L-14 ${-h * 0.84} L-4 ${-h * 0.84} L${w * 0.3} ${-h * 0.5} Q${w * 0.3} -20 ${w * 0.7} 0 Z`,
      c,
    );
    s += ell(3, -h * 0.24, 8, 13, INK, 0);
    return made(s, 109, h * 0.84 + 3, 0, 0);
  }
  const r = h * 0.2;
  s += shape(
    P`M${-w * 0.75} 0 Q${-w * 0.4} -20 ${-w * 0.36} ${-h * 0.5} H${w * 0.36} Q${w * 0.4} -20 ${w * 0.75} 0 Z`,
    k,
  );
  s += stroke(P`M${-w * 0.1} -60 V-104 M${w * 0.12} -128 V-158`, shade(k, -0.3), 3.5);
  s += merge(
    [
      [0, r - h, r, r],
      [-r * 0.95, -h * 0.62, r * 0.8, r * 0.8],
      [r * 0.95, -h * 0.6, r * 0.84, r * 0.84],
      [0, -h * 0.56, r * 0.9, r * 0.9],
    ],
    g,
  );
  s +=
    circ(-r * 0.4, -h * 0.84, r * 0.3, shade(g, 0.16), 0) +
    circ(-r * 0.8, -h * 0.7, r * 0.22, shade(g, 0.16), 0);
  if (t === 2) {
    // frutas
    for (const [x, y] of [
      [-0.9, 0.58],
      [-0.3, 0.7],
      [0.4, 0.8],
      [0.95, 0.62],
      [0.2, 0.56],
      [-0.5, 0.86],
    ] as [number, number][]) {
      s +=
        circ(x * r, -h * y, 11, g === "#ff8a3d" ? "#ffd23f" : "#e8443a") +
        stroke(P`M${x * r} ${-h * y - 11} L${x * r + 3} ${-h * y - 18}`, INK, 3);
    }
  }
  if (t === 3) {
    // florzinhas
    for (let i = 0; i < 9; i++)
      s += circ(
        (((i * 37) % 100) / 50 - 1) * r,
        -h * (0.54 + ((i * 29) % 40) / 100),
        6.5,
        "#ffffff",
        0,
      );
  }
  return made(s, r * 1.8 + 5, h + 5, 0, 0);
}

function bush(rng: StageRng): PropDrawing {
  const c = rng.pick(LEAF);
  const n = rng.int(2, 4);
  const q = rng.int(28, 42);
  const t = rng.int(0, 2);
  const parts: Blob[] = [];
  let s = "";
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * q * 1.18;
    const y = i % 2 === 1 ? -q * 1.12 : -q * 0.86;
    const r = i % 2 === 1 ? q * 1.06 : q * 0.86;
    parts.push([x, y, r, r]);
    s += stroke(
      P`M${x - q * 0.4} ${y - q * 0.3} Q${x - q * 0.1} ${y - q * 0.62} ${x + q * 0.24} ${y - q * 0.4}`,
      shade(c, 0.28),
      4,
    );
  }
  // base reta entre a primeira e a última bola
  const e = ((n - 1) / 2) * q * 1.18;
  parts.push([P`M${-e} ${-q * 0.4} H${e}`, q * 0.8]);
  s = merge(parts, c) + s;
  if (t > 0) {
    for (let i = 0; i < n * 3; i++) {
      s += circ(
        (((i * 62) % 100) / 100 - 0.5) * n * q * 0.75,
        -q * (0.35 + ((i * 47) % 100) / 100),
        6.5,
        t === 1 ? "#e8443a" : "#ffffff",
        3,
      );
    }
  }
  return made(s, q * (n * 0.59 + 0.5) + 5, q * 2.18 + 5, 0, 0);
}

function rock(rng: StageRng): PropDrawing {
  const w = rng.int(86, 180);
  const h = rng.int(54, 112);
  const c = rng.pick(["#9aa0a6", "#8a8f98", "#a89c8a", "#6b7280"]);
  const a = rng.next();
  const moss = rng.int(0, 1) === 1;
  const px = w * (0.06 + a * 0.1); // pico
  const py = -h * (0.7 - a * 0.1); // ombro direito
  const d = P`M${-w / 2} -2 L${-w * 0.45} ${-h * (0.42 + a * 0.2)} L${-w * 0.2} ${-h * 0.92} L${px} ${-h} L${w * 0.36} ${py} L${w / 2} ${-h * 0.24} L${w * 0.47} -2 Z`;
  let s = shape(d, c);
  s += shape(
    P`M${-w * 0.2} ${-h * 0.92} L${px} ${-h} L${w * 0.36} ${py} L${w * 0.04} ${-h * 0.62} Z`,
    shade(c, 0.25),
    0,
  );
  s += stroke(
    P`M${w * 0.04} ${-h * 0.62} L${-w * 0.06} ${-h * 0.3} M${w * 0.04} ${-h * 0.62} L${w * 0.22} ${-h * 0.36}`,
    shade(c, -0.28),
    3.5,
  );
  s += shape(d, "none");
  if (moss) {
    s += shape(
      P`M${-w * 0.27} ${-h * 0.8} L${-w * 0.2} ${-h * 0.95} L${px} ${-h - 3} L${w * 0.2} ${-h * 0.86} Q${w * 0.12} ${-h * 0.68} ${w * 0.04} ${-h * 0.82} Q${-w * 0.04} ${-h * 0.62} ${-w * 0.1} ${-h * 0.8} Q${-w * 0.2} ${-h * 0.62} ${-w * 0.27} ${-h * 0.8} Z`,
      "#4cb86a",
    );
  }
  return made(s, w / 2 + 3, h + 6, w * 0.84, h * 0.9);
}

function log(rng: StageRng): PropDrawing {
  const w = rng.int(170, 260);
  const r = rng.int(26, 36);
  const c = rng.pick(WOOD);
  const t = rng.int(0, 2);
  const x1 = w / 2 - r;
  let s = rect(-w / 2, -2 * r, w - r, 2 * r, c, r * 0.6);
  s += stroke(
    P`M${26 - w / 2} ${-r * 1.5} H${w * 0.02} M${-w * 0.16} ${-r * 0.95} H${w * 0.22} M${34 - w / 2} ${-r * 0.5} H${-w * 0.06}`,
    shade(c, -0.28),
    3.5,
  );
  s +=
    ell(x1, -r, r * 0.72, r, shade(c, 0.35)) + ell(x1, -r, r * 0.4, r * 0.58, shade(c, -0.05), 0);
  s +=
    ell(x1, -r, r * 0.3, r * 0.45, shade(c, 0.35), 0) +
    ell(x1, -r, r * 0.12, r * 0.18, shade(c, -0.1), 0);
  if (t === 0) {
    s += shape(
      P`M${-w * 0.36} ${2 - 2 * r} Q${-w * 0.3} ${-2 * r - 13} ${-w * 0.2} ${-2 * r - 5} Q${-w * 0.1} ${-2 * r - 13} ${-w * 0.02} ${2 - 2 * r} Q${-w * 0.1} ${16 - 2 * r} ${-w * 0.18} ${9 - 2 * r} Q${-w * 0.28} ${18 - 2 * r} ${-w * 0.36} ${2 - 2 * r} Z`,
      "#4cb86a",
    );
  } else {
    for (const [x, q] of [
      [-w * 0.3, 1],
      [-w * 0.16, 0.7],
    ] as [number, number][]) {
      s += rect(x - 5 * q, -2 * r - 18 * q, 10 * q, 20 * q, "#f4efe0", 2);
      s += shape(
        P`M${x - 17 * q} ${-2 * r - 16 * q} C${x - 17 * q} ${-2 * r - 36 * q} ${x + 17 * q} ${-2 * r - 36 * q} ${x + 17 * q} ${-2 * r - 16 * q} Z`,
        t === 1 ? "#e8443a" : "#ffd23f",
      );
    }
  }
  return made(s, w / 2 + 3, 2 * r + 34, w, 2 * r);
}

function toadstool(x: number, h: number, c: string): string {
  const m = h * 0.46;
  let s = shape(
    P`M${x - h * 0.13} ${-h * 0.62} Q${x - h * 0.1} ${-h * 0.2} ${x - h * 0.2} -1 H${x + h * 0.2} Q${x + h * 0.1} ${-h * 0.2} ${x + h * 0.13} ${-h * 0.62} Z`,
    "#f4efe0",
  );
  s += shape(
    P`M${x - m} ${-h * 0.54} C${x - m} ${-h * 1.14} ${x + m} ${-h * 1.14} ${x + m} ${-h * 0.54} Q${x} ${-h * 0.42} ${x - m} ${-h * 0.54} Z`,
    c,
  );
  s +=
    circ(x - m * 0.4, -h * 0.72, h * 0.075, "#ffffff", 0) +
    circ(x + m * 0.2, -h * 0.84, h * 0.09, "#ffffff", 0) +
    circ(x + m * 0.54, -h * 0.64, h * 0.06, "#ffffff", 0);
  return s;
}

function mushroom(rng: StageRng): PropDrawing {
  const n = rng.int(1, 3);
  const c = rng.pick(["#e8443a", "#ff8a3d", "#6b5bd2", "#e85d9e", "#2f8f9d", "#8a5a3b"]);
  const h = rng.int(62, 128);
  let s = "";
  if (n > 1) s += toadstool(-h * 0.52, h * 0.62, c);
  if (n > 2) s += toadstool(h * 0.5, h * 0.48, c);
  s += toadstool(0, h, c);
  return made(s, h * (n > 1 ? 0.81 : 0.46) + 3, h + 3, 0, 0);
}

function campfire(rng: StageRng): PropDrawing {
  const c = rng.pick(WOOD);
  const h = rng.int(74, 108);
  let s = circ(0, -h * 0.75, h * 0.75, "#ffd23f", 0, ".18");
  s += shape(
    P`M-32 -16 C-46 ${-h * 0.5} -16 ${-h * 0.56} -18 ${-h * 0.86} C2 ${-h * 0.8} -2 ${-h * 0.98} 6 ${-h * 1.16} C16 ${-h * 0.86} 42 ${-h * 0.6} 32 -16 Z`,
    "#ff8a3d",
  );
  s += shape(
    P`M-16 -14 C-22 ${-h * 0.36} -4 ${-h * 0.4} 0 ${-h * 0.66} C8 ${-h * 0.42} 22 ${-h * 0.36} 16 -14 Z`,
    "#ffd23f",
    0,
  );
  s += cord("M-44 -10 L40 -24", c, 13) + cord("M44 -10 L-40 -24", shade(c, 0.12), 13);
  for (const [x, q] of [
    [-54, 14],
    [-28, 11],
    [0, 12],
    [28, 11],
    [54, 14],
  ] as [number, number][]) {
    s += ell(x, -q * 0.62, q, q * 0.74, q === 14 ? "#8a8f98" : "#9aa0a6");
  }
  return made(s, h * 0.75 > 70 ? h * 0.75 : 70, h * 1.5, 0, 0);
}

function tent(rng: StageRng): PropDrawing {
  const c = rng.pick(["#ff8a3d", "#4cb86a", "#3f6fa8", "#e8443a", "#ffd23f"]);
  const w = rng.int(270, 350);
  const h = rng.int(170, 220);
  const band = rng.int(0, 1) === 1;
  const m = w / 2;
  const x = -w * 0.06; // cumeeira
  const front = P`M${-m} 0 L${x} ${-h} L${w * 0.24} 0 Z`;
  let s = stroke(P`M${4 - m} -4 L${-m - 30} 0 M${m - 4} -4 L${m + 30} 0`, INK, 4);
  s += shape(P`M${-m} 0 L${x} ${-h} H${w * 0.12} L${m} 0 Z`, shade(c, -0.18)) + shape(front, c);
  if (band)
    s += shape(
      P`M${-w * 0.36} ${-h * 0.32} L${-w * 0.26} ${-h * 0.55} L${w * 0.074} ${-h * 0.55} L${w * 0.143} ${-h * 0.32} Z`,
      "#ffffff",
      0,
    );
  s += shape(P`M${-w * 0.2} 0 L${-w * 0.055} ${-h * 0.66} L${w * 0.06} 0 Z`, INK);
  s += shape(
    P`M${-w * 0.055} ${-h * 0.66} L${w * 0.06} 0 H${w * 0.12} Q${w * 0.06} ${-h * 0.24} ${-w * 0.055} ${-h * 0.66} Z`,
    shade(c, 0.25),
  );
  s += shape(front, "none") + stroke(P`M${x} ${-h} V${-h - 34}`, INK, 5);
  s += shape(P`M${x} ${-h - 34} L${x + 32} ${-h - 24} L${x} ${-h - 13} Z`, "#ffd23f");
  return made(s, m + 33, h + 38, 0, 0);
}

function fence(rng: StageRng): PropDrawing {
  const n = rng.int(4, 7);
  const c = rng.pick([...WOOD, "#ffffff", "#ffffff"]);
  const pointed = rng.int(0, 1) === 1;
  const h = rng.int(96, 126);
  const w = n * 38;
  let s = "";
  for (const u of [0.34, 0.72]) s += rect(-w / 2 - 6, -h * u - 7, w + 12, 14, shade(c, -0.12), 3);
  for (let i = 0; i < n; i++) {
    const x = 7 - w / 2 + i * 38;
    const q = h - ((i * 7) % 3) * 4;
    if (pointed) s += shape(P`M${x} -1 V${14 - q} L${x + 12} ${-q} L${x + 24} ${14 - q} V-1 Z`, c);
    else s += rect(x, -q, 24, q - 1, c, 4);
    s += circ(x + 12, -h * 0.34, 2.4, INK, 0) + circ(x + 12, -h * 0.72, 2.4, INK, 0);
  }
  return made(s, w / 2 + 9, h + 3, w, h * 0.9);
}

function draw(kind: string, rng: StageRng, lit: boolean): PropDrawing {
  switch (kind) {
    case "crate":
      return crate(rng);
    case "barrel":
      return barrel(rng);
    case "chest":
      return chest(rng);
    case "lamp":
      return lamp(rng, lit);
    case "bench":
      return bench(rng);
    case "bin":
      return bin(rng);
    case "hydrant":
      return hydrant(rng);
    case "mailbox":
      return mailbox(rng);
    case "cone":
      return cone(rng);
    case "sign":
      return sign(rng);
    case "vending":
      return vending(rng, lit);
    case "car":
      return car(rng, lit);
    case "planter":
      return planter(rng);
    case "tree":
      return tree(rng);
    case "bush":
      return bush(rng);
    case "rock":
      return rock(rng);
    case "log":
      return log(rng);
    case "mushroom":
      return mushroom(rng);
    case "campfire":
      return campfire(rng);
    case "tent":
      return tent(rng);
    default:
      return fence(rng);
  }
}
// </objetos>

const TWO32 = 4294967296;

/** Problemas do prop.json (vazio quando válido). */
export function propProblems(prop: Prop): string[] {
  if (!PROP_KINDS.some((k) => k.id === prop.kind)) return [`objeto desconhecido: "${prop.kind}"`];
  if (!Number.isInteger(prop.seed) || prop.seed < 0 || prop.seed >= TWO32)
    return [`semente inválida: ${prop.seed}`];
  return [];
}

/** Espalha os bits (finalizador do MurmurHash3): sementes vizinhas não podem dar objetos parecidos. */
function mix(n: number): number {
  let h = n >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Sorteio de um objeto: depende do tipo (posição em PROP_KINDS) e da semente. */
export function propRng(kindIndex: number, seed: number): StageRng {
  return new StageRng(mix((seed + (kindIndex + 1) * 1000003) % TWO32));
}

/** Desenha um objeto: o miolo do SVG, a área ocupada e a caixa de colisão. */
export function drawProp(prop: Prop): PropDrawing {
  const problems = propProblems(prop);
  if (problems.length) throw new Error(problems.join("; "));
  const index = PROP_KINDS.findIndex((k) => k.id === prop.kind);
  return draw(prop.kind, propRng(index, prop.seed), prop.lit === true);
}

export interface PropFrame {
  svg: string;
  /** Tamanho da imagem em pixels. */
  size: [number, number];
  /** Ponto do objeto que fica no chão (x = 0, y = 0), em pixels da imagem. */
  origin: [number, number];
}

/**
 * SVG de um objeto na escala pedida (pixels por unidade; o personagem usa altura / 356).
 * A imagem tem tamanho inteiro e o ponto do chão cai num pixel inteiro.
 */
export function renderProp(prop: Prop, scale = 1): PropFrame {
  const { svg, box } = drawProp(prop);
  const left = Math.ceil(-box[0] * scale);
  const up = Math.ceil(-box[1] * scale);
  const w = left + Math.ceil((box[0] + box[2]) * scale);
  const h = up + Math.ceil((box[1] + box[3]) * scale);
  const size = `${fmt(w / scale)} ${fmt(h / scale)}`;
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(-left / scale)} ${fmt(-up / scale)} ${size}" width="${fmt(w / scale)}" height="${fmt(h / scale)}">${svg}</svg>`,
    size: [w, h],
    origin: [left, up],
  };
}
