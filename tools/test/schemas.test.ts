import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createValidators } from "../schemas.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const readJson = (path: string): unknown => JSON.parse(readFileSync(root + path, "utf8"));
const v = createValidators();

describe("animation.schema.json", () => {
  const dir = "assets/src/animations/side/";
  const files = readdirSync(root + dir).filter((f) => f.endsWith(".json"));

  it("encontra as 13 animações laterais", () => {
    expect(files.sort()).toEqual(
      [
        "attack_sword",
        "crouch",
        "idle",
        "jump",
        "jump_fall",
        "jump_up",
        "land",
        "punch",
        "run",
        "shoot",
        "sweep",
        "walk",
        "wave",
      ].map((n) => `${n}.json`),
    );
  });

  it.each(files)("%s é válido", (file) => {
    expect(v.animation(readJson(dir + file)).errors).toEqual([]);
  });

  it("JSON inválido falha com mensagens legíveis", () => {
    const { valid, errors } = v.animation(readJson("tools/test/fixtures/invalid/animation.json"));
    expect(valid).toBe(false);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^id: formato inválido/),
        "duration: deveria ser do tipo number",
        expect.stringMatching(
          /^interpolation: valor não permitido; use um de: "linear", "smooth", "step"/,
        ),
        'keys[0]: falta o campo obrigatório "leg_far"',
        "keys[0].leg_near: deveria ter ao menos 2 item(ns)",
        "keys[1].t: deveria ser < 1",
        'keys[1]: campo desconhecido "knee"',
      ]),
    );
  });
});

describe("asset.schema.json", () => {
  const hoodie = {
    id: "hoodie",
    category: "top",
    name: { "pt-BR": "Moletom", en: "Hoodie" },
    colorable: true,
    default_color: "#6b5bd2",
    tags: ["long_sleeves"],
    layers: [
      { slot: "hood_back", type: "svg", views: { side: "side_hood.svg" } },
      {
        slot: "arm_far_garment",
        type: "sleeve",
        limb: "arm_far",
        length: 1.82,
        width: 15,
        cuff: { from: 1.7, to: 1.84, extra_width: 1 },
      },
      { slot: "top", type: "svg", views: { side: "side.svg" } },
    ],
    credits: [
      { file: "side.svg", authors: ["Autor"], licenses: ["CC-BY-4.0"], urls: [], notes: "" },
    ],
  };

  it("aceita a peça de exemplo da documentação", () => {
    expect(v.asset(hoodie).errors).toEqual([]);
  });

  it("exige créditos", () => {
    expect(v.asset({ ...hoodie, credits: [] }).errors).toEqual([
      "credits: deveria ter ao menos 1 item(ns)",
    ]);
  });

  it("exige default_color quando colorable", () => {
    const { default_color: _, ...rest } = hoodie;
    expect(v.asset(rest).errors).toEqual(['(raiz): falta o campo obrigatório "default_color"']);
  });

  it("recusa slot fora da categoria", () => {
    const bad = { ...hoodie, layers: [{ slot: "hat", type: "svg", views: { side: "side.svg" } }] };
    expect(v.asset(bad).errors).toEqual([
      expect.stringMatching(/^layers\[0\]\.slot: valor não permitido; use um de: "hood_back"/),
    ]);
  });

  it("recusa parâmetros de outro tipo de camada", () => {
    const bad = {
      ...hoodie,
      layers: [{ slot: "top", type: "svg", views: { side: "a.svg" }, width: 3 }],
    };
    expect(v.asset(bad).errors).toEqual(['layers[0]: nome de campo inválido "width"']);
  });

  it("legwear só no slot bottom", () => {
    const pants = {
      ...hoodie,
      category: "bottom",
      layers: [
        { slot: "leg_far_garment", type: "legwear", limb: "leg_far", length: 1.9, width: 15 },
      ],
    };
    expect(v.asset(pants).valid).toBe(false);
  });
});

describe("character.schema.json", () => {
  const leo = {
    format: "palito.character/1",
    name: "Léo",
    body: "default",
    skin: "#ffffff",
    parts: {
      hair: { id: "spiky", color: "#1d1d22" },
      hat: null,
      face: { id: "smirk" },
      top: { id: "tshirt", color: "#1d1d22" },
      bottom: { id: "shorts", color: "#4f7fb5" },
      shoes: { id: "sneakers", color: "#ffffff" },
      accessories: [{ id: "backpack", color: "#e8443a" }],
    },
  };

  it("aceita o exemplo de ARCHITECTURE.md", () => {
    expect(v.character(leo).errors).toEqual([]);
  });

  it("exige rosto e sapatos, e cor #rrggbb", () => {
    const { face: _, ...parts } = leo.parts;
    const errors = v.character({ ...leo, skin: "#FFF", parts }).errors;
    expect(errors).toEqual(
      expect.arrayContaining([
        'parts: falta o campo obrigatório "face"',
        expect.stringMatching(/^skin: formato inválido/),
      ]),
    );
  });
});

describe("catalog.schema.json", () => {
  const walk = readJson("assets/src/animations/side/walk.json");
  const catalog = {
    format: "palito.catalog/1",
    version: "0.1.0",
    hash: "sha256-" + "0".repeat(64),
    renderer: 1,
    bodies: { default: { bones: { arm: [34, 32], leg: [40, 42] } } },
    palettes: { skin: ["#ffffff"], general: ["#1d1d22"] },
    assets: {
      spiky: {
        category: "hair",
        colorable: true,
        default_color: "#1d1d22",
        tags: [],
        layers: [
          {
            slot: "hair_front",
            type: "svg",
            hidden_by: ["covers_top"],
            views: { side: '<path d="M0 0" stroke="{{ink}}"/>' },
          },
        ],
      },
    },
    animations: { side: { walk } },
    credits: [{ asset: "spiky", file: "side.svg", authors: ["Autor"], licenses: ["CC-BY-4.0"] }],
  };

  it("aceita um catálogo mínimo", () => {
    expect(v.catalog(catalog).errors).toEqual([]);
  });

  it("valida as animações embutidas", () => {
    const bad = {
      ...catalog,
      animations: { side: { walk: { ...(walk as object), duration: -1 } } },
    };
    expect(v.catalog(bad).errors).toEqual(["animations.side.walk.duration: deveria ser > 0"]);
  });
});
