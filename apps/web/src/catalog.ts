// Catálogo e exemplos. Em desenvolvimento, o plugin do Vite reconstrói o catálogo quando assets/src muda.
import type { Catalog, Character } from "@palito/core";
import catalogJson from "../../../assets/dist/catalog.json";

export const catalog = catalogJson as unknown as Catalog;

const exampleModules = import.meta.glob<Character>("../../../assets/src/examples/*.json", {
  eager: true,
  import: "default",
});

/** Exemplos na ordem do protótipo. */
const ORDER = ["leo", "bia", "ozo", "rei_tito", "duda", "ze", "nina", "kai"];
export const examples: { slug: string; character: Character }[] = Object.entries(exampleModules)
  .map(([path, character]) => ({
    slug: path
      .split("/")
      .pop()!
      .replace(/\.json$/, ""),
    character,
  }))
  .sort((a, b) => {
    const ia = ORDER.indexOf(a.slug);
    const ib = ORDER.indexOf(b.slug);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.slug.localeCompare(b.slug);
  });
