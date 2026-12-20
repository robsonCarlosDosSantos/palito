// Créditos em CSV (build do catálogo e exportação da ferramenta web).
import type { Catalog, Character, Credit } from "./types.ts";
import { equippedParts } from "./render.ts";

const cell = (s: string): string => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function creditsCsv(credits: readonly Credit[]): string {
  const rows = [["asset", "file", "authors", "licenses", "urls", "notes"]];
  for (const c of credits) {
    rows.push([
      c.asset,
      c.file,
      c.authors.join("; "),
      c.licenses.join("; "),
      (c.urls ?? []).join("; "),
      c.notes ?? "",
    ]);
  }
  return rows.map((r) => r.map(cell).join(",")).join("\n") + "\n";
}

/** Créditos só das peças usadas por um personagem. */
export function characterCredits(cat: Catalog, ch: Character): Credit[] {
  const used = new Set<string>();
  for (const p of equippedParts(cat, ch)) {
    // a peça pode ter sido escolhida por um alias: credite pelo id real
    const id = Object.keys(cat.assets).find((k) => cat.assets[k] === p.asset) ?? p.id;
    used.add(id);
  }
  return cat.credits.filter((c) => used.has(c.asset));
}
