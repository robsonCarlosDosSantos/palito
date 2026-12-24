// Matemática e primitivas de texto do renderizador. Contrato: docs/RENDERING_SPEC.md §1–4.
// Puro: sem DOM. Qualquer mudança aqui exige a mesma mudança no GDScript e nos goldens.

export type Vec = readonly [number, number];

export const INK = "#1d1d22";
export const LW = 4;

/** Formata um número com exatamente 1 casa, arredondando o meio para longe de zero. */
export function fmt(v: number): string {
  let r = (Math.sign(v) * Math.floor(Math.abs(v) * 10 + 0.5)) / 10;
  if (r === 0) r = 0; // elimina -0
  return r.toFixed(1);
}

/** Largura de traço: inteiro sai como está ("15"); senão, via fmt. */
export function num(w: number): string {
  return Number.isInteger(w) ? String(w) : fmt(w);
}

function channels(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function lum(h: string): number {
  const [r, g, b] = channels(h);
  return (r * 0.299 + g * 0.587 + b * 0.114) / 255;
}

export function roundHalfAway(v: number): number {
  return Math.sign(v) * Math.floor(Math.abs(v) + 0.5);
}

export function shade(h: string, a: number): string {
  const out = channels(h).map((v) => {
    const s = a > 0 ? v + (255 - v) * a : v * (1 + a);
    return Math.max(0, Math.min(255, roundHalfAway(s)));
  });
  return "#" + out.map((v) => v.toString(16).padStart(2, "0")).join("");
}

/** Tom de detalhe (barras, fitas, solas). */
export function det(h: string): string {
  return lum(h) > 0.55 ? shade(h, -0.16) : shade(h, 0.22);
}

/** Tom "de trás" (membros e roupas do lado de lá). */
export function dk(h: string): string {
  return shade(h, -0.2);
}

/** Sola do tênis: não deixa o tênis branco sumir. */
export function light(h: string): string {
  return lum(h) > 0.85 ? "#e7e3da" : "#ffffff";
}

export function lerp(a: Vec, b: Vec, t: number): Vec {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

const RAD = Math.PI / 180;

/** Membro de dois segmentos: [origem, cotovelo/joelho, mão/pé]. Ângulos em graus, 0 = para baixo. */
export function limb(o: Vec, a1: number, a2: number, l1: number, l2: number): [Vec, Vec, Vec] {
  const k: Vec = [o[0] + Math.sin(a1 * RAD) * l1, o[1] + Math.cos(a1 * RAD) * l1];
  const e: Vec = [k[0] + Math.sin((a1 + a2) * RAD) * l2, k[1] + Math.cos((a1 + a2) * RAD) * l2];
  return [o, k, e];
}

/** Trecho de um membro, com t em [0, 2] (0–1 no segmento 1, 1–2 no segmento 2). */
export function cut(L: readonly [Vec, Vec, Vec], t0: number, t1: number): Vec[] {
  const at = (t: number): Vec => (t <= 1 ? lerp(L[0], L[1], t) : lerp(L[1], L[2], t - 1));
  const out: Vec[] = [at(t0)];
  if (t0 < 1 && 1 < t1) out.push(L[1]);
  out.push(at(t1));
  return out;
}

export function points(pts: readonly Vec[]): string {
  return pts.map((p) => `${fmt(p[0])},${fmt(p[1])}`).join(" ");
}

export function line(pts: readonly Vec[], w: number, c: string): string {
  return `<polyline points="${points(pts)}" fill="none" stroke="${c}" stroke-width="${num(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

export function tube(pts: readonly Vec[], w: number, c: string): string {
  return line(pts, w + 2 * LW, INK) + line(pts, w, c);
}

export function path(d: string, fill: string, sw: number = LW): string {
  return `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${num(sw)}" stroke-linejoin="round" stroke-linecap="round"/>`;
}
