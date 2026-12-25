// Gera tools/templates/<categoria>/: def.json + SVGs com o corpo-fantasma (<g id="guide">) e um
// desenho de exemplo em <g id="art">. O fantasma é desenhado pelo próprio core (pose 0 de idle),
// então acompanha o renderizador. Rode de novo se o corpo mudar: npm run templates
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderSlots, sampleFrame, type Catalog, type Character } from "@palito/core";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
export const TEMPLATES = join(ROOT, "tools/templates");

const GHOST = "#9fb4d0";
const GUIDE_LINE = "#e8443a";
const ARTBOARD = `viewBox="-10 -40 220 356" width="220" height="356"`;
const FOOT_BOX = `viewBox="-20 -30 50 50" width="200" height="200"`;
const ITEM_BOX = `viewBox="-30 -80 110 110" width="330" height="330"`;
const S = `stroke="{{ink}}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;

function ghostBody(cat: Catalog): string {
  const ch = {
    format: "palito.character/1",
    body: "default",
    skin: GHOST,
    parts: { face: null, shoes: null, accessories: [] },
  } as unknown as Character;
  const idle = cat.animations.side?.idle;
  if (!idle) throw new Error("o catálogo precisa da animação idle");
  const slots = renderSlots(cat, ch, sampleFrame(idle, 0));
  return ["arm_far", "leg_far", "torso", "leg_near", "arm_near", "head"]
    .map((s) => slots.get(s) ?? "")
    .join("");
}

/** Linhas de referência: topo da cabeça (32), olhos (80), pés (296) e o centro x = 100. */
const REF_LINES =
  `<path d="M-10 32 H210 M-10 80 H210 M-10 296 H210" fill="none" stroke="${GUIDE_LINE}" stroke-width="1" stroke-dasharray="4 4"/>` +
  `<path d="M100 -40 V316" fill="none" stroke="${GUIDE_LINE}" stroke-width="1" stroke-dasharray="2 6"/>`;

function svgFile(guide: string, art: string, box = ARTBOARD): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" ${box}>
  <!-- Guia: o build descarta este grupo. Pode apagar, travar ou esconder no editor. -->
  <g id="guide" opacity=".45">
    ${guide}
  </g>
  <!-- Desenhe aqui. Só este grupo vai para o catálogo. Troque o exemplo pelo seu desenho. -->
  <g id="art">
${art
  .trim()
  .split("\n")
  .map((l) => "    " + l.trim())
  .join("\n")}
  </g>
</svg>
`;
}

interface Template {
  category: string;
  id: string;
  name: [string, string];
  colorable: boolean;
  defaultColor?: string;
  layers: Record<string, unknown>[];
  files: Record<string, string>;
  extra?: Record<string, unknown>;
}

function templates(cat: Catalog): Template[] {
  const body = ghostBody(cat) + REF_LINES;
  // Rosto, bochecha e óculos: desenhados DE FRENTE, centrados em x = 100 (o renderizador comprime para o perfil).
  const frontHead =
    `<circle cx="100" cy="76" r="44" fill="${GHOST}" stroke="{{ink}}" stroke-width="4"/>` +
    `<path d="M-10 32 H210 M-10 80 H210 M-10 70 H210" fill="none" stroke="${GUIDE_LINE}" stroke-width="1" stroke-dasharray="4 4"/>` +
    `<path d="M100 -40 V316" fill="none" stroke="${GUIDE_LINE}" stroke-width="1" stroke-dasharray="2 6"/>`;
  // Pé: origem no tornozelo (0, 0), ponta para +x, sola em y ≈ +10.
  const footGuide =
    `<path d="M-2 -30 L0 0" fill="none" stroke="{{ink}}" stroke-width="12" stroke-linecap="round"/>` +
    `<path d="M-2 -30 L0 0" fill="none" stroke="${GHOST}" stroke-width="8" stroke-linecap="round"/>` +
    `<path d="M0 0 L8 2" fill="none" stroke="{{ink}}" stroke-width="12" stroke-linecap="round"/>` +
    `<path d="M0 0 L8 2" fill="none" stroke="${GHOST}" stroke-width="8" stroke-linecap="round"/>` +
    `<path d="M-20 10 H30" fill="none" stroke="${GUIDE_LINE}" stroke-width=".5" stroke-dasharray="2 2"/>` +
    `<path d="M0 -30 V20 M-20 0 H30" fill="none" stroke="${GUIDE_LINE}" stroke-width=".3" stroke-dasharray="1 2"/>`;

  // Item: origem no punho (0, 0), +x ao longo do antebraço. A mão cobre o cabo.
  const itemGuide =
    `<path d="M-32 0 H0" fill="none" stroke="{{ink}}" stroke-width="15" stroke-linecap="round"/>` +
    `<path d="M-32 0 H0" fill="none" stroke="${GHOST}" stroke-width="7" stroke-linecap="round"/>` +
    `<path d="M-30 0 H80 M0 -80 V30" fill="none" stroke="${GUIDE_LINE}" stroke-width=".5" stroke-dasharray="2 2"/>`;

  return [
    {
      category: "species",
      id: "new_species",
      name: ["Novo tipo", "New kind"],
      colorable: true,
      defaultColor: "#f7a8b8",
      layers: [
        {
          slot: "hair_back",
          type: "svg",
          hidden_by: ["covers_head"],
          views: { side: "side_ears.svg" },
        },
        { slot: "hood_back", type: "svg", views: { side: "side_tail.svg" } },
      ],
      files: {
        "side_ears.svg": svgFile(
          body,
          `<circle cx="66" cy="38" r="18" fill="{{skin}}" ${S}/>
           <circle cx="66" cy="38" r="8" fill="{{color}}"/>
           <circle cx="134" cy="38" r="18" fill="{{skin}}" ${S}/>
           <circle cx="134" cy="38" r="8" fill="{{color}}"/>`,
        ),
        "side_tail.svg": svgFile(body, `<circle cx="78" cy="204" r="12" fill="{{skin}}" ${S}/>`),
      },
    },
    {
      category: "hair",
      id: "new_hair",
      name: ["Novo cabelo", "New hair"],
      colorable: true,
      defaultColor: "#6b4430",
      layers: [
        { slot: "hair_back", type: "svg", views: { side: "side_back.svg" } },
        { slot: "hair_front", type: "svg", views: { side: "side.svg" } },
      ],
      files: {
        "side.svg": svgFile(
          body,
          `<path d="M54 74 C48 20 150 14 146 64 Q124 44 100 50 Q76 54 64 76 Q58 78 54 74 Z" fill="{{color}}" ${S}/>`,
        ),
        "side_back.svg": svgFile(
          body,
          `<path d="M60 52 Q36 100 52 140 L82 134 Q66 100 76 60 Z" fill="{{color}}" ${S}/>`,
        ),
      },
    },
    {
      category: "hat",
      id: "new_hat",
      name: ["Novo chapéu", "New hat"],
      colorable: true,
      defaultColor: "#2f8f9d",
      extra: { tags: ["covers_top"] },
      layers: [{ slot: "hat", type: "svg", views: { side: "side.svg" } }],
      files: {
        "side.svg": svgFile(
          body,
          `<path d="M56 60 C56 14 144 14 144 60 Z" fill="{{color}}" ${S}/>
           <rect x="52" y="54" width="96" height="14" rx="6" fill="{{detail}}" ${S}/>`,
        ),
      },
    },
    {
      category: "face",
      id: "new_face",
      name: ["Novo rosto", "New face"],
      colorable: false,
      layers: [{ slot: "face", type: "svg", views: { side: "side.svg" } }],
      files: {
        "side.svg": svgFile(
          frontHead,
          `<ellipse cx="84" cy="80" rx="4.5" ry="6.5" fill="{{ink}}"/>
           <ellipse cx="116" cy="80" rx="4.5" ry="6.5" fill="{{ink}}"/>
           <path d="M88 100 Q100 106 112 100" fill="none" stroke="{{ink}}" stroke-width="3.5" stroke-linecap="round"/>`,
        ),
      },
    },
    {
      category: "top",
      id: "new_top",
      name: ["Nova blusa", "New top"],
      colorable: true,
      defaultColor: "#4cb86a",
      layers: [
        { slot: "arm_far_garment", type: "sleeve", limb: "arm_far", length: 0.58, width: 17 },
        { slot: "top", type: "svg", views: { side: "side.svg" } },
        { slot: "arm_near_garment", type: "sleeve", limb: "arm_near", length: 0.58, width: 17 },
      ],
      files: {
        "side.svg": svgFile(
          body,
          `<path d="M88 134 H112 Q120 134 120 144 V214 H80 V144 Q80 134 88 134 Z" fill="{{color}}" ${S}/>
           <path d="M92 136 Q100 146 108 136" fill="none" stroke="{{ink}}" stroke-width="3" stroke-linecap="round"/>`,
        ),
      },
    },
    {
      category: "bottom",
      id: "new_bottom",
      name: ["Nova calça", "New bottom"],
      colorable: true,
      defaultColor: "#3f6fa8",
      layers: [
        { slot: "leg_far_garment", type: "sleeve", limb: "leg_far", length: 1.2, width: 15 },
        { slot: "bottom", type: "legwear", limb: "leg_near", length: 1.2, width: 15 },
      ],
      files: {},
    },
    {
      category: "shoes",
      id: "new_shoes",
      name: ["Novo sapato", "New shoes"],
      colorable: true,
      defaultColor: "#8a5a3b",
      layers: [
        { slot: "shoe_far", type: "foot", limb: "leg_far", views: { side: "side.svg" } },
        { slot: "shoe_near", type: "foot", limb: "leg_near", views: { side: "side.svg" } },
      ],
      files: {
        "side.svg": svgFile(
          footGuide,
          `<path d="M-9 -4 Q-9 -9 -2 -9 Q8 -9 12 -2 Q18 0 18 6 L18 8 L-10 8 Z" fill="{{color}}" ${S}/>
           <path d="M-11 6 L19 6 Q20 11 15 11 L-8 11 Q-12 10 -11 6 Z" fill="{{detail}}" ${S}/>`,
          FOOT_BOX,
        ),
      },
    },
    {
      category: "item",
      id: "new_item",
      name: ["Novo item", "New item"],
      colorable: true,
      defaultColor: "#e8443a",
      layers: [
        { slot: "held_item", type: "held_item", limb: "arm_near", views: { side: "side.svg" } },
      ],
      files: {
        "side.svg": svgFile(
          itemGuide,
          `<path d="M0 14 V-50" fill="none" stroke="{{ink}}" stroke-width="11" stroke-linecap="round"/>
           <path d="M0 14 V-50" fill="none" stroke="{{detail}}" stroke-width="4" stroke-linecap="round"/>
           <circle cx="0" cy="-48" r="13" fill="{{color}}" ${S}/>`,
          ITEM_BOX,
        ),
      },
    },
    {
      category: "accessory",
      id: "new_accessory",
      name: ["Novo acessório", "New accessory"],
      colorable: true,
      defaultColor: "#e85d9e",
      layers: [{ slot: "body_accessory", type: "svg", views: { side: "side.svg" } }],
      files: {
        "side.svg": svgFile(
          body,
          `<path d="M90 138 L112 206" fill="none" stroke="{{ink}}" stroke-width="7" stroke-linecap="round"/>
           <path d="M90 138 L112 206" fill="none" stroke="{{detail}}" stroke-width="3" stroke-linecap="round"/>
           <rect x="102" y="196" width="26" height="22" rx="5" fill="{{color}}" ${S}/>`,
        ),
      },
    },
  ];
}

function defJson(t: Template): string {
  const credited = Object.keys(t.files).length ? Object.keys(t.files) : ["def.json"];
  const def = {
    id: t.id,
    category: t.category,
    name: { "pt-BR": t.name[0], en: t.name[1] },
    colorable: t.colorable,
    ...(t.defaultColor ? { default_color: t.defaultColor } : {}),
    ...t.extra,
    layers: t.layers,
    credits: credited.map((file) => ({
      file,
      authors: ["Seu nome"],
      licenses: ["CC-BY-4.0"],
      urls: ["https://github.com/seu-usuario"],
    })),
  };
  return JSON.stringify(def, null, 1) + "\n";
}

export function makeTemplates(cat: Catalog): Map<string, string> {
  const files = new Map<string, string>();
  for (const t of templates(cat)) {
    files.set(`${t.category}/def.json`, defJson(t));
    for (const [name, text] of Object.entries(t.files)) files.set(`${t.category}/${name}`, text);
  }
  return files;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const cat = JSON.parse(readFileSync(join(ROOT, "assets/dist/catalog.json"), "utf8")) as Catalog;
  for (const c of ["species", "hair", "hat", "face", "top", "bottom", "shoes", "item", "accessory"])
    rmSync(join(TEMPLATES, c), { recursive: true, force: true });
  const files = makeTemplates(cat);
  for (const [rel, text] of files) {
    mkdirSync(join(TEMPLATES, rel, ".."), { recursive: true });
    writeFileSync(join(TEMPLATES, rel), text);
  }
  console.log(`templates: ${files.size} arquivo(s) em tools/templates/`);
}
