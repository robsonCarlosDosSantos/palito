// Critério da 2.4: o character.json exportado passa no schema e gera, no TS, o mesmo golden da fixture.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { renderSvg, sampleFrame, type Catalog, type Character } from "@palito/core";
import { createValidators } from "../../../tools/schemas.ts";
import { buildCatalog } from "../../../tools/build-catalog.ts";
import {
  decodeShare,
  encodeShare,
  randomCharacter,
  setColor,
  setPart,
  toCharacterJson,
  toggleAccessory,
} from "../src/character.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const cat: Catalog = buildCatalog().catalog;
const v = createValidators();
const fixtures = readdirSync(join(ROOT, "tests/fixtures/characters")).filter((f) =>
  f.endsWith(".json"),
);
const load = (f: string): Character =>
  JSON.parse(readFileSync(join(ROOT, "tests/fixtures/characters", f), "utf8")) as Character;

describe("exportação do character.json", () => {
  it.each(fixtures)("%s: exportado = fixture, passa no schema e bate com o golden", (f) => {
    const fixture = load(f);
    const exported = JSON.parse(JSON.stringify(toCharacterJson(fixture), null, 2)) as Character;
    expect(v.character(exported).errors).toEqual([]);
    expect(JSON.stringify(exported, null, 2) + "\n").toBe(
      readFileSync(join(ROOT, "tests/fixtures/characters", f), "utf8"),
    );
    const name = f.replace(/\.json$/, "");
    const walk = cat.animations.side!.walk!;
    const golden = readFileSync(join(ROOT, `tests/golden/${name}/walk_2.svg`), "utf8");
    expect(renderSvg(cat, exported, sampleFrame(walk, 2), "side", { ids: true }) + "\n").toBe(
      golden,
    );
  });

  it("um personagem editado continua válido", () => {
    let ch = load("leo.json");
    ch = setPart(cat, ch, "hat", "wizard");
    ch = setPart(cat, ch, "hair", null);
    ch = setColor(ch, "skin", "#a8694a");
    ch = toggleAccessory(cat, ch, "scarf");
    ch = toggleAccessory(cat, ch, "backpack");
    expect(ch.parts.accessories!.map((a) => a.id)).toEqual(["backpack", "scarf"]);
    expect(v.character(toCharacterJson(ch)).errors).toEqual([]);
    expect(setPart(cat, ch, "face", null).parts.face).toEqual(ch.parts.face); // obrigatório
  });

  it("sorteio sempre gera personagens válidos e desenháveis", () => {
    let seed = 1;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 200; i++) {
      const ch = toCharacterJson(randomCharacter(cat, rnd));
      expect(v.character(ch).errors).toEqual([]);
      expect(() => renderSvg(cat, ch, sampleFrame(cat.animations.side!.run!, 3))).not.toThrow();
    }
  });
});

describe("link de compartilhamento", () => {
  it("ida e volta", () => {
    const ch = load("nina.json");
    const hash = encodeShare(ch);
    expect(hash).toMatch(/^#c=[A-Za-z0-9_-]+$/);
    expect(decodeShare(hash, cat)).toEqual(toCharacterJson(ch));
  });
  it("rejeita peça desconhecida", () => {
    const bad = { ...load("leo.json"), parts: { ...load("leo.json").parts, face: { id: "nope" } } };
    expect(() => decodeShare(encodeShare(bad), cat)).toThrow("peça desconhecida");
  });
  it("ignora hash que não é de personagem", () => {
    expect(decodeShare("#outra-coisa", cat)).toBeNull();
  });
});
