import { Resvg } from "@resvg/resvg-js";
import { describe, expect, it } from "vitest";
import { frameCount, renderCharacter, sampleFrame, type Character } from "@palito/core";
import { buildCatalog } from "../build-catalog.ts";

const { catalog: cat } = buildCatalog();
const items = Object.keys(cat.assets).filter((id) => cat.assets[id]!.category === "item");
const PAD = 40;
const [W, H] = [220 + 2 * PAD, 356 + 2 * PAD];

/** Quadros em que o desenho passa da prancheta: na folha, ele apareceria no quadro vizinho. */
function leaks(id: string): string[] {
  const ch: Character = {
    format: "palito.character/1",
    body: "default",
    skin: "#ffffff",
    parts: { face: { id: "happy" }, shoes: { id: "sneakers" }, item: { id } },
  };
  const out: string[] = [];
  for (const anim of Object.values(cat.animations.side!)) {
    const n = frameCount(anim);
    let svg = "";
    for (let i = 0; i < n; i++)
      svg += `<g transform="translate(${i * W + PAD + 10} ${PAD + 40})">${renderCharacter(cat, ch, sampleFrame(anim, i))}</g>`;
    const img = new Resvg(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n * W} ${H}" width="${n * W}" height="${H}">${svg}</svg>`,
    ).render();
    const px = img.pixels; // cada leitura copia a imagem inteira
    for (let i = 0; i < n; i++) {
      let outside = false;
      for (let y = 0; y < H && !outside; y++)
        for (let x = 0; x < W; x++) {
          const inside = x >= PAD && x < W - PAD && y >= PAD && y < H - PAD;
          if (!inside && px[(y * n * W + i * W + x) * 4 + 3]! > 0) {
            outside = true;
            break;
          }
        }
      if (outside) out.push(`${anim.id}[${i}]`);
    }
  }
  return out;
}

describe("itens na mão", () => {
  it("o catálogo tem itens de perto e de longe", () => {
    const ranged = items.filter((id) => cat.assets[id]!.tags?.includes("ranged"));
    expect(ranged.length).toBeGreaterThan(0);
    expect(ranged.length).toBeLessThan(items.length);
  });

  it.each(items)("%s cabe na prancheta em todas as animações", (id) => {
    expect(leaks(id)).toEqual([]);
  });
});
