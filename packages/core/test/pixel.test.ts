import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  INK,
  lum,
  PIXEL_PALETTES,
  pixelArt,
  pixelColor,
  pixelHeight,
  renderSheet,
  snapPose,
  stagePixelHeight,
  type Catalog,
  type Character,
  type PixelImage,
  type Pose,
  type StageCatalog,
} from "../src/index.ts";

const root = new URL("../../../", import.meta.url);
const json = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, root), "utf8")) as T;
const cat = json<Catalog>("assets/dist/catalog.json");
const stages = json<StageCatalog>("assets/dist/stages.json");
const leo = json<Character>("tests/fixtures/characters/leo.json");

type Px = readonly [number, number, number, number];
const RED: Px = [232, 68, 58, 255];
const BLUE: Px = [63, 111, 168, 255];
const BLACK: Px = [29, 29, 34, 255];
const SHADOW: Px = [0, 0, 0, 31];
const NONE: Px = [0, 0, 0, 0];

/** Imagem de blocos 4×4: cada bloco é uma lista de [cor, quantas amostras], na ordem de leitura. */
function blocks(...list: (readonly [Px, number])[][]): PixelImage {
  const width = list.length * 4;
  const data = new Uint8Array(width * 4 * 4);
  list.forEach((block, b) => {
    const samples = block.flatMap(([c, n]) => Array.from({ length: n }, () => c));
    expect(samples).toHaveLength(16);
    samples.forEach((c, i) => data.set(c, (Math.floor(i / 4) * width + b * 4 + (i % 4)) * 4));
  });
  return { width, height: 4, data };
}
const pixels = (img: PixelImage): number[][] =>
  Array.from({ length: img.width * img.height }, (_, i) => [...img.data.slice(i * 4, i * 4 + 4)]);

describe("votação", () => {
  it("cada pixel fica com a cor da maioria, sem misturar", () => {
    const out = pixelArt(
      blocks(
        [[RED, 16]],
        [
          [RED, 9],
          [BLUE, 7],
        ],
        [
          [RED, 7],
          [BLUE, 9],
        ],
        [[NONE, 16]],
      ),
    );
    expect([out.width, out.height]).toEqual([4, 1]);
    expect(pixels(out)).toEqual([RED, RED, BLUE, NONE].map((c) => [...c]));
  });

  it("o contorno vale 1,5 voto: uma linha fina não some", () => {
    const out = pixelArt(
      blocks(
        [
          [RED, 9],
          [BLACK, 7],
        ],
        [
          [RED, 10],
          [BLACK, 6],
        ],
      ),
    );
    expect(pixels(out)).toEqual([[...BLACK], [...RED]]);
  });

  it("a borda é nítida: metade das amostras sólidas basta, e o resto não deixa véu", () => {
    const out = pixelArt(
      blocks(
        [
          [RED, 8],
          [NONE, 8],
        ],
        [
          [RED, 7],
          [NONE, 9],
        ],
      ),
    );
    expect(pixels(out)).toEqual([[...RED], [...NONE]]);
  });

  it("sombra e brilho continuam translúcidos com todas as cores e somem nas paletas reduzidas", () => {
    const src = blocks(
      [[SHADOW, 16]],
      [
        [SHADOW, 10],
        [NONE, 6],
      ],
    );
    expect(pixels(pixelArt(src))).toEqual([[...SHADOW], [...SHADOW]]);
    expect(pixels(pixelArt(src, 16))).toEqual([[...NONE], [...NONE]]);
    expect(pixels(pixelArt(src, 4))).toEqual([[...NONE], [...NONE]]);
  });

  it("não altera a imagem de entrada e recusa tamanho que não é múltiplo de 4", () => {
    const src = blocks([
      [RED, 9],
      [BLUE, 7],
    ]);
    const before = [...src.data];
    pixelArt(src, 16);
    expect([...src.data]).toEqual(before);
    expect(() => pixelArt({ width: 6, height: 4, data: new Uint8Array(96) })).toThrow("amostras");
  });
});

describe("paletas reduzidas", () => {
  const colors = [16, 4] as const;

  it("têm o tamanho prometido, sem cor repetida, com a cor do contorno em primeiro", () => {
    for (const n of colors) expect(new Set(PIXEL_PALETTES[n]).size).toBe(n);
    expect(PIXEL_PALETTES[16][0]).toBe(INK);
    const tones = PIXEL_PALETTES[4].map(lum);
    expect(tones).toEqual([...tones].sort((a, b) => a - b));
  });

  it("0 devolve a própria cor", () => {
    expect(pixelColor("#123456", 0)).toBe("#123456");
  });

  it("no personagem, só o que é tão escuro quanto o contorno usa a cor dele", () => {
    for (const n of colors) {
      expect(pixelColor(INK, n)).toBe(PIXEL_PALETTES[n][0]);
      for (const c of Object.values(cat.palettes).flat()) {
        const same = pixelColor(c, n) === PIXEL_PALETTES[n][0];
        expect(same, `${c} em ${n} cores`).toBe(lum(c) <= lum(INK));
      }
    }
  });

  it("pele continua pele: branco, claro, médio e escuro não viram outra cor", () => {
    const skin = (c: string): string => pixelColor(c, 16);
    expect(skin("#ffffff")).toBe("#ffffff");
    expect(skin("#f3d2b3")).toBe("#f0c8a0");
    expect(skin("#d9a27a")).toBe("#c98e62");
    expect(skin("#a8694a")).toBe("#8a5a3b");
    expect(skin("#6b4430")).toBe("#8a5a3b");
  });

  it("nuvens e fundo não somem no céu, em nenhum tema e hora", () => {
    for (const [theme, t] of Object.entries(stages.themes))
      for (const [time, c] of Object.entries(t.times))
        for (const n of colors) {
          const on = (hex: string, id: string): string => pixelColor(hex, n, { id, sky: c.sky });
          const [top, middle] = [on(c.sky[0]!, "sky"), on(c.sky[1]!, "sky")];
          expect(on(c.cloud, "clouds"), `nuvem ${theme}/${time}/${n}`).not.toBe(top);
          expect([top, middle], `fundo ${theme}/${time}/${n}`).not.toContain(on(c.far, "far"));
        }
  });
});

describe("céu", () => {
  /** Céu de 3 faixas (45% e 75%), com 4×4 amostras por pixel. */
  function sky(w: number, h: number, bands: readonly Px[]): PixelImage {
    const data = new Uint8Array(w * h * 64);
    for (let y = 0; y < h * 4; y++)
      for (let x = 0; x < w * 4; x++)
        data.set(bands[y < h * 1.8 ? 0 : y < h * 3 ? 1 : 2]!, (y * w * 4 + x) * 4);
    return { width: w * 4, height: h * 4, data };
  }
  const hex = ["#e8443a", "#3f6fa8", "#4cb86a"];
  const bands: Px[] = [RED, BLUE, [76, 184, 106, 255]];

  it("pontilha só em volta das divisas, usando só as cores das duas faixas", () => {
    const h = 240;
    const out = pixelArt(sky(16, h, bands), 0, { id: "sky", sky: hex });
    const rows = Array.from({ length: h }, (_, y) =>
      Array.from({ length: 16 }, (_, x) =>
        bands.findIndex((b) => b[0] === out.data[(y * 16 + x) * 4]),
      ),
    );
    const mixed = rows.map((r, y) => (new Set(r).size > 1 ? y : -1)).filter((y) => y >= 0);
    expect(Math.min(...mixed)).toBeGreaterThanOrEqual(96); // 45% de 240 = 108, ± 12
    expect(Math.max(...mixed)).toBeLessThan(192); // 75% de 240 = 180, ± 12
    expect(mixed.some((y) => y >= 120 && y < 168)).toBe(false);
    // a proporção da faixa de baixo cresce de cima para baixo (de 4 em 4 linhas, o período da matriz)
    const share = [96, 100, 104, 108, 112, 116].map(
      (y) =>
        rows
          .slice(y, y + 4)
          .flat()
          .filter((b) => b === 1).length,
    );
    expect(share).toEqual([...share].sort((a, b) => a - b));
    expect(share[0]).toBeLessThan(16);
    expect(share[5]).toBeGreaterThan(48);
    // repete a cada 4 pixels: a camada emenda na horizontal
    for (const r of rows) r.forEach((b, x) => expect(b).toBe(r[x % 4]));
  });

  it("as outras camadas não são pontilhadas", () => {
    const src = sky(8, 60, bands);
    expect(pixelArt(src, 0, { id: "far", sky: hex })).toEqual(pixelArt(src));
  });
});

describe("tamanhos e pose", () => {
  it("altura da arte: alvo ÷ tamanho do pixel", () => {
    expect([pixelHeight(178, 2), pixelHeight(96, 1), pixelHeight(100, 3)]).toEqual([89, 96, 33]);
    expect(pixelHeight(32, 100)).toBe(1);
  });

  it("cenário: múltiplo de 6 que cobre o alvo", () => {
    expect([2, 3, 4, 5, 6].map((n) => stagePixelHeight(720, n))).toEqual([360, 240, 180, 144, 120]);
    for (const target of [90, 648, 720, 1080])
      for (let n = 1; n <= 16; n++) {
        const h = stagePixelHeight(target, n);
        expect(h % 6).toBe(0);
        expect(h * n).toBeGreaterThanOrEqual(target);
        expect((h - 6) * n).toBeLessThan(target);
      }
  });

  it("snapPose: corpo em pixels inteiros, cabeça em passos de 1 pixel no topo", () => {
    const limb = [0, 0] as [number, number];
    const pose: Pose = {
      bob: -5.7,
      tilt: 4,
      lean: 7.3,
      shadow: 0.9,
      arm_near: [12.3, 4],
      arm_far: limb,
      leg_near: limb,
      leg_far: limb,
    };
    const u = 356 / 89;
    const out = snapPose(pose, 89);
    expect(out.bob).toBeCloseTo(-u, 10);
    const top = (88 * out.tilt * Math.PI) / 180 / u;
    expect(top).toBeCloseTo(Math.round(top), 10);
    expect(Math.abs(out.tilt - pose.tilt)).toBeLessThan(1.31);
    expect({ ...out, bob: 0, tilt: 0 }).toEqual({ ...pose, bob: 0, tilt: 0 });
  });

  it("renderSheet só encaixa as poses quando snap está ligado", () => {
    const opts = { height: 89, animations: ["idle"] };
    const plain = renderSheet(cat, leo, opts);
    expect(renderSheet(cat, leo, { ...opts, snap: false })).toEqual(plain);
    const snapped = renderSheet(cat, leo, { ...opts, snap: true });
    expect(snapped.meta).toEqual(plain.meta);
    const bobs = (svg: string): string[] =>
      [...svg.matchAll(/rotate\([^)]*\) translate\(0 ([-\d.]+)\)/g)].map((m) => m[1]!);
    expect(bobs(snapped.pages[0]!.svg).every((b) => Number(b) % 4 === 0)).toBe(true);
    expect(bobs(plain.pages[0]!.svg).every((b) => Number(b) % 4 === 0)).toBe(false);
  });
});
