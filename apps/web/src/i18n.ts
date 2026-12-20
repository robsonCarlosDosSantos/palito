import ptBR from "./i18n/pt-BR.json";
import en from "./i18n/en.json";

export type Lang = "pt-BR" | "en";
type Dict = Record<string, string>;
const DICTS: Record<Lang, Dict> = { "pt-BR": ptBR, en };

let lang: Lang = "pt-BR";

export function setLang(l: Lang): void {
  lang = l;
  document.documentElement.lang = l;
}
export function getLang(): Lang {
  return lang;
}

/** Texto traduzido; `{x}` é trocado por vars.x. Chave ausente volta o pt-BR, depois a própria chave. */
export function t(key: string, vars: Record<string, string | number> = {}): string {
  const s = DICTS[lang][key] ?? DICTS["pt-BR"][key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

/** Nome de peça no idioma atual. */
export function localName(names: Record<string, string> | undefined, fallback: string): string {
  return names?.[lang] ?? names?.["pt-BR"] ?? fallback;
}
