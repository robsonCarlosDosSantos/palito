// Tipos de corpo: as roupas que alargam com o tronco não podem sair da prancheta.
import type { Character } from "@palito/core";
import { describe, expect, it } from "vitest";
import { bodies, cat, leaks } from "./board.ts";

describe("roupas nos tipos de corpo", { timeout: 20_000 }, () => {
  // o que alarga com o tronco: mochila, rabo de gato, vestido, saia e a mochila do traje
  const wide: [string, Partial<Character["parts"]>][] = [
    ["mochila e saia", { bottom: { id: "skirt" }, accessories: [{ id: "backpack" }] }],
    ["gato de cachecol", { species: { id: "cat" }, accessories: [{ id: "scarf" }] }],
    ["vestido", { top: { id: "dress" } }],
    ["traje espacial", { top: { id: "space_suit" } }],
    ["moletom", { top: { id: "hoodie" } }],
  ];
  it.each(wide)("%s: nenhum corpo sai mais da prancheta que o padrão", (_name, parts) => {
    const base = leaks("default", parts);
    for (const body of bodies)
      expect(
        leaks(body, parts).filter((f) => !base.includes(f)),
        body,
      ).toEqual([]);
  });

  it("capa e cabelo solto não saem da prancheta em nenhuma animação", () => {
    const parts = { hair: { id: "loose" }, accessories: [{ id: "cape" }] };
    for (const body of bodies) expect(leaks(body, parts), body).toEqual([]);
  });

  // Perto do chão as peças compridas (vestido, saia, capa) são as primeiras a vazar.
  it.each(bodies)("%s: nenhuma peça sai da prancheta ao agachar ou dar rasteira", (body) => {
    const all = Object.entries(cat.assets).map(([id, asset]): Partial<Character["parts"]> =>
      asset.category === "accessory" ? { accessories: [{ id }] } : { [asset.category]: { id } },
    );
    const anims = ["crouch", "sweep"];
    // vazou no desenho sobreposto: procura de quem é a culpa
    const guilty = leaks(body, all, anims).length
      ? all.flatMap((p) => leaks(body, p, anims).map((f) => `${JSON.stringify(p)} ${f}`))
      : [];
    expect(guilty).toEqual([]);
  });
});
