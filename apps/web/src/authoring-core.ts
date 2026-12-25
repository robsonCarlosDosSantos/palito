// Lógica do modo de autoria, sem DOM: agrupa os arquivos em peças, valida com o mesmo código do
// build (@palito/validate) e monta o catálogo de teste com a peça nova.
import type { Catalog, CatalogAsset, Category, Character } from "@palito/core";
import { buildAsset, type AssetResult, type Validator } from "@palito/validate";

export const CATEGORIES: readonly Category[] = [
  "hair",
  "hat",
  "face",
  "top",
  "bottom",
  "shoes",
  "accessory",
];

export interface LoadedFile {
  /** Caminho relativo à pasta escolhida (ex.: "hat/my_hat/side.svg") ou só o nome. */
  path: string;
  text: string;
}

export interface PartFolder {
  /** Pasta do def.json, relativa ao que foi carregado ("" = raiz). */
  dir: string;
  /** Nome da pasta da peça, se conhecido (deve ser igual ao id). */
  folderId?: string;
  /** Nome da pasta acima, se for uma categoria (deve ser igual a category). */
  folderCategory?: Category;
  files: Map<string, string>;
}

const dirname = (p: string): string => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
const basename = (p: string): string => p.slice(p.lastIndexOf("/") + 1);

/** Uma peça por pasta que tenha def.json. Os SVGs são procurados na mesma pasta. */
export function groupParts(files: readonly LoadedFile[]): PartFolder[] {
  const byDir = new Map<string, Map<string, string>>();
  for (const f of files) {
    const path = f.path.replace(/\\/g, "/").replace(/^\/+/, "");
    const name = basename(path);
    if (name !== "def.json" && !name.toLowerCase().endsWith(".svg")) continue;
    const dir = dirname(path);
    if (!byDir.has(dir)) byDir.set(dir, new Map());
    byDir.get(dir)!.set(name, f.text);
  }
  const parts: PartFolder[] = [];
  for (const [dir, map] of byDir) {
    if (!map.has("def.json")) continue;
    const segs = dir ? dir.split("/") : [];
    const folderId = segs.at(-1);
    const parent = segs.at(-2);
    parts.push({
      dir,
      files: map,
      ...(folderId ? { folderId } : {}),
      ...(parent && (CATEGORIES as readonly string[]).includes(parent)
        ? { folderCategory: parent as Category }
        : {}),
    });
  }
  return parts.sort((a, b) => a.dir.localeCompare(b.dir));
}

export interface CheckedPart {
  result: AssetResult;
  /** Catálogo com a peça (nova ou substituindo a de mesmo id). Só existe se o def.json for válido. */
  catalog?: Catalog;
  replaces: boolean;
}

export function checkPart(cat: Catalog, part: PartFolder, validateAsset: Validator): CheckedPart {
  const prefix = part.dir ? `${part.dir}/` : "";
  let def: unknown;
  try {
    def = JSON.parse(part.files.get("def.json") ?? "");
  } catch (e) {
    return {
      result: {
        credits: [],
        problems: [`${prefix}def.json: JSON inválido (${(e as Error).message})`],
      },
      replaces: false,
    };
  }
  const folder =
    part.folderId !== undefined
      ? {
          id: part.folderId,
          category:
            part.folderCategory ?? ((def as { category?: string } | null)?.category as string),
        }
      : undefined;
  const result = buildAsset(
    {
      def,
      readFile: (f) => part.files.get(f),
      where: `${prefix}def.json`,
      fileLabel: (f) => prefix + f,
      bodies: cat.bodies,
      ...(folder ? { folder } : {}),
    },
    validateAsset,
  );
  if (!result.asset || !result.id) return { result, replaces: false };
  const replaces = result.id in cat.assets;
  const assets: Record<string, CatalogAsset> = { ...cat.assets, [result.id]: result.asset };
  // Um alias antigo com o mesmo nome não pode esconder a peça nova.
  for (const [id, a] of Object.entries(assets)) {
    if (id !== result.id && a.aliases?.includes(result.id))
      assets[id] = { ...a, aliases: a.aliases.filter((x) => x !== result.id) };
  }
  return { result, catalog: { ...cat, assets }, replaces };
}

/** O personagem de teste vestindo a peça (no lugar da peça da mesma categoria). */
export function wearing(ch: Character, id: string, asset: CatalogAsset, color?: string): Character {
  const part = asset.colorable && color ? { id, color } : { id };
  const parts = { ...ch.parts };
  if (asset.category === "accessory") {
    const acc = (parts.accessories ?? []).filter((a) => a.id !== id);
    parts.accessories = [...acc, part].sort((a, b) => a.id.localeCompare(b.id));
  } else {
    parts[asset.category] = part;
  }
  return { ...ch, parts };
}

/** Só o corpo e a peça, para a vista isolada sobre o corpo-fantasma. */
export function ghostWith(
  id: string,
  asset: CatalogAsset,
  skin: string,
  color?: string,
): Character {
  const part = asset.colorable && color ? { id, color } : { id };
  const parts: Record<string, unknown> = { face: null, shoes: null, accessories: [] };
  if (asset.category === "accessory") parts.accessories = [part];
  else parts[asset.category] = part;
  return { format: "palito.character/1", body: "default", skin, parts } as unknown as Character;
}
