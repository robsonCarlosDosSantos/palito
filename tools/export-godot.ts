// Tarefa 3.8: exporta a demo (Windows e macOS) para godot/build/ e verifica fora do editor.
// - Windows: confere que o .pck contém o catálogo, os personagens e a cena.
// - macOS (só rodando num Mac): abre o app exportado em modo --palito-selfcheck, que carrega o catálogo,
//   faz o baking de um personagem e sai com "PALITO_SELFCHECK ok".
// Uso: npm run export:godot   (precisa dos export templates 4.7.2)
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { findGodot } from "./godot-bin.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DEMO = join(ROOT, "godot/demo");
const BUILD = join(ROOT, "godot/build");
const godot = findGodot();

function sh(cmd: string, args: string[], cwd?: string): string {
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd, timeout: 600_000 });
  const out = (r.stdout ?? "") + (r.stderr ?? "");
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} falhou (${r.status}):\n${out}`);
  return out;
}

let failed = false;
const fail = (msg: string): void => {
  failed = true;
  console.error("FALHA: " + msg);
};

rmSync(BUILD, { recursive: true, force: true });
sh(godot, ["--headless", "--path", DEMO, "--import"]);

// Windows
mkdirSync(join(BUILD, "windows"), { recursive: true });
const winOut = sh(godot, [
  "--headless",
  "--path",
  DEMO,
  "--export-release",
  "Windows Desktop",
  join(BUILD, "windows/palito_demo.exe"),
]);
const pck = join(BUILD, "windows/palito_demo.pck");
if (!existsSync(pck)) fail("Windows: .pck não foi gerado\n" + winOut);
else {
  // Monta o .pck num projeto vazio e procura os arquivos que o jogo precisa.
  const probe = mkdtempSync(join(tmpdir(), "palito-pck-"));
  writeFileSync(
    join(probe, "project.godot"),
    'config_version=5\n[application]\nconfig/name="pck-probe"\n',
  );
  writeFileSync(
    join(probe, "probe.gd"),
    `extends SceneTree
func _initialize() -> void:
	var ok := ProjectSettings.load_resource_pack(${JSON.stringify(pck)})
	var need := ["res://addons/palito/data/catalog.json", "res://characters/leo.json", "res://scenes/main.tscn", "res://addons/palito/core/palito_renderer.gd"]
	var missing := need.filter(func(p: String) -> bool: return not (FileAccess.file_exists(p) or ResourceLoader.exists(p)))
	var cat = load("res://addons/palito/data/catalog.json")
	var has_hash: bool = cat is JSON and (cat as JSON).data is Dictionary and (cat as JSON).data.has("hash")
	var has_tests := DirAccess.dir_exists_absolute("res://tests")
	print("PCK %s missing=%s catalog_json=%s tests=%s" % [ok, missing, has_hash, has_tests])
	quit()
`,
  );
  const out = sh(godot, ["--headless", "--path", probe, "-s", "res://probe.gd"]);
  rmSync(probe, { recursive: true, force: true });
  const line = out.split("\n").find((l) => l.startsWith("PCK ")) ?? out;
  console.log(`Windows: ${(statSync(pck).size / 1048576).toFixed(1)} MB de .pck; ${line}`);
  if (!line.includes("PCK true missing=[] catalog_json=true tests=false"))
    fail("Windows: conteúdo do .pck inesperado");
}

// macOS
mkdirSync(join(BUILD, "macos"), { recursive: true });
const zip = join(BUILD, "macos/palito_demo.zip");
sh(godot, ["--headless", "--path", DEMO, "--export-release", "macOS", zip]);
if (!existsSync(zip)) fail("macOS: zip não foi gerado");
else if (process.platform === "darwin") {
  sh("ditto", ["-x", "-k", zip, join(BUILD, "macos")]);
  const app = readdirSync(join(BUILD, "macos")).find((f) => f.endsWith(".app"));
  if (!app) fail("macOS: .app não encontrado no zip");
  else {
    const bin = join(BUILD, "macos", app, "Contents/MacOS");
    const exe = join(bin, readdirSync(bin)[0]!);
    const r = spawnSync(exe, ["--headless", "--", "--palito-selfcheck"], {
      encoding: "utf8",
      timeout: 120_000,
    });
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    const line = out.split("\n").find((l) => l.startsWith("PALITO_SELFCHECK")) ?? "(sem resposta)";
    console.log(`macOS: ${(statSync(zip).size / 1048576).toFixed(1)} MB de zip; ${line}`);
    if (r.status !== 0 || !line.startsWith("PALITO_SELFCHECK ok"))
      fail("macOS: o app exportado não carregou o catálogo ou não fez o baking\n" + out);
  }
}

if (failed) process.exit(1);
console.log("export:godot OK");
