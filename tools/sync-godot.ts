// Prepara o lado Godot: copia o catálogo para o addon, liga o addon ao projeto demo e
// copia exemplos, fixtures e goldens para os testes de paridade.
// Uso: npm run sync:godot   (rode depois de npm run build:catalog)
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  rmSync,
  symlinkSync,
  readlinkSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const ADDON = join(ROOT, "godot/addons/palito");
const DEMO = join(ROOT, "godot/demo");

function copy(from: string, to: string): void {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(join(to, ".."), { recursive: true });
  cpSync(from, to, { recursive: true });
}

const catalog = join(ROOT, "assets/dist/catalog.json");
if (!existsSync(catalog)) {
  console.error("assets/dist/catalog.json não existe: rode npm run build:catalog");
  process.exit(1);
}
mkdirSync(join(ADDON, "data"), { recursive: true });
cpSync(catalog, join(ADDON, "data/catalog.json"));
cpSync(join(ROOT, "assets/dist/CREDITS.csv"), join(ADDON, "data/CREDITS.csv"));
cpSync(join(ROOT, "assets/dist/stages.json"), join(ADDON, "data/stages.json"));

// O demo usa o addon por link simbólico (godot/demo/addons/palito → ../../addons/palito).
const link = join(DEMO, "addons/palito");
mkdirSync(join(DEMO, "addons"), { recursive: true });
function isOurLink(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink() && readlinkSync(path) === "../../addons/palito";
  } catch {
    return false;
  }
}
if (!isOurLink(link)) {
  rmSync(link, { recursive: true, force: true });
  try {
    symlinkSync("../../addons/palito", link, "dir");
  } catch {
    // Sem permissão para links (Windows sem modo desenvolvedor): copia.
    copy(ADDON, link);
  }
}

copy(join(ROOT, "assets/src/examples"), join(DEMO, "characters"));
copy(join(ROOT, "tests/fixtures/characters"), join(DEMO, "tests/data/fixtures"));
copy(join(ROOT, "tests/golden"), join(DEMO, "tests/data/golden"));
rmSync(join(DEMO, "tests/data/golden/_diff.html"), { force: true });
console.log("sync:godot OK (catálogo, addon, exemplos, fixtures e goldens)");
