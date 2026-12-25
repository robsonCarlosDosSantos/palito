// Tipos de corpo: as roupas que alargam com o tronco não podem sair da prancheta.
import type { Character } from "@palito/core";
import { describe, expect, it } from "vitest";
import { bodies, leaks } from "./board.ts";

describe("roupas nos tipos de corpo", () => {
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
});
