// Confere se um personagem cabe na prancheta. Usado por items.test.ts e bodies.test.ts.
import { Resvg } from "@resvg/resvg-js";
import {
  frameCount,
  renderCharacter,
  sampleFrame,
  type Catalog,
  type Character,
} from "@palito/core";
import { buildCatalog } from "../build-catalog.ts";

export const cat: Catalog = buildCatalog().catalog;
export const bodies = Object.keys(cat.bodies);
const PAD = 40;
const [W, H] = [220 + 2 * PAD, 356 + 2 * PAD];

/** Quadros em que o desenho passa da prancheta: na folha, ele apareceria no quadro vizinho. */
export function leaks(body: string, parts: Partial<Character["parts"]>): string[] {
  const ch: Character = {
    format: "palito.character/1",
    body,
    skin: "#ffffff",
    parts: { face: { id: "happy" }, shoes: { id: "sneakers" }, ...parts },
  };
  const out: string[] = [];
  const all = [...Object.values(cat.animations.side!), ...Object.values(cat.animations.front!)];
  for (const anim of all) {
    const n = frameCount(anim);
    let svg = "";
    for (let i = 0; i < n; i++)
      svg += `<g transform="translate(${i * W + PAD + 10} ${PAD + 40})">${renderCharacter(cat, ch, sampleFrame(anim, i), anim.view)}</g>`;
    const img = new Resvg(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n * W} ${H}" width="${n * W}" height="${H}">${svg}</svg>`,
    ).render();
    const px = img.pixels; // cada leitura copia a imagem inteira
    for (let i = 0; i < n; i++) {
      let outside = false;
      for (let y = 0; y < H && !outside; y++)
        // só a borda interessa: nas linhas da prancheta, pula do lado esquerdo para o direito
        for (let x = 0; x < W; x++) {
          if (x === PAD && y >= PAD && y < H - PAD) x = W - PAD;
          if (px[(y * n * W + i * W + x) * 4 + 3]! > 0) {
            outside = true;
            break;
          }
        }
      if (outside) out.push(`${anim.view === "front" ? "front/" : ""}${anim.id}[${i}]`);
    }
  }
  return out;
}
