// Tipos dos dados do Palito. Espelham schemas/*.schema.json.

export type Angles = [number, number];
export type LimbName = "arm_near" | "arm_far" | "leg_near" | "leg_far";
/** "side" é a do jogo; "front", a de diálogos e cutscenes. */
export type View = "side" | "front";
export type Category =
  "species" | "hair" | "hat" | "face" | "top" | "bottom" | "shoes" | "item" | "accessory";
export type Interpolation = "linear" | "smooth" | "step";

export interface Pose {
  bob: number;
  tilt: number;
  lean: number;
  shadow: number;
  arm_near: Angles;
  arm_far: Angles;
  leg_near: Angles;
  leg_far: Angles;
  /** Ângulo de cada segmento das camadas `chain` (capa, cabelo solto): 0 = para baixo, + = para trás. */
  sway?: [number, number, number];
}

export interface AnimationKey extends Partial<Omit<Pose, "sway">> {
  t: number;
}

/** Vento da animação: como a capa e o cabelo solto balançam. */
export interface Sway {
  /** Inclinação média, em graus: 0 = para baixo, + = para trás. */
  angle: number;
  /** Oscilação da ponta, em graus. */
  swing: number;
  /** Quanto cada segmento inclina além do anterior. Padrão: 0. */
  curl?: number;
  /** Oscilações por volta da animação. Padrão: 1. */
  cycles?: number;
}

export interface Animation {
  format: "palito.animation/1";
  id: string;
  view: View;
  name_pt?: string;
  loop: boolean;
  duration: number;
  frames?: number;
  interpolation: Interpolation;
  sway?: Sway;
  keys: AnimationKey[];
}

export interface Cuff {
  from: number;
  to: number;
  extra_width: number;
}

/** Pano ou mecha solta, na pose parada: preso em `root` e caindo para baixo. */
export interface ChainShape {
  root: [number, number];
  /** Comprimento de cada um dos 2 ou 3 segmentos. */
  lengths: number[];
  /** Largura em cada junta: uma a mais que os segmentos. */
  widths: number[];
}

interface LayerCommon {
  slot: string;
  hidden_by?: string[];
}

/** Versões de um desenho preso ao tronco, por corpo (o build gera): vista, "low" ou "waist" → texto. */
export type Fits = Record<string, Partial<Record<View | "low" | "waist", string>>>;

export type Layer =
  | (LayerCommon & { type: "svg"; views: Partial<Record<View | "low", string>>; fits?: Fits })
  | (LayerCommon & { type: "sleeve"; limb: LimbName; length: number; width: number; cuff?: Cuff })
  | (LayerCommon & {
      type: "legwear";
      limb: LimbName;
      length: number;
      width: number;
      cuff?: Cuff;
      waist?: string;
      fits?: Fits;
    })
  | (LayerCommon & { type: "foot"; limb: LimbName; views: Partial<Record<View, string>> })
  | (LayerCommon & { type: "bare_foot"; limb: LimbName })
  | (LayerCommon & {
      type: "chain";
      /** Quanto do balanço da animação a camada segue. Padrão: 1. */
      flex?: number;
      shape: Partial<Record<View, ChainShape>>;
    })
  | (LayerCommon & { type: "held_item"; limb: LimbName; views: Partial<Record<View, string>> });

export interface CatalogAsset {
  category: Category;
  name?: Record<string, string>;
  colorable: boolean;
  default_color?: string;
  tags?: string[];
  hidden_by?: string[];
  excludes_tags?: string[];
  aliases?: string[];
  layers: Layer[];
}

export interface Body {
  id?: string;
  name?: Record<string, string>;
  bones: { arm: Angles; leg: Angles; [k: string]: Angles };
  /** Altura (y) do quadril. Padrão: 212. */
  hip?: number;
  /** Escala do tronco [x, y] a partir do quadril. Padrão: [1, 1]. */
  torso?: [number, number];
  /** Quanto a cabeça desce além do tronco (pescoço mais curto). Padrão: 0. */
  head?: number;
  /** Quanto os braços e as pernas (com a roupa) são mais grossos: [braço, perna]. Padrão: [0, 0]. */
  limb_width?: [number, number];
  /** Escala da sombra. Padrão: 1. */
  shadow?: number;
}

export interface Credit {
  asset: string;
  file: string;
  authors: string[];
  licenses: string[];
  urls?: string[];
  notes?: string;
}

/** O que um conjunto de cores pinta; pele, tipo, cabelo e rosto ficam como estão. */
export type ColorSetCategory = "hat" | "top" | "bottom" | "shoes" | "item" | "accessory";

export interface ColorSet {
  name: Record<string, string>;
  colors: Record<ColorSetCategory, string>;
}

export interface Catalog {
  format: "palito.catalog/1";
  version: string;
  hash: string;
  renderer: number;
  bodies: Record<string, Body>;
  palettes: Record<string, string[]>;
  /** Conjuntos de cores prontos, na ordem das telas. */
  color_sets?: Record<string, ColorSet>;
  slots?: string[];
  assets: Record<string, CatalogAsset>;
  animations: Partial<Record<View, Record<string, Animation>>>;
  credits: Credit[];
}

export interface CharacterPart {
  id: string;
  color?: string;
}

export interface Character {
  format: "palito.character/1";
  name?: string;
  body: string;
  skin: string;
  parts: {
    /** Tipo de personagem: cabeça, orelhas, rabo. Ausente = pessoa. */
    species?: CharacterPart | null;
    hair?: CharacterPart | null;
    hat?: CharacterPart | null;
    face: CharacterPart;
    top?: CharacterPart | null;
    bottom?: CharacterPart | null;
    shoes: CharacterPart;
    /** Item na mão. Ausente = mãos livres. */
    item?: CharacterPart | null;
    accessories?: CharacterPart[];
  };
}

// Objetos de cenário (docs/PROPS.md)

/** prop.json: só o tipo e a semente. */
export interface Prop {
  format: "palito.prop/1";
  kind: string;
  seed: number;
  /** Luzes acesas (poste, farol, vitrine). Ausente = apagadas. */
  lit?: boolean;
}

// Cenários (docs/STAGES.md)

export interface StageTime {
  name: Record<string, string>;
  /** Faixas do céu, de cima para baixo. */
  sky: [string, string, string];
  /** Sol, ou lua à noite. */
  sun: string;
  cloud: string;
  far: string;
  mid: string[];
  lit: string;
  lit_chance: number;
  ground: string;
  tree: string;
  /** Só na cidade. */
  window?: string;
  lamp?: string;
  /** Só na floresta. */
  trunk?: string;
  path?: string;
  flowers?: string[];
}

export interface StageTheme {
  format: "palito.stage_theme/1";
  id: string;
  name: Record<string, string>;
  /** Qual desenho o gerador usa. */
  style: "city" | "forest";
  times: Record<string, StageTime>;
}

/** assets/dist/stages.json: todos os temas, gerado por build:catalog. */
export interface StageCatalog {
  format: "palito.stages/1";
  hash: string;
  themes: Record<string, StageTheme>;
}

/** stage.json: só escolhas, como o character.json. */
export interface Stage {
  format: "palito.stage/1";
  name?: string;
  theme: string;
  time: string;
  seed: number;
}

// Criaturas (docs/CREATURES.md)

/** creature.json: só o tipo e a semente. */
export interface Creature {
  format: "palito.creature/1";
  kind: string;
  seed: number;
}
