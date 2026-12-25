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
  type StageCatalog,
  type StageTheme,
} from "@palito/core";
import { ACCEPTED_LICENSES, buildAsset } from "@palito/validate";
import { createValidators } from "./schemas.ts";

export const ROOT = fileURLToPath(new URL("../", import.meta.url));
export const SRC = join(ROOT, "assets/src");
export const DIST = join(ROOT, "assets/dist");
export { ACCEPTED_LICENSES };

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
  stages: StageCatalog;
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
  const color_sets = (readJson(join(src, "color_sets.json")) ?? {}) as NonNullable<
    Catalog["color_sets"]
  >;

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
      const def = readJson(join(dir, "def.json"));
      if (def === undefined) continue;
      const r = buildAsset(
        {
          def,
          readFile: (f) =>
            existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8") : undefined,
          where,
          fileLabel: (f) => rel(join(dir, f)),
          folder: { category, id },
          bodies,
        },
        v.asset,
      );
      problems.push(...r.problems);
      if (!r.asset || !r.id) continue;
      for (const name of [r.id, ...(r.asset.aliases ?? [])]) {
        const other = seen.get(name);
        if (other) problems.push(`${where}: id/alias "${name}" já usado em ${other}`);
        seen.set(name, where);
      }
      assets[r.id] = r.asset;
      credits.push(...r.credits);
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

  // Temas de cenário (assets/src/stages/<id>.json), num arquivo à parte: stages.json
  const themes: Record<string, StageTheme> = {};
  for (const f of jsonFiles(join(src, "stages"))) {
    const path = join(src, "stages", f);
    const t = readJson(path) as StageTheme | undefined;
    if (!t) continue;
    const res = v.stage_theme(t);
    if (!res.valid) {
      problems.push(...res.errors.map((e) => `${rel(path)}: ${e}`));
      continue;
    }
    if (`${t.id}.json` !== f) problems.push(`${rel(path)}: id "${t.id}" difere do nome do arquivo`);
    themes[t.id] = t;
  }
  const stagesHash = "sha256-" + createHash("sha256").update(canonicalJson(themes)).digest("hex");
  const stages: StageCatalog = { format: "palito.stages/1", hash: stagesHash, themes };

  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { version: string };
  const body: Omit<Catalog, "hash"> = {
    format: "palito.catalog/1",
    version: pkg.version,
    renderer: RENDERER_VERSION,
    bodies,
    palettes,
    color_sets,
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

  return { catalog: ordered, creditsCsv: creditsCsv(credits), stages };
}

export function writeCatalog(result: BuildResult, dist: string = DIST): void {
  mkdirSync(dist, { recursive: true });
  writeFileSync(join(dist, "catalog.json"), JSON.stringify(result.catalog, null, 1) + "\n");
  writeFileSync(join(dist, "CREDITS.csv"), result.creditsCsv);
  writeFileSync(join(dist, "stages.json"), JSON.stringify(result.stages, null, 1) + "\n");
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
    const t = Object.keys(r.stages.themes).length;
    console.log(
      `catálogo gerado: ${n} peças, ${a} animações, ${t} tema(s) de cenário, ${r.catalog.hash.slice(0, 19)}…`,
    );
  } catch (e) {
    console.error(e instanceof CatalogError ? e.message : e);
    process.exit(1);
  }
}
