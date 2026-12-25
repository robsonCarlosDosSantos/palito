// Renderizador: (catálogo, personagem, pose, vista) → SVG. Contrato: docs/RENDERING_SPEC.md §5–9.
// Mudou a saída? Incremente RENDERER_VERSION, atualize o GDScript e os goldens no mesmo PR.
import { cut, det, dk, fmt, INK, light, limb, line, LW, tube, type Vec } from "./math.ts";
import { fps, frameCount, sampleFrame } from "./anim.ts";
import { snapPose } from "./pixel.ts";
import type {
  Animation,
  Catalog,
  CatalogAsset,
  Category,
  Character,
  CharacterPart,
  Layer,
  LimbName,
  Pose,
  View,
} from "./types.ts";

export const RENDERER_VERSION = 1;

export const VIEWBOX: readonly [number, number, number, number] = [-10, -40, 220, 356];
export const ORIGIN: Vec = [100, 296];
const SHOULDER: Vec = [100, 144];
const HIP: Vec = [100, 212];
const NECK: Vec[] = [
  [100, 112],
  [100, 140],
];
const ARM_W = 7;
const LEG_W = 8;
const FACE_T = "translate(121 0) scale(.72 1) translate(-100 0)";
const DEFAULT_WAIST = "M83 202 H117 V219 H83 Z";

type SlotTransform = "head" | "face" | null;

/** Slots da vista lateral, em ordem crescente de z. */
export const SLOTS: readonly { slot: string; z: number; transform: SlotTransform }[] = [
  { slot: "hair_back", z: 10, transform: "head" },
  { slot: "hood_back", z: 15, transform: null },
  { slot: "arm_far", z: 20, transform: null },
  { slot: "arm_far_garment", z: 22, transform: null },
  { slot: "leg_far", z: 30, transform: null },
  { slot: "shoe_far", z: 32, transform: null },
  { slot: "leg_far_garment", z: 34, transform: null },
  { slot: "torso", z: 40, transform: null },
  { slot: "leg_near", z: 50, transform: null },
  { slot: "shoe_near", z: 52, transform: null },
  { slot: "bottom", z: 54, transform: null },
  { slot: "top", z: 60, transform: null },
  { slot: "body_accessory", z: 70, transform: null },
  { slot: "held_item", z: 78, transform: null },
  { slot: "arm_near", z: 80, transform: null },
  { slot: "arm_near_garment", z: 82, transform: null },
  { slot: "head", z: 90, transform: "head" },
  { slot: "face", z: 92, transform: "face" },
  { slot: "face_overlay", z: 93, transform: "face" },
  { slot: "hair_front", z: 94, transform: "head" },
  { slot: "eyewear", z: 96, transform: "face" },
  { slot: "hat", z: 98, transform: "head" },
];

/** Slots "de trás": cores escurecidas com dk(). */
export const FAR_SLOTS: ReadonlySet<string> = new Set([
  "arm_far",
  "arm_far_garment",
  "leg_far",
  "shoe_far",
  "leg_far_garment",
]);

const CATEGORY_ORDER: readonly Exclude<Category, "accessory">[] = [
  "species",
  "hair",
  "hat",
  "face",
  "top",
  "bottom",
  "shoes",
  "item",
];

export interface RenderOptions {
  /** Emite id="<slot>" em cada grupo (testes e exportação para edição). */
  ids?: boolean;
}

/** Acha a peça pelo id ou por um alias. */
export function findAsset(cat: Catalog, id: string): CatalogAsset | undefined {
  const direct = cat.assets[id];
  if (direct) return direct;
  return Object.values(cat.assets).find((a) => a.aliases?.includes(id));
}

export interface EquippedPart {
  id: string;
  asset: CatalogAsset;
  color: string;
}

/** Peças equipadas na ordem de desenho: species, hair, hat, face, top, bottom, shoes, item, depois os acessórios. */
export function equippedParts(cat: Catalog, ch: Character): EquippedPart[] {
  const picks: CharacterPart[] = [];
  for (const c of CATEGORY_ORDER) {
    const p = ch.parts[c];
    if (p) picks.push(p);
  }
  picks.push(...(ch.parts.accessories ?? []));
  return picks.map((p) => {
    const asset = findAsset(cat, p.id);
    if (!asset) throw new Error(`peça desconhecida: "${p.id}"`);
    return { id: p.id, asset, color: p.color ?? asset.default_color ?? INK };
  });
}

interface SlotColors {
  color: string;
  detail: string;
  skin: string;
  light: string;
}

function slotColors(
  slot: string,
  layerType: Layer["type"],
  color: string,
  skin: string,
): SlotColors {
  if (!FAR_SLOTS.has(slot)) return { color, detail: det(color), skin, light: light(color) };
  const c = dk(color);
  const detail = layerType === "sleeve" || layerType === "legwear" ? dk(det(color)) : det(c);
  return { color: c, detail, skin: dk(skin), light: light(c) };
}

function fillTokens(fragment: string, k: SlotColors): string {
  return fragment
    .split("{{color}}")
    .join(k.color)
    .split("{{detail}}")
    .join(k.detail)
    .split("{{light}}")
    .join(k.light)
    .split("{{skin}}")
    .join(k.skin)
    .split("{{ink}}")
    .join(INK);
}

type Limbs = Record<LimbName, [Vec, Vec, Vec]>;

function renderLayer(layer: Layer, view: View, k: SlotColors, limbs: Limbs, pose: Pose): string {
  switch (layer.type) {
    case "svg": {
      const frag = layer.views[view];
      return frag ? fillTokens(frag, k) : "";
    }
    case "sleeve": {
      const L = limbs[layer.limb];
      let s = tube(cut(L, 0, layer.length), layer.width, k.color);
      if (layer.cuff)
        s += tube(
          cut(L, layer.cuff.from, layer.cuff.to),
          layer.width + layer.cuff.extra_width,
          k.detail,
        );
      return s;
    }
    case "legwear": {
      const L = limbs[layer.limb];
      const p = cut(L, 0, layer.length);
      const waist = layer.waist ?? DEFAULT_WAIST;
      let s = `<path d="${waist}" fill="${INK}" stroke="${INK}" stroke-width="${2 * LW}" stroke-linejoin="round"/>`;
      s += line(p, layer.width + 2 * LW, INK);
      s += `<path d="${waist}" fill="${k.color}"/>`;
      s += line(p, layer.width, k.color);
      if (layer.cuff)
        s += tube(
          cut(L, layer.cuff.from, layer.cuff.to),
          layer.width + layer.cuff.extra_width,
          k.detail,
        );
      return s;
    }
    case "foot": {
      const frag = layer.views[view];
      if (!frag) return "";
      const e = limbs[layer.limb][2];
      return `<g transform="translate(${fmt(e[0])} ${fmt(e[1])})">${fillTokens(frag, k)}</g>`;
    }
    case "bare_foot": {
      const e = limbs[layer.limb][2];
      return tube([e, [e[0] + 8, e[1] + 2]], 8, k.skin);
    }
    case "held_item": {
      const frag = layer.views[view];
      if (!frag) return "";
      const e = limbs[layer.limb][2];
      const [a1, a2] = pose[layer.limb];
      return `<g transform="translate(${fmt(e[0])} ${fmt(e[1])}) rotate(${fmt(90 - (a1 + a2))})">${fillTokens(frag, k)}</g>`;
    }
  }
}

/** Calcula os quatro membros para a pose. */
export function poseLimbs(cat: Catalog, ch: Character, pose: Pose): Limbs {
  const body = cat.bodies[ch.body] ?? cat.bodies.default;
  if (!body) throw new Error(`corpo desconhecido: "${ch.body}"`);
  const [a1, a2] = body.bones.arm;
  const [l1, l2] = body.bones.leg;
  return {
    arm_near: limb(SHOULDER, pose.arm_near[0], pose.arm_near[1], a1, a2),
    arm_far: limb(SHOULDER, pose.arm_far[0], pose.arm_far[1], a1, a2),
    leg_near: limb(HIP, pose.leg_near[0], pose.leg_near[1], l1, l2),
    leg_far: limb(HIP, pose.leg_far[0], pose.leg_far[1], l1, l2),
  };
}

/** Conteúdo de cada slot (só o miolo, sem o <g>). Útil para depuração e para a ferramenta web. */
export function renderSlots(
  cat: Catalog,
  ch: Character,
  pose: Pose,
  view: View = "side",
): Map<string, string> {
  const limbs = poseLimbs(cat, ch, pose);
  const parts = equippedParts(cat, ch);
  const tags = new Set(parts.flatMap((p) => p.asset.tags ?? []));
  const hidden = (list: readonly string[] | undefined): boolean => !!list?.some((t) => tags.has(t));
  const skin = ch.skin;
  const skinFar = dk(skin);

  const out = new Map<string, string>();
  const add = (slot: string, s: string): void => {
    if (s) out.set(slot, (out.get(slot) ?? "") + s);
  };

  // Corpo
  add("arm_far", tube(limbs.arm_far, ARM_W, skinFar));
  add("leg_far", tube(limbs.leg_far, LEG_W, skinFar));
  add(
    "torso",
    tube(NECK, 7, skin) +
      `<rect x="89" y="134" width="22" height="84" rx="10" fill="${skin}" stroke="${INK}" stroke-width="${LW}"/>`,
  );
  add("leg_near", tube(limbs.leg_near, LEG_W, skin));
  add("arm_near", tube(limbs.arm_near, ARM_W, skin));
  add(
    "head",
    `<circle cx="100" cy="76" r="44" fill="${skin}" stroke="${INK}" stroke-width="${LW}"/>`,
  );

  // Peças, na ordem das categorias e das camadas
  for (const p of parts) {
    if (hidden(p.asset.hidden_by)) continue;
    for (const layer of p.asset.layers) {
      if (hidden(layer.hidden_by)) continue;
      add(
        layer.slot,
        renderLayer(layer, view, slotColors(layer.slot, layer.type, p.color, skin), limbs, pose),
      );
    }
  }
  return out;
}

/** Personagem numa pose: sombra + grupo do corpo (sem o <svg> externo). */
export function renderCharacter(
  cat: Catalog,
  ch: Character,
  pose: Pose,
  view: View = "side",
  opts: RenderOptions = {},
): string {
  const slots = renderSlots(cat, ch, pose, view);
  const head = `rotate(${fmt(pose.tilt)} 100 120)`;
  let out = `<ellipse cx="100" cy="305" rx="${fmt(42 * pose.shadow)}" ry="${fmt(6 * pose.shadow)}" fill="#000" opacity=".12"/>`;
  out += `<g transform="rotate(${fmt(pose.lean)} 100 300) translate(0 ${fmt(pose.bob)})">`;
  for (const { slot, transform } of SLOTS) {
    const content = slots.get(slot);
    if (!content) continue;
    const id = opts.ids ? ` id="${slot}"` : "";
    const t =
      transform === "head"
        ? ` transform="${head}"`
        : transform === "face"
          ? ` transform="${head} ${FACE_T}"`
          : "";
    out += `<g${id}${t}>${content}</g>`;
  }
  return out + "</g>";
}

/** SVG isolado de um quadro, com a prancheta padrão. */
export function renderSvg(
  cat: Catalog,
  ch: Character,
  pose: Pose,
  view: View = "side",
  opts: RenderOptions = {},
): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -40 220 356" width="220" height="356">${renderCharacter(cat, ch, pose, view, opts)}</svg>`;
}

// ---------- folha de sprites (§8–9) ----------

export const MAX_TEXTURE = 16384;

export interface SheetOptions {
  /** Altura alvo da prancheta em px. */
  height: number;
  /** Ids das animações, na ordem das linhas. Padrão: todas da vista, em ordem alfabética. */
  animations?: string[];
  view?: View;
  ids?: boolean;
  /** Encaixa as poses na grade de pixels (modo pixel art, ver docs/PIXEL_ART.md). */
  snap?: boolean;
}

export interface SheetAnimationMeta {
  page: number;
  row: number;
  frames: number;
  fps: number;
  loop: boolean;
}

export interface SheetPage {
  svg: string;
  /** Tamanho em px depois de rasterizar com a escala `scale`. */
  size: [number, number];
}

export interface Sheet {
  scale: number;
  pages: SheetPage[];
  meta: {
    format: "palito.sheet/1";
    renderer: number;
    catalog_hash: string;
    cell: [number, number];
    origin: [number, number];
    pages: { size: [number, number] }[];
    animations: Record<string, SheetAnimationMeta>;
  };
}

function sheetSvg(
  cat: Catalog,
  ch: Character,
  anims: readonly Animation[],
  s: number,
  view: View,
  opts: RenderOptions,
  snap: boolean,
): SheetPage {
  const cw = Math.ceil(220 * s);
  const chh = Math.ceil(356 * s);
  const cols = Math.max(...anims.map(frameCount));
  const ux = cw / s;
  const uy = chh / s;
  const W = cols * ux;
  const H = anims.length * uy;
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -40 ${fmt(W)} ${fmt(H)}" width="${fmt(W)}" height="${fmt(H)}">`;
  anims.forEach((anim, row) => {
    for (let i = 0; i < frameCount(anim); i++) {
      const pose = sampleFrame(anim, i);
      const body = renderCharacter(cat, ch, snap ? snapPose(pose, 356 * s) : pose, view, opts);
      out += `<g transform="translate(${fmt(i * ux)} ${fmt(row * uy)})">${body}</g>`;
    }
  });
  return { svg: out + "</svg>", size: [cols * cw, anims.length * chh] };
}

/** Folha com uma linha por animação. Divide em páginas (uma por animação) acima de 16384 px. */
export function renderSheet(cat: Catalog, ch: Character, opts: SheetOptions): Sheet {
  const view = opts.view ?? "side";
  const all = cat.animations[view] ?? {};
  const ids = opts.animations ?? Object.keys(all).sort();
  const anims = ids.map((id) => {
    const a = all[id];
    if (!a) throw new Error(`animação desconhecida: "${id}" (vista ${view})`);
    return a;
  });
  if (!anims.length) throw new Error("nenhuma animação para a folha");
  const s = opts.height / 356;
  const cw = Math.ceil(220 * s);
  const chh = Math.ceil(356 * s);
  const cols = Math.max(...anims.map(frameCount));
  const paged = cols * cw > MAX_TEXTURE || anims.length * chh > MAX_TEXTURE;
  const groups = paged ? anims.map((a) => [a]) : [anims];
  const ropts = { ids: opts.ids ?? false };
  const pages = groups.map((g) => sheetSvg(cat, ch, g, s, view, ropts, opts.snap ?? false));
  const animations: Record<string, SheetAnimationMeta> = {};
  anims.forEach((a, i) => {
    animations[a.id] = {
      page: paged ? i : 0,
      row: paged ? 0 : i,
      frames: frameCount(a),
      fps: fps(a),
      loop: a.loop,
    };
  });
  return {
    scale: s,
    pages,
    meta: {
      format: "palito.sheet/1",
      renderer: RENDERER_VERSION,
      catalog_hash: cat.hash,
      cell: [cw, chh],
      origin: [(ORIGIN[0] + 10) * s, (ORIGIN[1] + 40) * s],
      pages: pages.map((p) => ({ size: p.size })),
      animations,
    },
  };
}
