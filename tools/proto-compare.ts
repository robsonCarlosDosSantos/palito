// Compara, pixel a pixel, o protótipo (renderSide) com o core novo, para cada preset × animação
// nos quadros 0 e 4. Falha se mais de 0,5% dos pixels diferirem mais de 16/255.
// Uso: npm run proto:compare [-- --out <pasta>]   (com --out, grava os PNGs que falharem)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { renderSvg, sampleFrame, type Catalog, type Character } from "@palito/core";
import { loadPrototype, PROTO_ANIM } from "./prototype.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const FRAMES = [0, 4];
const PIXEL_TOLERANCE = 16;
const MAX_DIFF_RATIO = 0.005;
/** Ordem dos presets no protótipo → arquivo do exemplo. */
const EXAMPLES = ["leo", "bia", "ozo", "rei_tito", "duda", "ze", "nina", "kai"];

function raster(svg: string): Uint8Array {
  return new Resvg(svg, { background: "#ffffff", fitTo: { mode: "original" } }).render().pixels;
}

export function diffRatio(a: Uint8Array, b: Uint8Array): number {
  if (a.length !== b.length) return 1;
  let bad = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (
      Math.abs(a[i]! - b[i]!) > PIXEL_TOLERANCE ||
      Math.abs(a[i + 1]! - b[i + 1]!) > PIXEL_TOLERANCE ||
      Math.abs(a[i + 2]! - b[i + 2]!) > PIXEL_TOLERANCE
    )
      bad++;
  }
  return bad / (a.length / 4);
}

const outIdx = process.argv.indexOf("--out");
const outDir = outIdx > 0 ? process.argv[outIdx + 1] : undefined;

const P = loadPrototype();
const cat = JSON.parse(readFileSync(join(ROOT, "assets/dist/catalog.json"), "utf8")) as Catalog;
let failures = 0;
let total = 0;
let worst = 0;
P.PRESETS.forEach((preset, pi) => {
  const slug = EXAMPLES[pi]!;
  const ch = JSON.parse(
    readFileSync(join(ROOT, `assets/src/examples/${slug}.json`), "utf8"),
  ) as Character;
  for (const [animId, protoId] of Object.entries(PROTO_ANIM)) {
    const anim = cat.animations.side?.[animId];
    const def = P.POSES_S[protoId];
    if (!anim || !def) throw new Error(`animação ausente: ${animId}`);
    for (const i of FRAMES) {
      total++;
      const protoPose = def.f((i / 8) * def.per);
      const protoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -40 220 356" width="220" height="356">${P.renderSide(preset, protoPose)}</svg>`;
      const newSvg = renderSvg(cat, ch, sampleFrame(anim, i));
      const r = diffRatio(raster(protoSvg), raster(newSvg));
      worst = Math.max(worst, r);
      const ok = r <= MAX_DIFF_RATIO;
      if (!ok) {
        failures++;
        console.log(
          `FALHA ${slug} ${animId} quadro ${i}: ${(r * 100).toFixed(2)}% dos pixels diferem`,
        );
        if (outDir) {
          mkdirSync(outDir, { recursive: true });
          writeFileSync(join(outDir, `${slug}_${animId}_${i}_proto.svg`), protoSvg);
          writeFileSync(join(outDir, `${slug}_${animId}_${i}_new.svg`), newSvg);
        }
      }
    }
  }
});
console.log(
  `${total - failures}/${total} passaram (pior: ${(worst * 100).toFixed(3)}%, limite ${MAX_DIFF_RATIO * 100}%)`,
);
if (failures) process.exit(1);
