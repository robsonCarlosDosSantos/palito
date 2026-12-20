import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { crc32, makeZip } from "../src/zip.ts";

describe("zip", () => {
  it("crc32 confere com o valor conhecido", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("gera um zip que o unzip do sistema abre", () => {
    const dir = mkdtempSync(join(tmpdir(), "palito-zip-"));
    try {
      const files = { "hat/def.json": '{"id":"x"}\n', "hat/side.svg": "<svg>ção</svg>\n" };
      writeFileSync(join(dir, "t.zip"), makeZip(files));
      execFileSync("unzip", ["-q", "t.zip"], { cwd: dir });
      for (const [p, text] of Object.entries(files))
        expect(readFileSync(join(dir, p), "utf8")).toBe(text);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
