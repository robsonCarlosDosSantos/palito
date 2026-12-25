// Monta uma peça do catálogo a partir do def.json e dos arquivos da pasta, sem fs: quem chama
// fornece os arquivos. Usado pelo build (tools/build-catalog.ts) e pelo modo de autoria da web.
import {
  DEFAULT_WAIST,
  type Body,
  type CatalogAsset,
  type Credit,
  type Fits,
  type Layer,
} from "@palito/core";
import { fitFragment, fitPath } from "./fit.ts";
import { ARTBOARD_VIEWBOX, FOOT_VIEWBOX, ITEM_VIEWBOX, sanitizeSvg } from "./sanitize-svg.ts";
import type { Validator } from "./schemas.ts";

export const ACCEPTED_LICENSES: readonly string[] = [
  "CC0-1.0",
  "CC-BY-4.0",
  "CC-BY-SA-4.0",
  "OGA-BY-3.0",
];

type AssetDef = CatalogAsset & { id: string; credits: Omit<Credit, "asset">[]; layers: Layer[] };

/** Slots presos ao tronco: o desenho muda com o corpo. */
const TORSO_SLOTS = new Set(["hood_back", "bottom", "top", "body_accessory"]);

function fits(layer: Layer, bodies: Record<string, Body>): Fits | undefined {
  if (!TORSO_SLOTS.has(layer.slot)) return undefined;
  const out: Fits = {};
  for (const [id, body] of Object.entries(bodies)) {
    if (!body.torso && body.hip === undefined) continue;
    if (layer.type === "legwear") out[id] = { waist: fitPath(layer.waist ?? DEFAULT_WAIST, body) };
    else if (layer.type === "svg")
      out[id] = Object.fromEntries(
        Object.entries(layer.views).map(([view, art]) => [view, fitFragment(art, body)]),
      );
  }
  return Object.keys(out).length ? out : undefined;
}

export interface AssetInput {
  /** def.json já lido (JSON.parse). */
  def: unknown;
  /** Conteúdo de um arquivo da pasta da peça, ou undefined se não existir. */
  readFile: (name: string) => string | undefined;
  /** Prefixo das mensagens sobre o def.json (ex.: "assets/src/parts/hat/cap/def.json"). */
  where: string;
  /** Prefixo das mensagens sobre um arquivo SVG (ex.: o caminho relativo). */
  fileLabel: (name: string) => string;
  /** Corpos do catálogo: as roupas ganham uma versão para cada um. */
  bodies?: Record<string, Body>;
  /** Pasta esperada: o build exige id e categoria iguais aos nomes das pastas. */
  folder?: { category: string; id: string };
}

export interface AssetResult {
  id?: string;
  /** Peça pronta para o catálogo. Ausente quando o def.json não passa no schema. */
  asset?: CatalogAsset;
  credits: Credit[];
  /** Uma linha por problema; vazio = peça válida. */
  problems: string[];
}

export function buildAsset(input: AssetInput, validateAsset: Validator): AssetResult {
  const { where } = input;
  const problems: string[] = [];
  const res = validateAsset(input.def);
  if (!res.valid) return { credits: [], problems: res.errors.map((e) => `${where}: ${e}`) };
  const def = input.def as AssetDef;

  if (input.folder) {
    if (def.id !== input.folder.id)
      problems.push(`${where}: id "${def.id}" difere do nome da pasta "${input.folder.id}"`);
    if (def.category !== input.folder.category)
      problems.push(
        `${where}: category "${def.category}" difere da pasta "${input.folder.category}"`,
      );
  }

  const creditFiles = new Set(def.credits.map((c) => c.file));
  for (const c of def.credits) {
    for (const l of c.licenses) {
      if (!ACCEPTED_LICENSES.includes(l))
        problems.push(`${where}: licença "${l}" não aceita (${ACCEPTED_LICENSES.join(", ")})`);
    }
  }

  const layers = def.layers.map((layer) => {
    if (layer.type !== "svg" && layer.type !== "foot" && layer.type !== "held_item") return layer;
    const views: Partial<Record<string, string>> = {};
    for (const [view, file] of Object.entries(layer.views)) {
      const text = input.readFile(file!);
      if (text === undefined) {
        problems.push(`${where}: arquivo "${file}" não encontrado`);
        continue;
      }
      if (!creditFiles.has(file!))
        problems.push(`${where}: "${file}" não tem créditos em "credits"`);
      const r = sanitizeSvg(text, {
        viewBox:
          layer.type === "foot"
            ? FOOT_VIEWBOX
            : layer.type === "held_item"
              ? ITEM_VIEWBOX
              : ARTBOARD_VIEWBOX,
      });
      problems.push(...r.errors.map((e) => `${input.fileLabel(file!)}:${e.line}: ${e.message}`));
      views[view] = r.art;
    }
    return { ...layer, views };
  }) as Layer[];

  const fitted = layers.map((layer) => {
    const f = problems.length ? undefined : fits(layer, input.bodies ?? {});
    return f ? { ...layer, fits: f } : layer;
  }) as Layer[];

  const { id, credits, ...rest } = def;
  return {
    id,
    asset: { ...rest, layers: fitted },
    credits: credits.map((c) => ({ asset: id, ...c })),
    problems,
  };
}
