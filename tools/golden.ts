// Goldens do renderizador TS: tests/golden/<personagem>/<animação>_<quadro>.svg (quadros 0, 2, 4, 6
// que existam na animação), stages/ (camadas dos cenários), props/ (objetos), creatures/ (criaturas) e pixel/ (conversão para
// pixel art).
// Uso: npm run golden:check   (compara texto ou pixels exatos; sai com 1 se algo mudou)
//      npm run golden:update  (reescreve, lista os arquivos e gera tests/golden/_diff.html)
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import {
  actTime,
  CREATURE_ACTS,
  CREATURE_KINDS,
  drawCreature,
  drawProp,
  fmt,
  frameCount,
  INK,
  layerRng,
  PIXEL_SAMPLES,
  pixelArt,
  PROP_KINDS,
  renderSheet,
  renderStageLayerSvg,
  renderSvg,
  sampleFrame,
  STAGE_H,
  STAGE_LAYERS,
  STAGE_W,
  type Catalog,
  type Character,
  type PixelColors,
  type PixelImage,
  type PixelLayer,
  type StageCatalog,
} from "@palito/core";
import { decodePng, encodePng } from "./png.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const FIXTURES = join(ROOT, "tests/fixtures/characters");
const GOLDEN = join(ROOT, "tests/golden");
export const GOLDEN_FRAMES = [0, 2, 4, 6];
export const GOLDEN_FRONT_FRAME = 1;
/** Cenários dos goldens: cada hora de cada tema, com estas sementes. */
export const GOLDEN_STAGE_SEEDS = [1, 42];

/** tests/golden/stages/<tema>_<hora>_<semente>/<camada>.svg */
export function stageGoldenEntries(stages: StageCatalog): { file: string; svg: string }[] {
  const out: { file: string; svg: string }[] = [];
  for (const [theme, t] of Object.entries(stages.themes).sort())
    for (const time of Object.keys(t.times).sort())
      for (const seed of GOLDEN_STAGE_SEEDS)
        for (const layer of STAGE_LAYERS)
          out.push({
            file: `stages/${theme}_${time}_${seed}/${layer.id}.svg`,
            svg:
              renderStageLayerSvg(
                stages,
                { format: "palito.stage/1", theme, time, seed },
                layer.id,
              ) + "\n",
          });
  return out;
}

/** Objetos por tipo: as sementes 1 a 24, com a luz acesa nas múltiplas de 4. */
export const GOLDEN_PROP_SEEDS = 24;

/**
 * tests/golden/props/<tipo>.svg: uma linha por semente, com a área e a caixa de colisão no id do grupo,
 * para o Godot conferir tudo de uma vez.
 */
export function propGoldenEntries(): { file: string; svg: string }[] {
  return PROP_KINDS.map(({ id }) => {
    const lines: string[] = [];
    const [cw, ch, cols] = [880, 660, 6];
    for (let seed = 1; seed <= GOLDEN_PROP_SEEDS; seed++) {
      const d = drawProp({ format: "palito.prop/1", kind: id, seed, lit: seed % 4 === 0 });
      const at = `${(((seed - 1) % cols) + 0.5) * cw} ${(Math.floor((seed - 1) / cols) + 1) * ch}`;
      const rects = [d.box, d.solid].map((r) => (r ? r.map(fmt).join(" ") : "none")).join(" | ");
      lines.push(`<g transform="translate(${at})" id="${rects}">${d.svg}</g>`);
    }
    const [w, h] = [cols * cw, Math.ceil(GOLDEN_PROP_SEEDS / cols) * ch + 20];
    return {
      file: `props/${id}.svg`,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">\n${lines.join("\n")}\n</svg>\n`,
    };
  });
}

/** Criaturas por tipo: as sementes 1 a 16, uma por linha, com um quadro de cada animação por coluna. */
export const GOLDEN_CREATURE_SEEDS = 16;

/** tests/golden/creatures/<tipo>.svg: cada quadro é uma linha, com o corpo no id do grupo. */
export function creatureGoldenEntries(): { file: string; svg: string }[] {
  return CREATURE_KINDS.map(({ id, board }) => {
    const lines: string[] = [];
    for (let seed = 1; seed <= GOLDEN_CREATURE_SEEDS; seed++)
      CREATURE_ACTS.forEach((act, col) => {
        // um quadro diferente por semente: juntas, elas passam por todos
        const d = drawCreature(
          { format: "palito.creature/1", kind: id, seed },
          act.id,
          actTime(act, (seed - 1) % act.frames),
        );
        const at = `${col * board[2] - board[0]} ${(seed - 1) * board[3] - board[1]}`;
        lines.push(
          `<g transform="translate(${at})" id="${d.body.map(fmt).join(" ")}">${d.svg}</g>`,
        );
      });
    const [w, h] = [CREATURE_ACTS.length * board[2], GOLDEN_CREATURE_SEEDS * board[3]];
    return {
      file: `creatures/${id}.svg`,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">\n${lines.join("\n")}\n</svg>\n`,
    };
  });
}

export function goldenEntries(cat: Catalog): { file: string; svg: string }[] {
  const out: { file: string; svg: string }[] = [];
  for (const f of readdirSync(FIXTURES)
    .filter((x) => x.endsWith(".json"))
    .sort()) {
    const name = f.replace(/\.json$/, "");
    const ch = JSON.parse(readFileSync(join(FIXTURES, f), "utf8")) as Character;
    // de frente, um quadro por animação: front-<animação>_<quadro>.svg
    for (const [animId, anim] of Object.entries(cat.animations.front ?? {}).sort()) {
      const i = GOLDEN_FRONT_FRAME;
      out.push({
        file: `${name}/front-${animId}_${i}.svg`,
        svg: renderSvg(cat, ch, sampleFrame(anim, i), "front", { ids: true }) + "\n",
      });
    }
    for (const [animId, anim] of Object.entries(cat.animations.side ?? {}).sort()) {
      for (const i of GOLDEN_FRAMES.filter((f) => f < frameCount(anim))) {
        out.push({
          file: `${name}/${animId}_${i}.svg`,
          svg: renderSvg(cat, ch, sampleFrame(anim, i), "side", { ids: true }) + "\n",
        });
      }
    }
  }
  return out;
}

// ---------- pixel art: tests/golden/pixel/<caso>/ ----------
// in.png é o desenho rasterizado com 4×4 amostras por pixel; 0.png, 16.png e 4.png, o resultado com
// todas as cores, 16 e 4. O nome do caso diz a camada: stage_<tema>_<hora>_<camada>.

export const PIXEL_GOLDEN_COLORS: readonly PixelColors[] = [0, 16, 4];

interface PixelCase {
  name: string;
  draw: () => PixelImage;
  layer?: PixelLayer;
}

/** Rasteriza no tamanho pedido, com alfa reta (o resvg devolve pré-multiplicada). */
function raster(svg: string, scale: number, width: number, height: number): PixelImage {
  const r = new Resvg(svg, { fitTo: { mode: "zoom", value: scale } }).render();
  const pixels = r.pixels; // cada leitura de r.pixels copia a imagem inteira
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < Math.min(height, r.height); y++)
    for (let x = 0; x < Math.min(width, r.width); x++) {
      const from = (y * r.width + x) * 4;
      const to = (y * width + x) * 4;
      const a = pixels[from + 3]!;
      if (!a) continue;
      for (let c = 0; c < 3; c++)
        data[to + c] = Math.min(255, Math.round((pixels[from + c]! * 255) / a));
      data[to + 3] = a;
    }
  return { width, height, data };
}

function characterCase(cat: Catalog, name: string, anim: string): PixelCase {
  return {
    name: `character_${name}_${anim}`,
    draw: () => {
      const ch = JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), "utf8")) as Character;
      const sheet = renderSheet(cat, ch, { height: 89, animations: [anim], snap: true });
      const [w, h] = sheet.pages[0]!.size;
      const N = PIXEL_SAMPLES;
      return raster(sheet.pages[0]!.svg, sheet.scale * N, w * N, h * N);
    },
  };
}

function stageCase(stages: StageCatalog, theme: string, time: string, layer: string): PixelCase {
  const scale = (60 / STAGE_H) * PIXEL_SAMPLES; // arte com 160×60 pixels
  return {
    name: `stage_${theme}_${time}_${layer}`,
    draw: () =>
      raster(
        renderStageLayerSvg(stages, { format: "palito.stage/1", theme, time, seed: 42 }, layer),
        scale,
        STAGE_W * scale,
        STAGE_H * scale,
      ),
    layer: { id: layer, sky: stages.themes[theme]!.times[time]!.sky },
  };
}

/** Sorteio de poucas cores parecidas, cheias e translúcidas: força empates e blocos quase lisos. */
function noiseCase(): PixelCase {
  return {
    name: "noise",
    draw: () => {
      const [width, height] = [256, 128];
      const ink = parseInt(INK.slice(1), 16);
      const palette = [ink, ink, ink - 0x010101, 0xe8443a, 0xe8443b, 0x3f6fa8, 0xffffff];
      const alphas = [255, 255, 255, 254, 128, 127, 64, 0];
      const rng = layerRng(7, 0);
      const data = new Uint8Array(width * height * 4);
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          // da esquerda para a direita, cada vez mais bagunçado
          const wild = rng.next() * width < x;
          const c = palette[wild ? rng.int(0, palette.length - 1) : 0]!;
          const a = wild ? alphas[rng.int(0, alphas.length - 1)]! : 255;
          if (a) data.set([c >> 16, (c >> 8) & 255, c & 255, a], (y * width + x) * 4);
        }
      return { width, height, data };
    },
  };
}

/** 4096 cores (16 níveis de cada canal), um bloco liso para cada: prova a conta da cor mais próxima. */
function colorsCase(): PixelCase {
  return {
    name: "colors",
    draw: () => {
      const side = 64 * PIXEL_SAMPLES;
      const data = new Uint8Array(side * side * 4);
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          const i = Math.floor(y / PIXEL_SAMPLES) * 64 + Math.floor(x / PIXEL_SAMPLES);
          data.set([(i >> 8) * 17, ((i >> 4) & 15) * 17, (i & 15) * 17, 255], (y * side + x) * 4);
        }
      return { width: side, height: side, data };
    },
  };
}

export function pixelCases(cat: Catalog, stages: StageCatalog): PixelCase[] {
  return [
    characterCase(cat, "kai", "walk"),
    characterCase(cat, "nina", "land"),
    characterCase(cat, "ozo", "punch"),
    characterCase(cat, "lia", "run"),
    stageCase(stages, "city", "day", "sky"),
    stageCase(stages, "city", "dusk", "sky"),
    stageCase(stages, "city", "dusk", "near"),
    stageCase(stages, "city", "night", "mid"),
    stageCase(stages, "forest", "day", "clouds"),
    stageCase(stages, "forest", "dusk", "far"),
    stageCase(stages, "forest", "night", "sky"),
    noiseCase(),
    colorsCase(),
  ];
}

interface Golden {
  file: string;
  data: Buffer;
}

/** Com `redraw`, rasteriza as entradas de novo; sem ele, converte as que estão guardadas. */
function pixelGoldenEntries(cat: Catalog, stages: StageCatalog, redraw: boolean): Golden[] {
  const out: Golden[] = [];
  for (const c of pixelCases(cat, stages)) {
    const input = join(GOLDEN, "pixel", c.name, "in.png");
    if (!redraw && !existsSync(input)) {
      out.push({ file: `pixel/${c.name}/in.png`, data: Buffer.alloc(0) });
      continue;
    }
    const src = redraw ? c.draw() : decodePng(readFileSync(input));
    if (redraw) out.push({ file: `pixel/${c.name}/in.png`, data: encodePng(src) });
    for (const colors of PIXEL_GOLDEN_COLORS)
      out.push({
        file: `pixel/${c.name}/${colors}.png`,
        data: encodePng(pixelArt(src, colors, c.layer)),
      });
  }
  return out;
}

/** Texto igual, ou os mesmos pixels (os bytes do PNG variam com a versão do zlib). */
function same(file: string, before: Buffer | null, after: Buffer): boolean {
  if (!before || !after.length) return false;
  if (!file.endsWith(".png")) return before.equals(after);
  const [a, b] = [decodePng(before), decodePng(after)];
  return a.width === b.width && Buffer.from(a.data).equals(Buffer.from(b.data));
}

function main(): void {
  const mode = process.argv[2];
  if (mode !== "--check" && mode !== "--update") {
    console.error("uso: tsx tools/golden.ts --check | --update");
    process.exit(2);
  }
  const catPath = join(ROOT, "assets/dist/catalog.json");
  if (!existsSync(catPath)) {
    console.error("assets/dist/catalog.json não existe: rode npm run build:catalog");
    process.exit(2);
  }
  const cat = JSON.parse(readFileSync(catPath, "utf8")) as Catalog;
  const changed: { file: string; before: Buffer | null; after: Buffer }[] = [];
  const stages = JSON.parse(
    readFileSync(join(ROOT, "assets/dist/stages.json"), "utf8"),
  ) as StageCatalog;
  const entries: Golden[] = [
    ...[
      ...goldenEntries(cat),
      ...stageGoldenEntries(stages),
      ...propGoldenEntries(),
      ...creatureGoldenEntries(),
    ].map(({ file, svg }) => ({
      file,
      data: Buffer.from(svg),
    })),
    ...pixelGoldenEntries(cat, stages, mode === "--update"),
  ];
  for (const { file, data } of entries) {
    const path = join(GOLDEN, file);
    const before = existsSync(path) ? readFileSync(path) : null;
    if (!same(file, before, data)) changed.push({ file, before, after: data });
  }

  if (mode === "--check") {
    if (!changed.length) {
      console.log(`golden:check OK (${entries.length} arquivos)`);
      return;
    }
    for (const c of changed.slice(0, 20))
      console.log(`${c.before === null ? "FALTA" : "DIFERE"} tests/golden/${c.file}`);
    if (changed.length > 20) console.log(`… e mais ${changed.length - 20}`);
    console.log(
      `\n${changed.length} golden(s) diferente(s). Se a mudança visual for intencional: npm run golden:update`,
    );
    process.exit(1);
  }

  for (const c of changed) {
    mkdirSync(join(GOLDEN, c.file, ".."), { recursive: true });
    writeFileSync(join(GOLDEN, c.file), c.after);
    console.log(`${c.before === null ? "novo   " : "alterado"} tests/golden/${c.file}`);
  }
  console.log(`${changed.length} arquivo(s) escrito(s) de ${entries.length}.`);
  if (changed.length) {
    const img = (file: string, data: Buffer | null): string => {
      if (!data) return "<i>novo</i>";
      const png = file.endsWith(".png");
      const type = png ? "image/png" : "image/svg+xml";
      const size = png ? 'style="image-rendering:pixelated"' : 'width="110"';
      return `<img src="data:${type};base64,${data.toString("base64")}" ${size}>`;
    };
    const rows = changed
      .map(
        (c) =>
          `<tr><td>${c.file}</td><td>${img(c.file, c.before)}</td><td>${img(c.file, c.after)}</td></tr>`,
      )
      .join("\n");
    writeFileSync(
      join(GOLDEN, "_diff.html"),
      `<!doctype html><meta charset="utf-8"><title>Goldens alterados</title><style>body{font:14px system-ui}td{border:1px solid #ccc;padding:4px}img{background:#fff}</style><h1>${changed.length} golden(s) alterado(s)</h1><table><tr><th>arquivo</th><th>antes</th><th>depois</th></tr>\n${rows}</table>\n`,
    );
    console.log("Revise o diff visual em tests/golden/_diff.html antes de commitar.");
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
