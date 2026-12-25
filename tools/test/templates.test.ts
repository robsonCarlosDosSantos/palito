import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { renderSvg, sampleFrame, type Catalog, type Character } from "@palito/core";
import { buildCatalog, SRC } from "../build-catalog.ts";
import { makeTemplates, TEMPLATES } from "../make-templates.ts";

const CATEGORIES = [
  "species",
  "hair",
  "hat",
  "face",
  "top",
  "bottom",
  "shoes",
  "item",
  "accessory",
];
const tmp = mkdtempSync(join(tmpdir(), "palito-tpl-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

/** Copia assets/src e põe cada template como uma peça nova, do jeito que o CONTRIBUTING manda. */
function srcWithTemplates(): string {
  cpSync(SRC, tmp, { recursive: true });
  for (const c of CATEGORIES) {
    const id = JSON.parse(readFileSync(join(TEMPLATES, c, "def.json"), "utf8")).id as string;
    cpSync(join(TEMPLATES, c), join(tmp, "parts", c, id), { recursive: true });
  }
  return tmp;
}

describe("templates de peça", () => {
  const built = buildCatalog();
  const cat = built.catalog as Catalog;

  it("estão atualizados com o gerador (npm run templates)", () => {
    for (const [rel, text] of makeTemplates(cat))
      expect(readFileSync(join(TEMPLATES, rel), "utf8"), rel).toBe(text);
    expect(CATEGORIES.every((c) => readdirSync(TEMPLATES).includes(c))).toBe(true);
  });

  it("passam no build como peças e o build descarta o guia", () => {
    const { catalog } = buildCatalog(srcWithTemplates());
    for (const c of CATEGORIES) {
      const a = catalog.assets[`new_${c}`];
      expect(a?.category, c).toBe(c);
      for (const l of a!.layers) if ("views" in l) expect(l.views.side).not.toContain("guide");
    }
    // Um personagem só com as peças novas renderiza sem erro.
    const ch: Character = {
      format: "palito.character/1",
      body: "default",
      skin: "#f2c9a0",
      parts: {
        species: { id: "new_species" },
        hair: { id: "new_hair" },
        hat: { id: "new_hat" },
        face: { id: "new_face" },
        top: { id: "new_top" },
        bottom: { id: "new_bottom" },
        shoes: { id: "new_shoes" },
        item: { id: "new_item" },
        accessories: [{ id: "new_accessory" }],
      },
    };
    const svg = renderSvg(catalog as Catalog, ch, sampleFrame(catalog.animations.side!.walk!, 2));
    expect(svg).not.toContain("{{");
    writeFileSync(join(tmp, "preview.svg"), svg);
  });
});
