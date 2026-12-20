import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderSvg, sampleFrame, type Catalog, type Character } from "@palito/core";
import { createValidators } from "@palito/validate";
import catalogJson from "../../../assets/dist/catalog.json" with { type: "json" };
import leo from "../../../assets/src/examples/leo.json" with { type: "json" };
import {
  checkPart,
  ghostWith,
  groupParts,
  wearing,
  type LoadedFile,
} from "../src/authoring-core.ts";

const cat = catalogJson as unknown as Catalog;
const v = createValidators();
const TPL = join(import.meta.dirname, "../../../tools/templates");

function templateFiles(category: string, as: string): LoadedFile[] {
  return readdirSync(join(TPL, category)).map((f) => ({
    path: `${as}/${f}`,
    text: readFileSync(join(TPL, category, f), "utf8"),
  }));
}

describe("modo de autoria", () => {
  it("agrupa por pasta com def.json e reconhece a categoria pela pasta de cima", () => {
    const parts = groupParts([
      ...templateFiles("hat", "hat/new_hat"),
      ...templateFiles("face", "face/new_face"),
      { path: "README.md", text: "x" },
      { path: "solto/side.svg", text: "<svg/>" },
    ]);
    expect(parts.map((p) => [p.dir, p.folderId, p.folderCategory])).toEqual([
      ["face/new_face", "new_face", "face"],
      ["hat/new_hat", "new_hat", "hat"],
    ]);
  });

  it("valida com as mesmas mensagens do build", () => {
    const [ok] = groupParts(templateFiles("hat", "new_hat"));
    const checked = checkPart(cat, ok!, v.asset);
    expect(checked.result.problems).toEqual([]);
    expect(checked.catalog?.assets.new_hat?.category).toBe("hat");
    expect(checked.replaces).toBe(false);

    // pasta com nome diferente do id
    const [renamed] = groupParts(templateFiles("hat", "hat"));
    expect(checkPart(cat, renamed!, v.asset).result.problems).toEqual([
      'hat/def.json: id "new_hat" difere do nome da pasta "hat"',
    ]);

    // SVG com atributo proibido: aponta arquivo e linha
    const files = templateFiles("hat", "new_hat").map((f) =>
      f.path.endsWith("side.svg")
        ? { ...f, text: f.text.replace('<rect x="52"', '<rect style="x" x="52"') }
        : f,
    );
    const problems = checkPart(cat, groupParts(files)[0]!, v.asset).result.problems;
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^new_hat\/side\.svg:\d+: /);

    // def.json quebrado
    const broken = groupParts([{ path: "x/def.json", text: "{" }])[0]!;
    expect(checkPart(cat, broken, v.asset).result.problems[0]).toMatch(/JSON inválido/);
  });

  it("veste a peça nos personagens de teste e no corpo-fantasma", () => {
    const [part] = groupParts(templateFiles("accessory", "new_accessory"));
    const { catalog, result } = checkPart(cat, part!, v.asset);
    const ch = wearing(leo as Character, result.id!, result.asset!, "#4cb86a");
    expect(ch.parts.accessories?.map((a) => a.id)).toContain("new_accessory");
    const pose = sampleFrame(cat.animations.side!.walk!, 3);
    expect(renderSvg(catalog!, ch, pose)).toContain("#4cb86a");
    const ghost = renderSvg(
      catalog!,
      ghostWith(result.id!, result.asset!, "#9fb4d0", "#4cb86a"),
      pose,
    );
    expect(ghost).toContain("#4cb86a");
    expect(ghost).not.toContain("{{");
  });

  it("uma peça com o id de uma existente a substitui", () => {
    const files = templateFiles("hat", "cap").map((f) =>
      f.path.endsWith("def.json") ? { ...f, text: f.text.replace('"new_hat"', '"cap"') } : f,
    );
    const checked = checkPart(cat, groupParts(files)[0]!, v.asset);
    expect(checked.result.problems).toEqual([]);
    expect(checked.replaces).toBe(true);
  });
});
