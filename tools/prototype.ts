// Carrega as funções do protótipo (prototype/index.html) numa VM do Node, sem DOM.
// Usado por tools/proto-compare.ts (Fase 1). O protótipo não é editado.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

export type ProtoPose = Record<string, unknown>;
export interface ProtoPoseDef {
  n: string;
  per: number;
  f: (t: number) => ProtoPose;
}
export type ProtoConfig = Record<string, unknown> & { name: string };

export interface Prototype {
  renderSide: (cfg: ProtoConfig, pose: ProtoPose, ids?: boolean) => string;
  POSES_S: Record<string, ProtoPoseDef>;
  REST_S: ProtoPose;
  PRESETS: ProtoConfig[];
  SKINS: string[];
  COLS: string[];
  [k: string]: unknown;
}

const HTML = fileURLToPath(new URL("../prototype/index.html", import.meta.url));

/** Ids das animações novas para as poses laterais do protótipo. */
export const PROTO_ANIM: Record<string, string> = {
  idle: "parado",
  walk: "andar",
  run: "correr",
  jump: "pular",
  punch: "socar",
  wave: "acenar",
};

/**
 * @param patch troca trechos do código antes de rodar (usado na migração para gerar tokens).
 */
export function loadPrototype(patch: (src: string) => string = (s) => s): Prototype {
  const html = readFileSync(HTML, "utf8");
  const start = html.indexOf("<script>\n{") + "<script>\n{".length;
  const end = html.indexOf("const clone=");
  if (start < 10 || end < 0) throw new Error("estrutura do protótipo mudou");
  const exportsList =
    "renderSide,render,POSES_S,REST_S,PRESETS,SKINS,COLS,HAIR,HATS,FACES,TOPS,BOTS,SHOES," +
    "S_T,S_X,S_TORSO,SCAP,COL,afroAt,pth,mouth,strand,tube,line,det,dk,lum,shade,limb,cut,INK,LW";
  const src = patch(html.slice(start, end)) + `\nglobalThis.__P={${exportsList}};`;
  const ctx: { __P?: Prototype } = {};
  vm.runInNewContext(src, ctx);
  if (!ctx.__P) throw new Error("falha ao carregar o protótipo");
  return ctx.__P;
}
