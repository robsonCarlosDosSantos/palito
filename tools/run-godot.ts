// Roda o Godot headless no projeto demo e falha de verdade: o Godot sai com 0 mesmo com erro de
// parse, então exigimos a linha "PALITO_RESULT ok" e nenhum SCRIPT ERROR/Parse Error na saída.
// Uso: tsx tools/run-godot.ts <script res://...> [args...]   (binário: $GODOT, `godot` no PATH ou /Applications)
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { findGodot } from "./godot-bin.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DEMO = join(ROOT, "godot/demo");

function run(
  godot: string,
  args: string[],
  timeoutMs: number,
): { out: string; status: number | null } {
  const r = spawnSync(godot, ["--headless", "--path", DEMO, ...args], {
    encoding: "utf8",
    timeout: timeoutMs,
  });
  const out = (r.stdout ?? "") + (r.stderr ?? "");
  return { out, status: r.status };
}

const [script, ...rest] = process.argv.slice(2);
if (!script) {
  console.error("uso: tsx tools/run-godot.ts res://tests/run_all.gd [args]");
  process.exit(2);
}
if (!existsSync(join(DEMO, "addons/palito/data/catalog.json"))) {
  console.error("rode npm run sync:godot antes");
  process.exit(2);
}
const godot = findGodot();
// Importa primeiro para registrar class_name e recursos.
const imp = run(godot, ["--import"], 300_000);
if (/Parse Error|SCRIPT ERROR/.test(imp.out)) {
  console.error(imp.out);
  process.exit(1);
}
const res = run(godot, ["-s", script, "--", ...rest], 600_000);
process.stdout.write(res.out);
// Um teste pode declarar um erro esperado com a linha "PALITO_EXPECT_ERROR: <trecho>".
const expected = [...res.out.matchAll(/^PALITO_EXPECT_ERROR: (.+)$/gm)].map((m) => m[1]!.trim());
const errorLines = res.out
  .split("\n")
  .filter((l) => /SCRIPT ERROR|Parse Error|Failed to load script|^ERROR:/.test(l))
  .filter((l) => !expected.some((e) => l.includes(e)));
const bad = errorLines.length > 0;
if (bad) console.error("\nErros inesperados no log:\n" + errorLines.join("\n"));
if (res.status !== 0 || bad || !res.out.includes("PALITO_RESULT ok")) {
  console.error(`\nFALHOU (código ${res.status}${bad ? ", erro de script no log" : ""})`);
  process.exit(1);
}
