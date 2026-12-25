// Itens na mão: nenhum pode sair da prancheta, senão o quadro vizinho da folha aparece cortado.
import { describe, expect, it } from "vitest";
import { bodies, cat, leaks } from "./board.ts";

const items = Object.keys(cat.assets).filter((id) => cat.assets[id]!.category === "item");

describe("itens na mão", () => {
  it("o catálogo tem itens de perto e de longe", () => {
    const ranged = items.filter((id) => cat.assets[id]!.tags?.includes("ranged"));
    expect(ranged.length).toBeGreaterThan(0);
    expect(ranged.length).toBeLessThan(items.length);
  });

  it.each(items)("%s cabe na prancheta em todas as animações", (id) => {
    for (const body of bodies) expect(leaks(body, { item: { id } }), body).toEqual([]);
  });
});
