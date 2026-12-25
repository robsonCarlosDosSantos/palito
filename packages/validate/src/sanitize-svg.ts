// Sanitizador de fragmentos SVG (subconjunto compatível com o ThorVG).
// Regras: docs/ASSET_FORMAT.md §Fragmentos SVG. Puro: roda no Node e no navegador.
import { fmt } from "@palito/core";

export const ARTBOARD_VIEWBOX = "-10 -40 220 356";
export const FOOT_VIEWBOX = "-20 -30 50 50";
/** Itens: origem no punho, +x ao longo do antebraço. */
export const ITEM_VIEWBOX = "-30 -80 110 110";
export const COLOR_TOKENS = ["{{color}}", "{{detail}}", "{{ink}}", "{{skin}}", "{{light}}"];

export interface SvgIssue {
  line: number;
  message: string;
}

export interface SanitizeOptions {
  /** viewBox exigido no <svg> raiz (ex.: ARTBOARD_VIEWBOX). Omitido: não verifica. */
  viewBox?: string;
}

export interface SanitizeResult {
  /** Conteúdo de <g id="art">, normalizado. Vazio se houver erros. */
  art: string;
  errors: SvgIssue[];
}

interface Node {
  name: string;
  attrs: [string, string][];
  children: Node[];
  line: number;
}

const ALLOWED_ELEMENTS = new Set([
  "g",
  "path",
  "circle",
  "ellipse",
  "rect",
  "line",
  "polyline",
  "polygon",
]);
const DROPPED_ELEMENTS = new Set(["title", "desc", "metadata"]);
const METADATA_PREFIXES = [
  "inkscape:",
  "sodipodi:",
  "sketch:",
  "figma:",
  "serif:",
  "xml:",
  "dc:",
  "cc:",
  "rdf:",
];
const GEOMETRY_ATTRS = new Set([
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "x",
  "y",
  "width",
  "height",
  "x1",
  "y1",
  "x2",
  "y2",
]);
const COLOR_ATTRS = new Set(["fill", "stroke"]);
const OPACITY_ATTRS = new Set(["opacity", "fill-opacity", "stroke-opacity"]);
const FORBIDDEN_ATTRS = new Set([
  "style",
  "class",
  "href",
  "xlink:href",
  "filter",
  "mask",
  "clip-path",
  "clip-rule",
]);
const NUMBER_RE = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;

function decodeEntities(v: string): string | null {
  if (!v.includes("&")) return v;
  const map: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  let bad = false;
  const out = v.replace(/&([a-z]+);/g, (m, n: string) => map[n] ?? ((bad = true), m));
  return bad || /&(?![a-z]+;)/.test(v) ? null : out;
}

function escapeAttr(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

/** Parser XML mínimo (elementos, atributos, comentários). */
function parse(src: string, errors: SvgIssue[]): Node | null {
  const lineAt = (i: number): number => {
    let n = 1;
    for (let k = 0; k < i; k++) if (src.charCodeAt(k) === 10) n++;
    return n;
  };
  const root: Node = { name: "#root", attrs: [], children: [], line: 1 };
  const stack: Node[] = [root];
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf("<", i);
    const text = src.slice(i, lt < 0 ? src.length : lt);
    if (text.trim() !== "" && stack.length > 1) {
      const top = stack[stack.length - 1]!;
      top.children.push({
        name: "#text",
        attrs: [["value", text.trim()]],
        children: [],
        line: lineAt(i),
      });
    }
    if (lt < 0) break;
    i = lt;
    if (src.startsWith("<!--", i)) {
      const end = src.indexOf("-->", i);
      if (end < 0) return (errors.push({ line: lineAt(i), message: "comentário sem fim" }), null);
      i = end + 3;
    } else if (src.startsWith("<?", i)) {
      const end = src.indexOf("?>", i);
      if (end < 0)
        return (errors.push({ line: lineAt(i), message: "instrução <? ?> sem fim" }), null);
      i = end + 2;
    } else if (src.startsWith("<![CDATA[", i)) {
      return (errors.push({ line: lineAt(i), message: "CDATA não é permitido" }), null);
    } else if (src.startsWith("<!", i)) {
      const end = src.indexOf(">", i);
      const decl = src.slice(i, end < 0 ? src.length : end + 1);
      if (decl.includes("[") || /ENTITY/i.test(decl)) {
        return (
          errors.push({
            line: lineAt(i),
            message: "entidades e DOCTYPE com subconjunto interno não são permitidos",
          }),
          null
        );
      }
      i = end < 0 ? src.length : end + 1;
    } else if (src.startsWith("</", i)) {
      const end = src.indexOf(">", i);
      const name = src.slice(i + 2, end).trim();
      const top = stack.pop();
      if (!top || top.name !== name) {
        return (
          errors.push({ line: lineAt(i), message: `fechamento inesperado </${name}>` }),
          null
        );
      }
      i = end + 1;
    } else {
      const m = /^<([A-Za-z_][\w:.-]*)/.exec(src.slice(i));
      if (!m) return (errors.push({ line: lineAt(i), message: "XML inválido" }), null);
      const node: Node = { name: m[1]!, attrs: [], children: [], line: lineAt(i) };
      let j = i + m[0].length;
      const attrRe = /\s*([A-Za-z_][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/y;
      for (;;) {
        attrRe.lastIndex = j;
        const a = attrRe.exec(src);
        if (!a) break;
        node.attrs.push([a[1]!, a[3] ?? a[4] ?? ""]);
        j = attrRe.lastIndex;
      }
      const rest = /^\s*(\/?)>/.exec(src.slice(j));
      if (!rest)
        return (errors.push({ line: lineAt(j), message: `tag <${node.name}> malformada` }), null);
      stack[stack.length - 1]!.children.push(node);
      if (rest[1] !== "/") stack.push(node);
      i = j + rest[0].length;
    }
  }
  if (stack.length > 1) {
    errors.push({
      line: stack[stack.length - 1]!.line,
      message: `<${stack[stack.length - 1]!.name}> sem fechamento`,
    });
    return null;
  }
  return root;
}

function readNumbers(s: string): number[] | null {
  const out: number[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (c === " " || c === "," || c === "\n" || c === "\t" || c === "\r") {
      i++;
      continue;
    }
    NUMBER_RE.lastIndex = i;
    const m = NUMBER_RE.exec(s);
    if (!m) return null;
    out.push(Number(m[0]));
    i = NUMBER_RE.lastIndex;
  }
  return out;
}

const ARITY: Record<string, number> = {
  m: 2,
  l: 2,
  h: 1,
  v: 1,
  c: 6,
  s: 4,
  q: 4,
  t: 2,
  a: 7,
  z: 0,
};

/** Normaliza o atributo d: cada número via fmt, exceto as flags de arco (0/1). */
function normalizePath(d: string): string | null {
  const out: string[] = [];
  let i = 0;
  const skip = (): void => {
    while (i < d.length && /[\s,]/.test(d[i]!)) i++;
  };
  skip();
  while (i < d.length) {
    const cmd = d[i]!;
    const arity = ARITY[cmd.toLowerCase()];
    if (arity === undefined) return null;
    i++;
    const params: string[] = [];
    for (;;) {
      skip();
      if (i >= d.length || /[A-Za-z]/.test(d[i]!)) break;
      const idx = params.length % 7;
      if ((cmd === "A" || cmd === "a") && (idx === 3 || idx === 4)) {
        const f = d[i]!;
        if (f !== "0" && f !== "1") return null;
        params.push(f);
        i++;
        continue;
      }
      NUMBER_RE.lastIndex = i;
      const m = NUMBER_RE.exec(d);
      if (!m) return null;
      params.push(fmt(Number(m[0])));
      i = NUMBER_RE.lastIndex;
    }
    if (arity === 0 ? params.length !== 0 : params.length === 0 || params.length % arity !== 0)
      return null;
    out.push(cmd + params.join(" "));
  }
  return out.join(" ");
}

function normalizeTransform(v: string): string | null {
  const re = /\s*(translate|rotate|scale|matrix)\s*\(([^)]*)\)\s*,?/y;
  const parts: string[] = [];
  let i = 0;
  while (i < v.length) {
    if (v.slice(i).trim() === "") break;
    re.lastIndex = i;
    const m = re.exec(v);
    if (!m) return null;
    const nums = readNumbers(m[2]!);
    const max = { translate: 2, rotate: 3, scale: 2, matrix: 6 }[m[1] as "translate"];
    if (!nums || nums.length === 0 || nums.length > max || (m[1] === "matrix" && nums.length !== 6))
      return null;
    parts.push(`${m[1]}(${nums.map(fmt).join(" ")})`);
    i = re.lastIndex;
  }
  return parts.length ? parts.join(" ") : null;
}

function normalizeColor(v: string): string | null {
  const s = v.trim();
  if (s === "none") return s;
  if (COLOR_TOKENS.includes(s)) return s;
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s))
    return ("#" + [...s.slice(1)].map((c) => c + c).join("")).toLowerCase();
  return null;
}

function isNumber(v: string): boolean {
  NUMBER_RE.lastIndex = 0;
  const m = NUMBER_RE.exec(v.trim());
  return !!m && m[0] === v.trim();
}

function sanitizeAttr(name: string, raw: string): { value?: string; drop?: true; error?: string } {
  if (
    name.startsWith("xmlns") ||
    name.startsWith("data-") ||
    METADATA_PREFIXES.some((p) => name.startsWith(p)) ||
    name === "id"
  ) {
    return { drop: true };
  }
  if (FORBIDDEN_ATTRS.has(name) || /^on/i.test(name))
    return { error: `atributo proibido "${name}"` };
  const v = decodeEntities(raw);
  if (v === null) return { error: `entidade não permitida em "${name}"` };
  if (v.includes("{{") && !COLOR_ATTRS.has(name))
    return { error: `token de cor fora de fill/stroke em "${name}"` };

  if (COLOR_ATTRS.has(name)) {
    const c = normalizeColor(v);
    if (c) return { value: c };
    if (v.includes("{{"))
      return { error: `token desconhecido "${v}" (use ${COLOR_TOKENS.join(", ")})` };
    return { error: `cor inválida "${v}" em ${name} (use #rrggbb, none ou um token)` };
  }
  if (GEOMETRY_ATTRS.has(name)) {
    return isNumber(v)
      ? { value: fmt(Number(v)) }
      : { error: `número inválido em ${name}: "${v}"` };
  }
  if (OPACITY_ATTRS.has(name)) {
    const n = Number(v);
    return isNumber(v) && n >= 0 && n <= 1
      ? { value: v.trim() }
      : { error: `${name} deve estar entre 0 e 1` };
  }
  switch (name) {
    case "d": {
      const d = normalizePath(v);
      return d ? { value: d } : { error: `caminho inválido em d: "${v.slice(0, 40)}"` };
    }
    case "points": {
      const nums = readNumbers(v);
      if (!nums || nums.length === 0 || nums.length % 2) return { error: "points inválido" };
      const pairs: string[] = [];
      for (let k = 0; k < nums.length; k += 2) pairs.push(`${fmt(nums[k]!)},${fmt(nums[k + 1]!)}`);
      return { value: pairs.join(" ") };
    }
    case "transform": {
      const t = normalizeTransform(v);
      return t
        ? { value: t }
        : { error: `transform inválido "${v}" (use translate, rotate, scale ou matrix)` };
    }
    case "stroke-width":
      return isNumber(v) && Number(v) >= 0
        ? { value: v.trim() }
        : { error: "stroke-width inválido" };
    case "stroke-linecap":
      return ["butt", "round", "square"].includes(v)
        ? { value: v }
        : { error: "stroke-linecap inválido" };
    case "stroke-linejoin":
      return ["miter", "round", "bevel"].includes(v)
        ? { value: v }
        : { error: "stroke-linejoin inválido" };
    case "stroke-dasharray": {
      if (v.trim() === "none") return { value: "none" };
      const nums = readNumbers(v);
      return nums && nums.length
        ? { value: nums.join(" ") }
        : { error: "stroke-dasharray inválido" };
    }
  }
  return { error: `atributo não permitido "${name}"` };
}

function serialize(node: Node, errors: SvgIssue[]): string {
  if (node.name === "#text") {
    errors.push({ line: node.line, message: "texto não é permitido dentro da arte" });
    return "";
  }
  if (DROPPED_ELEMENTS.has(node.name) || METADATA_PREFIXES.some((p) => node.name.startsWith(p)))
    return "";
  if (!ALLOWED_ELEMENTS.has(node.name)) {
    errors.push({ line: node.line, message: `elemento não permitido <${node.name}>` });
    return "";
  }
  let attrs = "";
  for (const [k, raw] of node.attrs) {
    const r = sanitizeAttr(k, raw);
    if (r.error) errors.push({ line: node.line, message: `<${node.name}>: ${r.error}` });
    else if (r.value !== undefined) attrs += ` ${k}="${escapeAttr(r.value)}"`;
  }
  if (node.name !== "g" && node.children.length) {
    errors.push({ line: node.line, message: `<${node.name}> não pode ter filhos` });
  }
  const inner = node.children.map((c) => serialize(c, errors)).join("");
  return inner ? `<${node.name}${attrs}>${inner}</${node.name}>` : `<${node.name}${attrs}/>`;
}

function findArt(n: Node, out: Node[]): void {
  for (const c of n.children) {
    if (c.name === "g" && c.attrs.some(([k, v]) => k === "id" && v === "art")) out.push(c);
    else findArt(c, out);
  }
}

/** Valida e normaliza um arquivo SVG de peça, devolvendo só o conteúdo de <g id="art">. */
export function sanitizeSvg(src: string, opts: SanitizeOptions = {}): SanitizeResult {
  const errors: SvgIssue[] = [];
  const doc = parse(src, errors);
  if (!doc) return { art: "", errors };
  const svg = doc.children.find((c) => c.name === "svg");
  if (!svg || doc.children.filter((c) => c.name !== "#text").length !== 1) {
    return { art: "", errors: [{ line: 1, message: "o arquivo deve ter um único <svg> raiz" }] };
  }
  if (opts.viewBox !== undefined) {
    const vb = svg.attrs.find(([k]) => k === "viewBox")?.[1];
    const norm = vb ? readNumbers(vb)?.join(" ") : undefined;
    if (norm !== readNumbers(opts.viewBox)!.join(" ")) {
      errors.push({
        line: svg.line,
        message: `viewBox deve ser "${opts.viewBox}" (encontrado: "${vb ?? ""}")`,
      });
    }
  }
  const arts: Node[] = [];
  findArt(svg, arts);
  if (arts.length !== 1) {
    errors.push({
      line: svg.line,
      message: arts.length ? 'mais de um <g id="art">' : 'falta o grupo <g id="art">',
    });
    return { art: "", errors };
  }
  const art = arts[0]!;
  const extra = art.attrs.filter(([k]) => k !== "id" && !k.startsWith("inkscape:"));
  if (extra.length)
    errors.push({ line: art.line, message: '<g id="art"> não pode ter atributos além de id' });
  const out = art.children.map((c) => serialize(c, errors)).join("");
  if (!errors.length && out === "")
    errors.push({ line: art.line, message: '<g id="art"> está vazio' });
  return { art: errors.length ? "" : out, errors };
}
