// Tipos dos dados do Palito. Espelham schemas/*.schema.json.

export type Angles = [number, number];
export type LimbName = "arm_near" | "arm_far" | "leg_near" | "leg_far";
export type View = "side" | "front";
export type Category = "hair" | "hat" | "face" | "top" | "bottom" | "shoes" | "accessory";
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
}

export interface AnimationKey extends Partial<Pose> {
  t: number;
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
  keys: AnimationKey[];
}

export interface Cuff {
  from: number;
  to: number;
  extra_width: number;
}

interface LayerCommon {
  slot: string;
  hidden_by?: string[];
}

export type Layer =
  | (LayerCommon & { type: "svg"; views: Partial<Record<View, string>> })
  | (LayerCommon & { type: "sleeve"; limb: LimbName; length: number; width: number; cuff?: Cuff })
  | (LayerCommon & {
      type: "legwear";
      limb: LimbName;
      length: number;
      width: number;
      cuff?: Cuff;
      waist?: string;
    })
  | (LayerCommon & { type: "foot"; limb: LimbName; views: Partial<Record<View, string>> })
  | (LayerCommon & { type: "bare_foot"; limb: LimbName });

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
  bones: { arm: Angles; leg: Angles; [k: string]: Angles };
}

export interface Credit {
  asset: string;
  file: string;
  authors: string[];
  licenses: string[];
  urls?: string[];
  notes?: string;
}

export interface Catalog {
  format: "palito.catalog/1";
  version: string;
  hash: string;
  renderer: number;
  bodies: Record<string, Body>;
  palettes: Record<string, string[]>;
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
    hair?: CharacterPart | null;
    hat?: CharacterPart | null;
    face: CharacterPart;
    top?: CharacterPart | null;
    bottom?: CharacterPart | null;
    shoes: CharacterPart;
    accessories?: CharacterPart[];
  };
}
