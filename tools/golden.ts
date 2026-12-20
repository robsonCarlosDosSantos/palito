// Goldens do renderizador TS: tests/golden/<personagem>/<animação>_<quadro>.svg (quadros 0, 2, 4, 6
// que existam na animação).
// Uso: npm run golden:check   (compara texto exato; sai com 1 se algo mudou)
//      npm run golden:update  (reescreve, lista os arquivos e gera tests/golden/_diff.html)
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  frameCount,
  renderStageLayerSvg,
  renderSvg,
  sampleFrame,
  STAGE_LAYERS,
  type Catalog,
  type Character,
  type StageCatalog,
} from "@palito/core";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const FIXTURES = join(ROOT, "tests/fixtures/characters");
const GOLDEN = join(ROOT, "tests/golden");
export const GOLDEN_FRAMES = [0, 2, 4, 6];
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

export function goldenEntries(cat: Catalog): { file: string; svg: string }[] {
  const out: { file: string; svg: string }[] = [];
  for (const f of readdirSync(FIXTURES)
    .filter((x) => x.endsWith(".json"))
    .sort()) {
    const name = f.replace(/\.json$/, "");
    const ch = JSON.parse(readFileSync(join(FIXTURES, f), "utf8")) as Character;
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
  const changed: { file: string; before: string | null; after: string }[] = [];
  const stages = JSON.parse(
    readFileSync(join(ROOT, "assets/dist/stages.json"), "utf8"),
  ) as StageCatalog;
  const entries = [...goldenEntries(cat), ...stageGoldenEntries(stages)];
  for (const { file, svg } of entries) {
    const path = join(GOLDEN, file);
    const before = existsSync(path) ? readFileSync(path, "utf8") : null;
    if (before !== svg) changed.push({ file, before, after: svg });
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
    const img = (svg: string | null): string =>
      svg
        ? `<img src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}" width="110">`
        : "<i>novo</i>";
    const rows = changed
      .map((c) => `<tr><td>${c.file}</td><td>${img(c.before)}</td><td>${img(c.after)}</td></tr>`)
      .join("\n");
    writeFileSync(
      join(GOLDEN, "_diff.html"),
      `<!doctype html><meta charset="utf-8"><title>Goldens alterados</title><style>body{font:14px system-ui}td{border:1px solid #ccc;padding:4px}img{background:#fff}</style><h1>${changed.length} golden(s) alterado(s)</h1><table><tr><th>arquivo</th><th>antes</th><th>depois</th></tr>\n${rows}</table>\n`,
    );
    console.log("Revise o diff visual em tests/golden/_diff.html antes de commitar.");
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
