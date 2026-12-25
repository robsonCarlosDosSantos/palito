// Operações puras sobre o personagem (sem DOM): editar, sortear, exportar e compartilhar.
import {
  findAsset,
  type Catalog,
  type Category,
  type Character,
  type CharacterPart,
} from "@palito/core";

/** Categorias com uma peça só, na ordem das abas. */
export const SINGLE_CATEGORIES = [
  "species",
  "hair",
  "hat",
  "face",
  "top",
  "bottom",
  "shoes",
  "item",
] as const;
export type SingleCategory = (typeof SINGLE_CATEGORIES)[number];
/** Categorias obrigatórias (sem opção "nenhum"). */
export const REQUIRED: ReadonlySet<Category> = new Set(["face", "shoes"]);

export function assetsOf(cat: Catalog, category: Category): string[] {
  return Object.keys(cat.assets).filter((id) => cat.assets[id]!.category === category);
}

/** Etiqueta `kind_*` da peça: as que têm a mesma formam um conjunto (cabeça, rosto e corpo de robô). */
export function kindOf(cat: Catalog, id: string): string | undefined {
  return findAsset(cat, id)?.tags?.find((tag) => tag.startsWith("kind_"));
}

/** Tons de pele: os de gente e os dos conjuntos em uso. */
export function skinPalette(cat: Catalog, ch: Character): string[] {
  const out = [...(cat.palettes.skin ?? [])];
  for (const c of SINGLE_CATEGORIES) {
    const part = ch.parts[c];
    const kind = part && kindOf(cat, part.id);
    if (kind) out.push(...(cat.palettes[kind] ?? []));
  }
  return [...new Set(out)];
}

export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Corpos do catálogo, com o padrão primeiro. */
export function bodiesOf(cat: Catalog): string[] {
  return ["default", ...Object.keys(cat.bodies).filter((id) => id !== "default")];
}

export function setBody(ch: Character, body: string): Character {
  return { ...clone(ch), body };
}

/** Equipa (ou remove, com id null) a peça de uma categoria, mantendo a cor atual se houver. */
export function setPart(
  cat: Catalog,
  ch: Character,
  category: SingleCategory,
  id: string | null,
): Character {
  const next = clone(ch);
  if (id === null) {
    if (REQUIRED.has(category)) return next;
    next.parts[category] = null as never;
    return next;
  }
  const asset = findAsset(cat, id);
  if (!asset) throw new Error(`peça desconhecida: ${id}`);
  const prev = ch.parts[category];
  const part: CharacterPart = { id };
  if (asset.colorable) part.color = prev?.color ?? asset.default_color ?? "#1d1d22";
  next.parts[category] = part as never;
  return next;
}

export function setColor(
  ch: Character,
  category: SingleCategory | "skin",
  color: string,
): Character {
  const next = clone(ch);
  if (category === "skin") next.skin = color;
  else {
    const p = next.parts[category];
    if (p) p.color = color;
  }
  return next;
}

/** Liga/desliga um acessório. A ordem segue os ids em ordem alfabética (estável para os goldens). */
export function toggleAccessory(cat: Catalog, ch: Character, id: string): Character {
  const next = clone(ch);
  const list = next.parts.accessories ?? [];
  const i = list.findIndex((a) => a.id === id);
  if (i >= 0) list.splice(i, 1);
  else {
    const asset = findAsset(cat, id);
    if (!asset) throw new Error(`peça desconhecida: ${id}`);
    const others = list.find((a) => a.color);
    list.push(
      asset.colorable ? { id, color: others?.color ?? asset.default_color ?? "#1d1d22" } : { id },
    );
    list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
  next.parts.accessories = list;
  return next;
}

export function setAccessoryColor(ch: Character, id: string, color: string): Character {
  const next = clone(ch);
  const a = next.parts.accessories?.find((x) => x.id === id);
  if (a) a.color = color;
  return next;
}

const COLOR_SET_SINGLES = ["hat", "top", "bottom", "shoes", "item"] as const;

/** Pinta roupas, chapéu, item e acessórios com um conjunto pronto; o resto do personagem fica. */
export function applyColorSet(cat: Catalog, ch: Character, id: string): Character {
  const set = cat.color_sets?.[id];
  if (!set) throw new Error(`conjunto de cores desconhecido: ${id}`);
  const next = clone(ch);
  const paint = (part: CharacterPart | null | undefined, color: string): void => {
    if (part && findAsset(cat, part.id)?.colorable) part.color = color;
  };
  for (const c of COLOR_SET_SINGLES) paint(next.parts[c], set.colors[c]);
  for (const a of next.parts.accessories ?? []) paint(a, set.colors.accessory);
  return next;
}

/** O personagem já está com as cores do conjunto? Sem nada para pintar, nunca está. */
export function hasColorSet(cat: Catalog, ch: Character, id: string): boolean {
  const parts = [...COLOR_SET_SINGLES.map((c) => ch.parts[c]), ...(ch.parts.accessories ?? [])];
  return (
    parts.some((p) => p && findAsset(cat, p.id)?.colorable) &&
    canonicalJson(applyColorSet(cat, ch, id)) === canonicalJson(ch)
  );
}

/**
 * Sorteia um personagem com as peças e paletas do catálogo. `rnd` retorna [0, 1).
 * Metade usa um conjunto de cores pronto. Um em cada quatro é de um conjunto `kind_*` (robô, gato…); os demais não usam peças de conjunto.
 */
export function randomCharacter(cat: Catalog, rnd: () => number = Math.random): Character {
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!;
  const cols = cat.palettes.general ?? ["#1d1d22"];
  const skins = (cat.palettes.skin ?? ["#ffffff"]).slice(0, 5);
  const part = (category: SingleCategory, ids: string[]): CharacterPart | null => {
    if (!ids.length) return null;
    const id = pick(ids);
    return cat.assets[id]!.colorable ? { id, color: pick(cols) } : { id };
  };
  const plain = (category: SingleCategory): string[] =>
    assetsOf(cat, category).filter((id) => !kindOf(cat, id));
  const top = part("top", plain("top"));
  const isDress = top?.id === "dress";
  const ch: Character = {
    format: "palito.character/1",
    name: "",
    body: "default",
    skin: pick(skins),
    parts: {
      hair: rnd() < 0.12 ? null : part("hair", plain("hair")),
      hat: rnd() < 0.5 ? null : part("hat", plain("hat")),
      face: part("face", plain("face"))!,
      top,
      bottom: isDress ? null : part("bottom", plain("bottom")),
      shoes: part("shoes", plain("shoes"))!,
      accessories: [],
    },
  };
  const special = rnd() < 0.25;
  if (special) {
    const kinds = Object.keys(cat.assets).map((id) => kindOf(cat, id));
    const kind = pick([...new Set(kinds)].filter((k) => k !== undefined).sort());
    ch.skin = pick(cat.palettes[kind] ?? skins);
    ch.parts.hat = null;
    for (const c of SINGLE_CATEGORIES) {
      const id = assetsOf(cat, c).find((x) => kindOf(cat, x) === kind);
      if (!id) continue;
      const color = cat.assets[id]!.default_color;
      ch.parts[c] = color ? { id, color } : { id };
      if (c === "species") ch.parts.hair = null;
    }
  }
  let next = ch;
  for (const id of assetsOf(cat, "accessory"))
    if (rnd() < 0.22) next = toggleAccessory(cat, next, id);
  const accColor = pick(cols);
  for (const a of next.parts.accessories ?? []) if (a.color) a.color = accColor;
  if (rnd() < 0.2) next.parts.item = part("item", plain("item"));
  if (rnd() < 0.3) next.body = pick(bodiesOf(cat).slice(1));
  const sets = Object.keys(cat.color_sets ?? {});
  if (!special && sets.length && rnd() < 0.5) next = applyColorSet(cat, next, pick(sets));
  return next;
}

/** character.json limpo, na ordem de chaves do formato (é o que o jogo salva). */
export function toCharacterJson(ch: Character): Character {
  const p = ch.parts;
  const part = (x: CharacterPart | null | undefined): CharacterPart | null =>
    x ? (x.color ? { id: x.id, color: x.color } : { id: x.id }) : null;
  const out: Character = {
    format: "palito.character/1",
    ...(ch.name ? { name: ch.name } : {}),
    body: ch.body || "default",
    skin: ch.skin,
    parts: {
      ...(p.species ? { species: part(p.species) } : {}),
      hair: part(p.hair),
      hat: part(p.hat),
      face: part(p.face)!,
      top: part(p.top),
      bottom: part(p.bottom),
      shoes: part(p.shoes)!,
      ...(p.item ? { item: part(p.item) } : {}),
      accessories: (p.accessories ?? []).map((a) => part(a)!),
    },
  };
  return out;
}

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

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Hash de compartilhamento: `#c=<base64url do JSON canônico>`. */
export function encodeShare(ch: Character): string {
  return "#c=" + toBase64Url(new TextEncoder().encode(canonicalJson(toCharacterJson(ch))));
}

/** Lê um personagem do hash. Lança erro se o conteúdo não for um personagem que o catálogo consiga montar. */
export function decodeShare(hash: string, cat: Catalog): Character | null {
  const m = /^#c=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m) return null;
  const ch = JSON.parse(new TextDecoder().decode(fromBase64Url(m[1]!))) as Character;
  assertUsable(cat, ch);
  return toCharacterJson(ch);
}

/** Checagem rápida (sem ajv) antes de usar um personagem vindo de fora. */
export function assertUsable(cat: Catalog, ch: Character): void {
  if (!ch || ch.format !== "palito.character/1") throw new Error("formato desconhecido");
  if (!/^#[0-9a-f]{6}$/.test(ch.skin)) throw new Error("cor de pele inválida");
  if (!ch.parts?.face || !ch.parts.shoes) throw new Error("faltam rosto ou sapatos");
  const all = [...SINGLE_CATEGORIES.map((c) => ch.parts[c]), ...(ch.parts.accessories ?? [])];
  for (const p of all) {
    if (!p) continue;
    if (!findAsset(cat, p.id)) throw new Error(`peça desconhecida: ${p.id}`);
    if (p.color !== undefined && !/^#[0-9a-f]{6}$/.test(p.color))
      throw new Error(`cor inválida: ${p.color}`);
  }
}
