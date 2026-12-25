// Critério da 2.4: o character.json exportado passa no schema e gera, no TS, o mesmo golden da fixture.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { renderSvg, sampleFrame, type Catalog, type Character } from "@palito/core";
import { createValidators } from "../../../tools/schemas.ts";
import { buildCatalog } from "../../../tools/build-catalog.ts";
import {
  applyColorSet,
  bodiesOf,
  decodeShare,
  encodeShare,
  hasColorSet,
  kindOf,
  randomCharacter,
  setBody,
  setColor,
  SINGLE_CATEGORIES,
  setPart,
  skinPalette,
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
    const seen = new Set<string>();
    const bodies = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const ch = toCharacterJson(randomCharacter(cat, rnd));
      const kinds = SINGLE_CATEGORIES.map((c) => ch.parts[c] && kindOf(cat, ch.parts[c].id));
      const used = new Set(kinds.filter((k) => !!k));
      bodies.add(ch.body);
      expect(used.size).toBeLessThan(2); // nunca mistura conjuntos
      for (const k of used) seen.add(k!);
      expect(v.character(ch).errors).toEqual([]);
      expect(() => renderSvg(cat, ch, sampleFrame(cat.animations.side!.run!, 3))).not.toThrow();
    }
    expect(seen.size).toBe(8);
    expect([...bodies].sort()).toEqual(bodiesOf(cat).sort());
  });

  it("tipo: entra, muda a cor, sai e não deixa rastro no JSON", () => {
    const leo = load("leo.json");
    let ch = setPart(cat, leo, "species", "cat");
    ch = setColor(ch, "species", "#e8443a");
    expect(toCharacterJson(ch).parts.species).toEqual({ id: "cat", color: "#e8443a" });
    expect(v.character(toCharacterJson(ch)).errors).toEqual([]);
    expect(skinPalette(cat, ch)).toEqual([
      ...new Set([...cat.palettes.skin!, ...cat.palettes.kind_cat!]),
    ]);
    expect(skinPalette(cat, leo)).toEqual(cat.palettes.skin);
    ch = setPart(cat, ch, "species", null);
    expect(toCharacterJson(ch)).toEqual(toCharacterJson(leo));
  });

  it("conjuntos de cores: pintam as roupas e deixam pele, cabelo e rosto", () => {
    const sets = Object.keys(cat.color_sets!);
    expect(sets.length).toBeGreaterThan(5);
    for (const f of fixtures) {
      const ch = load(f);
      for (const id of sets) {
        const next = applyColorSet(cat, ch, id);
        expect(v.character(toCharacterJson(next)).errors).toEqual([]);
        expect(hasColorSet(cat, next, id)).toBe(f !== "esqueleto.json"); // nada para pintar
        expect(next.skin).toBe(ch.skin);
        for (const c of ["species", "hair", "face"] as const)
          expect(next.parts[c]).toEqual(ch.parts[c]);
        for (const c of SINGLE_CATEGORIES) expect(next.parts[c]?.id).toBe(ch.parts[c]?.id);
      }
    }
    expect(() => applyColorSet(cat, load("leo.json"), "nope")).toThrow();
  });

  it("corpo: troca e volta sem mexer no resto", () => {
    const leo = load("leo.json");
    const child = setBody(leo, "child");
    expect(bodiesOf(cat)[0]).toBe("default");
    expect(v.character(toCharacterJson(child)).errors).toEqual([]);
    expect(toCharacterJson(setBody(child, "default"))).toEqual(toCharacterJson(leo));
  });

  it("item na mão: entra, muda a cor, sai e não deixa rastro no JSON", () => {
    const leo = load("leo.json");
    let ch = setPart(cat, leo, "item", "sword");
    ch = setColor(ch, "item", "#e8443a");
    expect(toCharacterJson(ch).parts.item).toEqual({ id: "sword", color: "#e8443a" });
    expect(v.character(toCharacterJson(ch)).errors).toEqual([]);
    ch = setPart(cat, ch, "item", null);
    expect(toCharacterJson(ch)).toEqual(toCharacterJson(leo));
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
