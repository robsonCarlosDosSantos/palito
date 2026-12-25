// Pixel art: do desenho rasterizado (4×4 amostras por pixel) para pixels limpos. Contrato: docs/PIXEL_ART.md.
// Puro: sem DOM. Qualquer mudança aqui exige a mesma mudança em palito_pixel.gd e nos goldens.
import { INK, roundHalfAway } from "./math.ts";
import type { Pose } from "./types.ts";

/** Versão da conversão. Suba quando a saída mudar (entra na chave de cache do Godot). */
export const PIXEL_VERSION = 1;

/** Amostras por lado de cada pixel final: o SVG é rasterizado 4 vezes maior que a arte. */
export const PIXEL_SAMPLES = 4;

/** Quantas cores a arte usa: 0 = todas as do desenho. */
export type PixelColors = 0 | 16 | 4;

/** Paletas reduzidas. A primeira cor é a do contorno; os 4 tons vão do escuro ao claro. */
export const PIXEL_PALETTES: Readonly<Record<16 | 4, readonly string[]>> = {
  16: [
    "#1d1d22",
    "#ffffff",
    "#a0a6ae",
    "#3b4468",
    "#e8443a",
    "#ff8a3d",
    "#ffd23f",
    "#4cb86a",
    "#256b4d",
    "#3f6fa8",
    "#8fcbf0",
    "#6b5bd2",
    "#e85d9e",
    "#f0c8a0",
    "#c98e62",
    "#8a5a3b",
  ],
  4: ["#16261c", "#3d6b4a", "#8fb56a", "#dcebb4"],
};

/** Imagem RGBA de 8 bits, com alfa reta (não pré-multiplicada). */
export interface PixelImage {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
}

/** Camada de cenário: a paleta reduzida separa o que está na frente do que está atrás. */
export interface PixelLayer {
  /** Id da camada (sky, clouds, far, mid, near). */
  id: string;
  /** As 3 faixas do céu do tema. */
  sky: readonly string[];
}

// ---------- tamanhos e pose ----------

/** Altura da arte, em pixels, para o personagem ocupar `target` px de tela. */
export function pixelHeight(target: number, size: number): number {
  return Math.max(1, Math.floor(target / size + 0.5));
}

/** Idem para cenários: múltiplo de 6, para a camada emendar e o chão cair num pixel inteiro. */
export function stagePixelHeight(target: number, size: number): number {
  return Math.max(6, Math.ceil(target / (6 * size)) * 6);
}

/** Do pescoço (y 120) ao topo da cabeça (y 32), em unidades da prancheta. */
const HEAD_REACH = 88;

/**
 * Encaixa a pose na grade: o corpo sobe e desce em pixels inteiros e a cabeça inclina em passos de
 * 1 pixel no topo. Sem isso o rosto muda de desenho a cada quadro.
 * `bob` é a escala do sobe e desce do corpo (`bodyShape`), que o renderizador aplica depois.
 */
export function snapPose(pose: Pose, height: number, bob = 1): Pose {
  const u = 356 / height;
  const step = ((u / HEAD_REACH) * 180) / Math.PI;
  return {
    ...pose,
    bob: (roundHalfAway((pose.bob * bob) / u) * u) / bob,
    tilt: roundHalfAway(pose.tilt / step) * step,
  };
}

// ---------- votação ----------

type Rgb = readonly [number, number, number];

function rgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Pixel opaco como inteiro de 32 bits com sinal (bytes R, G, B, A na memória). */
function opaque(hex: string): number {
  const [r, g, b] = rgb(hex);
  return (255 << 24) | (b << 16) | (g << 8) | r;
}

const N = PIXEL_SAMPLES;
const INK_PX = opaque(INK);

/** Média das 16 amostras em dois passos de 2×2, com o mesmo arredondamento do Image.shrink_x2 do Godot. */
function mean(s: Int32Array, o: number, stride: number): number {
  let out = 0;
  for (let ch = 0; ch < 32; ch += 8) {
    let sum = 2;
    for (let y = 0; y < N; y += 2)
      for (let x = 0; x < N; x += 2) {
        const p = o + y * stride + x;
        const quad =
          ((s[p]! >>> ch) & 255) +
          ((s[p + 1]! >>> ch) & 255) +
          ((s[p + stride]! >>> ch) & 255) +
          ((s[p + stride + 1]! >>> ch) & 255);
        sum += (quad + 2) >> 2;
      }
    out |= (sum >> 2) << ch;
  }
  return out;
}

/** Cor mais votada do bloco. Empate: a que vem primeiro na ordem crescente dos inteiros. */
function vote(s: Int32Array, o: number, stride: number, block: Int32Array): number {
  for (let y = 0, n = 0; y < N; y++)
    for (let x = 0; x < N; x++) block[n++] = s[o + y * stride + x]!;
  block.sort(); // alfa >= 128 é o bit de sinal: as amostras sólidas vêm primeiro
  let solid = 0;
  while (solid < block.length && block[solid]! < 0) solid++;
  // metade ou mais de amostras sólidas: só elas votam; senão, só as outras (vazio, sombra, brilho)
  const isSolid = solid * 2 >= block.length;
  const end = isSolid ? solid : block.length;
  let best = 0;
  let votes = 0;
  for (let i = isSolid ? 0 : solid; i < end;) {
    const v = block[i]!;
    let j = i + 1;
    while (j < end && block[j] === v) j++;
    const w = (j - i) * (v === INK_PX ? 3 : 2); // o contorno vale 1,5 voto: linhas finas não somem
    if (w > votes) {
      votes = w;
      best = v;
    }
    i = j;
  }
  return best;
}

function reduce(src: PixelImage): Int32Array {
  const w = src.width / N;
  const h = src.height / N;
  if (!Number.isInteger(w) || !Number.isInteger(h))
    throw new Error(`a imagem precisa ter ${N} amostras por pixel: ${src.width}×${src.height}`);
  const s = new Int32Array(src.data.slice().buffer);
  const out = new Int32Array(w * h);
  const block = new Int32Array(N * N);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = (y * src.width + x) * N;
      const c = s[o + 2 * src.width + 2]!;
      // bloco liso: a amostra (2, 2), a (0, 1) e a média são iguais
      const flat = c === s[o + src.width] && c === mean(s, o, src.width);
      out[y * w + x] = flat ? c : vote(s, o, src.width, block);
    }
  return out;
}

// ---------- paletas ----------

/** Luz da cor (0 a 255.000), só com inteiros. */
function lightness([r, g, b]: Rgb): number {
  return r * 299 + g * 587 + b * 114;
}

/** Distância entre cores, só com inteiros: RGB ponderado ("redmean") mais a diferença de matiz. */
function distance(a: Rgb, b: Rgb): number {
  const r = a[0] - b[0];
  const g = a[1] - b[1];
  const bl = a[2] - b[2];
  const sum = a[0] + b[0];
  const rg = r - g;
  const gb = g - bl;
  return (
    (1024 + sum) * r * r + 2048 * g * g + (1534 - sum) * bl * bl + 4096 * (rg * rg + gb * gb) // sem isto, pele na sombra vira cinza
  );
}

function nearest(c: Rgb, colors: 16 | 4, avoid: readonly string[]): string {
  let best = "";
  let min = Infinity;
  for (const p of PIXEL_PALETTES[colors]) {
    if (avoid.includes(p)) continue;
    const d = colors === 4 ? Math.abs(lightness(c) - lightness(rgb(p))) : distance(c, rgb(p));
    if (d < min) {
      min = d;
      best = p;
    }
  }
  return best;
}

/**
 * Cor da paleta reduzida para uma cor do desenho (#rrggbb). Cada camada deixa de usar as cores que a
 * fariam sumir no que está atrás ou se confundir com o contorno.
 */
export function pixelColor(hex: string, colors: PixelColors, layer?: PixelLayer): string {
  if (!colors) return hex;
  const p = PIXEL_PALETTES[colors];
  const c = rgb(hex);
  const noGray = colors === 16 ? [p[2]!] : []; // cinza no céu: o halo do sol viraria um anel
  const sky = (band: number): string => nearest(rgb(layer!.sky[band]!), colors, noGray);
  switch (layer?.id) {
    case "sky":
      return nearest(c, colors, noGray);
    case "clouds":
      return nearest(c, colors, [sky(0)]);
    case "far":
      return nearest(c, colors, [sky(0), sky(1)]);
    default:
      // personagem e camadas com contorno: só o que é tão escuro quanto ele usa a cor dele
      return lightness(c) <= lightness(rgb(INK)) ? p[0]! : nearest(c, colors, [p[0]!]);
  }
}

function recolor(px: Int32Array, colors: 16 | 4, layer?: PixelLayer): void {
  const memo = new Map<number, number>();
  for (let i = 0; i < px.length; i++) {
    const v = px[i]!;
    let to = memo.get(v);
    if (to === undefined) {
      const hex = (((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255)).toString(16);
      // alfa < 128 (sombra, brilho): não há meio-termo numa paleta reduzida
      to = v < 0 ? opaque(pixelColor("#" + hex.padStart(6, "0"), colors, layer)) : 0;
      memo.set(v, to);
    }
    px[i] = to;
  }
}

// ---------- céu ----------

/** Matriz de Bayer 4×4: a ordem em que os pontos da faixa de baixo aparecem. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Troca as divisas entre as 3 faixas do céu (45% e 75% da altura) por uma transição pontilhada. */
function ditherSky(px: Int32Array, w: number, h: number, sky: readonly number[]): void {
  const limits = [Math.floor((h * 9 + 10) / 20), Math.floor((h * 3 + 2) / 4)];
  const r = Math.max(1, Math.floor((h + 10) / 20));
  limits.forEach((y0, i) => {
    const a = sky[i]!;
    const b = sky[i + 1]!;
    if (a === b) return;
    for (let y = Math.max(0, y0 - r); y < Math.min(h, y0 + r); y++)
      for (let x = 0; x < w; x++) {
        const v = px[y * w + x];
        if (v !== a && v !== b) continue; // sol, lua e estrelas ficam como estão
        const level = 2 * BAYER[(y % 4) * 4 + (x % 4)]! + 1;
        px[y * w + x] = 16 * (y - y0 + r) > level * r ? b : a;
      }
  });
}

// ---------- entrada ----------

/**
 * Converte um raster com 4×4 amostras por pixel em pixel art (largura e altura ÷ 4).
 * `layer` só nos cenários.
 */
export function pixelArt(
  src: PixelImage,
  colors: PixelColors = 0,
  layer?: PixelLayer,
): PixelImage & { data: Uint8ClampedArray<ArrayBuffer> } {
  const px = reduce(src);
  const width = src.width / N;
  const height = src.height / N;
  if (colors) recolor(px, colors, layer);
  if (layer?.id === "sky")
    ditherSky(
      px,
      width,
      height,
      layer.sky.map((c) => opaque(pixelColor(c, colors, layer))),
    );
  return { width, height, data: new Uint8ClampedArray(px.buffer as ArrayBuffer) };
}
