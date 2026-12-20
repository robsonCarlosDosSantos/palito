// Lê assets/src, valida, sanitiza, embute os fragmentos e gera assets/dist/catalog.json + CREDITS.csv.
// Uso: npm run build:catalog   (sai com código 1 e lista os problemas se algo estiver errado)
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  creditsCsv,
  RENDERER_VERSION,
  type Catalog,
  type CatalogAsset,
  type Credit,
  type Layer,
} from "@palito/core";
import { ARTBOARD_VIEWBOX, FOOT_VIEWBOX, sanitizeSvg } from "@palito/validate";
import { createValidators } from "./schemas.ts";

export const ROOT = fileURLToPath(new URL("../", import.meta.url));
export const SRC = join(ROOT, "assets/src");
export const DIST = join(ROOT, "assets/dist");
export const ACCEPTED_LICENSES = ["CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "OGA-BY-3.0"];

export class CatalogError extends Error {
  constructor(public readonly problems: string[]) {
    super(`catálogo inválido:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  }
}

/** JSON canônico: chaves ordenadas, sem espaços. Usado no hash. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}

const dirs = (p: string): string[] =>
  existsSync(p)
    ? readdirSync(p)
        .filter((d) => statSync(join(p, d)).isDirectory())
        .sort()
    : [];
const jsonFiles = (p: string): string[] =>
  existsSync(p)
    ? readdirSync(p)
        .filter((f) => f.endsWith(".json"))
        .sort()
    : [];

export interface BuildResult {
  catalog: Catalog;
  creditsCsv: string;
}

/** Monta o catálogo em memória. Lança CatalogError com todos os problemas encontrados. */
export function buildCatalog(src: string = SRC): BuildResult {
  const v = createValidators();
  const problems: string[] = [];
  const rel = (p: string): string => relative(ROOT, p);
  const readJson = (p: string): unknown => {
    try {
      return JSON.parse(readFileSync(p, "utf8"));
    } catch (e) {
      problems.push(`${rel(p)}: JSON inválido (${(e as Error).message})`);
      return undefined;
    }
  };

  // Corpos e paletas
  const bodies: Catalog["bodies"] = {};
  for (const f of jsonFiles(join(src, "bodies"))) {
    const b = readJson(join(src, "bodies", f)) as Catalog["bodies"][string] | undefined;
    if (b) bodies[f.replace(/\.json$/, "")] = b;
  }
  const palettes = (readJson(join(src, "palettes.json")) ?? {}) as Catalog["palettes"];

  // Peças
  const assets: Record<string, CatalogAsset> = {};
  const credits: Credit[] = [];
  const seen = new Map<string, string>();
  for (const category of dirs(join(src, "parts"))) {
    for (const id of dirs(join(src, "parts", category))) {
      const dir = join(src, "parts", category, id);
      const where = rel(join(dir, "def.json"));
      if (!existsSync(join(dir, "def.json"))) {
        problems.push(`${rel(dir)}: falta def.json`);
        continue;
      }
      const def = readJson(join(dir, "def.json")) as
        | (CatalogAsset & { id: string; credits: Omit<Credit, "asset">[]; layers: Layer[] })
        | undefined;
      if (!def) continue;
      const res = v.asset(def);
      if (!res.valid) {
        problems.push(...res.errors.map((e) => `${where}: ${e}`));
        continue;
      }
      if (def.id !== id) problems.push(`${where}: id "${def.id}" difere do nome da pasta "${id}"`);
      if (def.category !== category)
        problems.push(`${where}: category "${def.category}" difere da pasta "${category}"`);
      for (const name of [def.id, ...(def.aliases ?? [])]) {
        const other = seen.get(name);
        if (other) problems.push(`${where}: id/alias "${name}" já usado em ${other}`);
        seen.set(name, where);
      }

      const creditFiles = new Set(def.credits.map((c) => c.file));
      for (const c of def.credits) {
        for (const l of c.licenses) {
          if (!ACCEPTED_LICENSES.includes(l)) {
            problems.push(`${where}: licença "${l}" não aceita (${ACCEPTED_LICENSES.join(", ")})`);
          }
        }
      }

      const layers = def.layers.map((layer) => {
        if (layer.type !== "svg" && layer.type !== "foot") return layer;
        const views: Partial<Record<string, string>> = {};
        for (const [view, file] of Object.entries(layer.views)) {
          const path = join(dir, file!);
          if (!existsSync(path)) {
            problems.push(`${where}: arquivo "${file}" não encontrado`);
            continue;
          }
          if (!creditFiles.has(file!))
            problems.push(`${where}: "${file}" não tem créditos em "credits"`);
          const r = sanitizeSvg(readFileSync(path, "utf8"), {
            viewBox: layer.type === "foot" ? FOOT_VIEWBOX : ARTBOARD_VIEWBOX,
          });
          problems.push(...r.errors.map((e) => `${rel(path)}:${e.line}: ${e.message}`));
          views[view] = r.art;
        }
        return { ...layer, views };
      }) as Layer[];

      const { id: _id, credits: defCredits, ...rest } = def;
      assets[def.id] = { ...rest, layers };
      for (const c of defCredits) credits.push({ asset: def.id, ...c });
    }
  }

  // Animações
  const animations: Catalog["animations"] = {};
  for (const view of dirs(join(src, "animations"))) {
    const byId: Record<string, NonNullable<Catalog["animations"]["side"]>[string]> = {};
    for (const f of jsonFiles(join(src, "animations", view))) {
      const path = join(src, "animations", view, f);
      const a = readJson(path) as NonNullable<Catalog["animations"]["side"]>[string] | undefined;
      if (!a) continue;
      const res = v.animation(a);
      if (!res.valid) {
        problems.push(...res.errors.map((e) => `${rel(path)}: ${e}`));
        continue;
      }
      if (`${a.id}.json` !== f)
        problems.push(`${rel(path)}: id "${a.id}" difere do nome do arquivo`);
      if (a.view !== view)
        problems.push(`${rel(path)}: view "${a.view}" difere da pasta "${view}"`);
      const ts = a.keys.map((k) => k.t);
      if (ts.some((t, i) => i > 0 && t <= ts[i - 1]!))
        problems.push(`${rel(path)}: os tempos t das chaves devem ser crescentes`);
      byId[a.id] = a;
    }
    (animations as Record<string, unknown>)[view] = byId;
  }

  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { version: string };
  const body: Omit<Catalog, "hash"> = {
    format: "palito.catalog/1",
    version: pkg.version,
    renderer: RENDERER_VERSION,
    bodies,
    palettes,
    assets,
    animations,
    credits,
  };
  const hash = "sha256-" + createHash("sha256").update(canonicalJson(body)).digest("hex");
  // hash logo depois de version, para ficar fácil de ver
  const { format, version, ...others } = body;
  const ordered = { format, version, hash, ...others } as Catalog;

  if (!problems.length) {
    const res = v.catalog(ordered);
    if (!res.valid) problems.push(...res.errors.map((e) => `catalog.json: ${e}`));
  }
  if (problems.length) throw new CatalogError(problems);

  return { catalog: ordered, creditsCsv: creditsCsv(credits) };
}

export function writeCatalog(result: BuildResult, dist: string = DIST): void {
  mkdirSync(dist, { recursive: true });
  writeFileSync(join(dist, "catalog.json"), JSON.stringify(result.catalog, null, 1) + "\n");
  writeFileSync(join(dist, "CREDITS.csv"), result.creditsCsv);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const r = buildCatalog();
    writeCatalog(r);
    const n = Object.keys(r.catalog.assets).length;
    const a = Object.values(r.catalog.animations).reduce(
      (s, x) => s + Object.keys(x ?? {}).length,
      0,
    );
    console.log(`catálogo gerado: ${n} peças, ${a} animações, ${r.catalog.hash.slice(0, 19)}…`);
  } catch (e) {
    console.error(e instanceof CatalogError ? e.message : e);
    process.exit(1);
  }
}
