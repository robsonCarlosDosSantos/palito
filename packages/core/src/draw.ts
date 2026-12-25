// Primitivas de texto SVG dos geradores por semente (objetos e criaturas). Formato exato em docs/PROPS.md.
// Puro: sem DOM. Qualquer mudança aqui exige a mesma mudança em palito_draw.gd e nos goldens.
import { fmt, INK, LW, num } from "./math.ts";

function border(sw: number): string {
  if (sw <= 0) return "";
  return ` stroke="${INK}" stroke-width="${num(sw)}" stroke-linejoin="round" stroke-linecap="round"`;
}

export function ell(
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

export function circ(x: number, y: number, r: number, fill: string, sw = LW, alpha = ""): string {
  return ell(x, y, r, r, fill, sw, alpha);
}

export function rect(
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  rx = 0,
  sw = LW,
): string {
  return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(rx)}" fill="${fill}"${border(sw)}/>`;
}

export function shape(d: string, fill: string, sw = LW, alpha = ""): string {
  const o = alpha ? ` opacity="${alpha}"` : "";
  return `<path d="${d}" fill="${fill}"${border(sw)}${o}/>`;
}

export function stroke(d: string, color: string, w: number): string {
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${num(w)}" stroke-linejoin="round" stroke-linecap="round"/>`;
}

/** Traço colorido com contorno por fora. */
export function cord(d: string, color: string, w: number): string {
  return stroke(d, INK, w + 2 * LW) + stroke(d, color, w);
}

/** Texto de um path: P`M${x} 0` passa cada valor por fmt. */
export function P(s: TemplateStringsArray, ...v: number[]): string {
  return s.reduce((out, text, i) => out + text + (i < v.length ? fmt(v[i]!) : ""), "");
}

/** Formas unidas com um contorno só por fora: [x, y, rx, ry] é elipse; [path, largura] é traço. */
export type Piece = [number, number, number, number] | [string, number];
export function merge(parts: readonly Piece[], fill: string): string {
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

/** Espalha os bits (finalizador do MurmurHash3): sementes vizinhas não podem dar objetos parecidos. */
export function mix(n: number): number {
  let h = n >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
