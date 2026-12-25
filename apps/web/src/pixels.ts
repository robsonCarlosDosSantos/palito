// Visual em pixel art nas prévias e na exportação (docs/PIXEL_ART.md). A conversão é a do core, a mesma do
// addon; aqui só se rasteriza o SVG no navegador. O visual é do jogo: não entra no character.json.
import {
  PIXEL_SAMPLES,
  pixelArt,
  renderSheet,
  type Catalog,
  type Character,
  type View,
  type PixelColors,
  type PixelLayer,
  type Sheet,
} from "@palito/core";
import { t } from "./i18n.ts";

export const LOOKS = ["vector", "pixel", "pixel16", "pixel4"] as const;
export type Look = (typeof LOOKS)[number];

/** Altura da arte na prévia do criador e na folha PNG: o contorno fica com exatamente 1 pixel. */
export const ART_HEIGHT = 89;

/** Paleta do visual; null = vetor. */
export function lookColors(look: Look): PixelColors | null {
  return { vector: null, pixel: 0, pixel16: 16, pixel4: 4 }[look] as PixelColors | null;
}

export function lookButtons(current: Look): string {
  return LOOKS.map(
    (l) => `<button data-look="${l}" aria-pressed="${l === current}">${t(`look.${l}`)}</button>`,
  ).join("");
}

/** Como ligar o visual atual no Godot. */
export function lookTip(
  look: Look,
  key: "look.tip" | "look.sceneTip" | "look.propTip" | "look.creatureTip",
): string {
  const colors = lookColors(look);
  if (colors === null) return "";
  return t(key, { colors: colors ? `, pixel_colors = ${colors}` : "" });
}

/** Desenha um SVG num canvas com o tamanho pedido, em pixels. */
export async function rasterize(
  svg: string,
  width: number,
  height: number,
): Promise<HTMLCanvasElement> {
  // o tamanho vai no próprio SVG: alguns navegadores rasterizam no tamanho original e depois ampliam
  const sized = svg.replace(
    / width="[^"]*" height="[^"]*"/,
    ` width="${width}" height="${height}" preserveAspectRatio="none"`,
  );
  const url = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("svg"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d", { willReadFrequently: true })!.drawImage(img, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Converte um SVG em pixel art. width e height: tamanho da arte. */
export async function pixelCanvas(
  svg: string,
  width: number,
  height: number,
  colors: PixelColors,
  layer?: PixelLayer,
): Promise<HTMLCanvasElement> {
  const [w, h] = [width * PIXEL_SAMPLES, height * PIXEL_SAMPLES];
  const canvas = await rasterize(svg, w, h);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const art = pixelArt(ctx.getImageData(0, 0, w, h), colors, layer);
  canvas.width = width;
  canvas.height = height;
  ctx.putImageData(new ImageData(art.data, width, height), 0, 0);
  return canvas;
}

export interface PixelSheet {
  pages: HTMLCanvasElement[];
  meta: Sheet["meta"];
}

/** Folha do personagem em pixel art, com as medidas em pixels da arte. */
export async function pixelSheet(
  cat: Catalog,
  ch: Character,
  animations: string[],
  height: number,
  colors: PixelColors,
  view: View = "side",
): Promise<PixelSheet> {
  const sheet = renderSheet(cat, ch, { height, animations, view, snap: true });
  const pages: HTMLCanvasElement[] = [];
  for (const p of sheet.pages) pages.push(await pixelCanvas(p.svg, p.size[0], p.size[1], colors));
  // o pé cai num pixel inteiro, como no addon
  const [x, y] = sheet.meta.origin;
  return { pages, meta: { ...sheet.meta, origin: [Math.round(x), Math.round(y)] } };
}

/** Maior ampliação inteira (em pixels da tela) que cabe em `box` px de CSS; devolve px de CSS por pixel. */
export function crispZoom(box: number, art: number): number {
  const dpr = window.devicePixelRatio || 1;
  return Math.max(1, Math.floor((box * dpr) / art)) / dpr;
}
