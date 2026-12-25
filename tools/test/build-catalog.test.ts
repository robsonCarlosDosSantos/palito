import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildCatalog, canonicalJson, CatalogError, ROOT, SRC } from "../build-catalog.ts";
import { createValidators } from "../schemas.ts";

const tmp: string[] = [];
afterEach(() => tmp.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
function copySrc(): string {
  const d = mkdtempSync(join(tmpdir(), "palito-src-"));
  tmp.push(d);
  cpSync(SRC, d, { recursive: true });
  return d;
}
function expectProblems(src: string): string[] {
  try {
    buildCatalog(src);
  } catch (e) {
    expect(e).toBeInstanceOf(CatalogError);
    return (e as CatalogError).problems;
  }
  throw new Error("o build deveria falhar");
}

describe("build do catálogo", () => {
  it("gera um catálogo válido a partir de assets/src", () => {
    const { catalog, creditsCsv } = buildCatalog();
    expect(createValidators().catalog(catalog).errors).toEqual([]);
    expect(Object.keys(catalog.assets)).toHaveLength(61);
    expect(Object.keys(catalog.animations.side ?? {}).sort()).toEqual([
      "attack_sword",
      "crouch",
      "idle",
      "jump",
      "jump_fall",
      "jump_up",
      "land",
      "punch",
      "run",
      "shoot",
      "sweep",
      "walk",
      "wave",
    ]);
    expect(catalog.assets.spiky!.layers[0]!).toMatchObject({
      slot: "hair_front",
      hidden_by: ["covers_top"],
    });
    expect(creditsCsv.split("\n")[0]).toBe("asset,file,authors,licenses,urls,notes");
  });

  it("é determinístico (mesmo hash em dois builds)", () => {
    expect(buildCatalog().catalog.hash).toBe(buildCatalog().catalog.hash);
  });

  it("o hash é o sha256 do JSON canônico sem o hash", async () => {
    const { catalog } = buildCatalog();
    const { hash, ...rest } = catalog;
    const { createHash } = await import("node:crypto");
    expect(hash).toBe("sha256-" + createHash("sha256").update(canonicalJson(rest)).digest("hex"));
  });

  it("falha sem créditos", () => {
    const src = copySrc();
    const def = join(src, "parts/hat/cap/def.json");
    const j = JSON.parse(readFileSync(def, "utf8"));
    j.credits = [];
    writeFileSync(def, JSON.stringify(j));
    expect(expectProblems(src).join("\n")).toContain(
      "parts/hat/cap/def.json: credits: deveria ter ao menos 1 item(ns)",
    );
  });

  it("falha com arquivo de arte sem crédito, licença não aceita e SVG proibido", () => {
    const src = copySrc();
    const def = join(src, "parts/hat/cap/def.json");
    const j = JSON.parse(readFileSync(def, "utf8"));
    j.credits = [{ file: "outro.svg", authors: ["X"], licenses: ["GPL-3.0"] }];
    writeFileSync(def, JSON.stringify(j));
    const svg = join(src, "parts/hat/cap/side.svg");
    writeFileSync(svg, readFileSync(svg, "utf8").replace("<path ", '<path style="x" '));
    const problems = expectProblems(src).join("\n");
    expect(problems).toContain('"side.svg" não tem créditos');
    expect(problems).toContain('licença "GPL-3.0" não aceita');
    expect(problems).toMatch(/side\.svg:\d+: <path>: atributo proibido "style"/);
  });

  it("falha quando id e pasta divergem", () => {
    const src = copySrc();
    const def = join(src, "parts/face/happy/def.json");
    writeFileSync(def, readFileSync(def, "utf8").replace('"id": "happy"', '"id": "glad"'));
    expect(expectProblems(src).join("\n")).toContain('id "glad" difere do nome da pasta "happy"');
  });
});

describe("exemplos e fixtures", () => {
  const ex = join(ROOT, "assets/src/examples");
  const fx = join(ROOT, "tests/fixtures/characters");
  it("tests/fixtures/characters espelha assets/src/examples", () => {
    const files = readdirSync(ex).sort();
    expect(readdirSync(fx).sort()).toEqual(files);
    for (const f of files)
      expect(readFileSync(join(fx, f), "utf8")).toBe(readFileSync(join(ex, f), "utf8"));
  });
  it("todos passam no schema de personagem", () => {
    const v = createValidators();
    for (const f of readdirSync(ex))
      expect(v.character(JSON.parse(readFileSync(join(ex, f), "utf8"))).errors).toEqual([]);
  });
});
