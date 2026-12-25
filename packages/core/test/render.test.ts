import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderCharacter, renderSheet, renderSlots, SLOTS } from "../src/render.ts";
import { sampleFrame } from "../src/anim.ts";
import { det } from "../src/math.ts";
import type { Catalog, Character, Pose } from "../src/types.ts";

// Catálogo mínimo, montado à mão, para não depender do build.
const walk = JSON.parse(
  readFileSync(new URL("../../../assets/src/animations/side/walk.json", import.meta.url), "utf8"),
);
const cat: Catalog = {
  format: "palito.catalog/1",
  version: "0.0.0",
  hash: "sha256-" + "0".repeat(64),
  renderer: 1,
  bodies: { default: { bones: { arm: [34, 32], leg: [40, 42] } } },
  palettes: { skin: ["#ffffff"], general: ["#1d1d22"] },
  assets: {
    spiky: {
      category: "hair",
      colorable: true,
      default_color: "#1d1d22",
      layers: [
        {
          slot: "hair_front",
          type: "svg",
          hidden_by: ["covers_top"],
          views: { side: '<path d="M0.0 0.0" stroke="{{color}}"/>' },
        },
      ],
    },
    cap: {
      category: "hat",
      colorable: true,
      default_color: "#e8443a",
      tags: ["covers_top"],
      layers: [
        {
          slot: "hat",
          type: "svg",
          views: { side: '<circle r="1.0" fill="{{color}}" stroke="{{detail}}"/>' },
        },
      ],
    },
    smirk: {
      category: "face",
      colorable: false,
      layers: [{ slot: "face", type: "svg", views: { side: '<circle r="2.0" fill="{{ink}}"/>' } }],
    },
    tee: {
      category: "top",
      colorable: true,
      default_color: "#4f7fb5",
      aliases: ["camiseta"],
      layers: [
        { slot: "arm_far_garment", type: "sleeve", limb: "arm_far", length: 0.58, width: 17 },
        { slot: "top", type: "svg", views: { side: '<rect fill="{{color}}"/>' } },
      ],
    },
    sneakers: {
      category: "shoes",
      colorable: true,
      default_color: "#ffffff",
      layers: [
        {
          slot: "shoe_far",
          type: "foot",
          limb: "leg_far",
          views: { side: '<path d="M0.0 0.0" fill="{{color}}" stroke="{{light}}"/>' },
        },
        {
          slot: "shoe_near",
          type: "foot",
          limb: "leg_near",
          views: { side: '<path d="M0.0 0.0" fill="{{color}}" stroke="{{light}}"/>' },
        },
      ],
    },
    barefoot: {
      category: "shoes",
      colorable: false,
      layers: [{ slot: "shoe_near", type: "bare_foot", limb: "leg_near" }],
    },
  },
  animations: { side: { walk } },
  credits: [],
};
const ch: Character = {
  format: "palito.character/1",
  body: "default",
  skin: "#ffffff",
  parts: {
    hair: { id: "spiky", color: "#e8443a" },
    face: { id: "smirk" },
    top: { id: "camiseta" },
    shoes: { id: "sneakers", color: "#ffffff" },
  },
};
const rest: Pose = {
  bob: 0,
  tilt: 0,
  lean: 0,
  shadow: 1,
  arm_near: [0, 0],
  arm_far: [0, 0],
  leg_near: [0, 0],
  leg_far: [0, 0],
};

describe("renderCharacter", () => {
  it("desenha os slots em ordem de z, com ids opcionais", () => {
    const svg = renderCharacter(cat, ch, rest, "side", { ids: true });
    const ids = [...svg.matchAll(/<g id="([a-z_]+)"/g)].map((m) => m[1]);
    const order = SLOTS.map((s) => s.slot).filter((s) => ids.includes(s));
    expect(ids).toEqual(order);
    expect(renderCharacter(cat, ch, rest)).not.toContain(' id="');
  });

  it("omite slots vazios", () => {
    expect(renderCharacter(cat, ch, rest, "side", { ids: true })).not.toContain('id="hat"');
  });

  it("aplica transform da cabeça e do rosto", () => {
    const svg = renderCharacter(cat, ch, { ...rest, tilt: 2.25 }, "side", { ids: true });
    expect(svg).toContain('<g id="hair_front" transform="rotate(2.3 100 120)">');
    expect(svg).toContain(
      '<g id="face" transform="rotate(2.3 100 120) translate(121 0) scale(.72 1) translate(-100 0)">',
    );
  });

  it("sombra e grupo do corpo", () => {
    const svg = renderCharacter(cat, ch, { ...rest, shadow: 0.5, lean: 8, bob: -1.25 });
    expect(
      svg.startsWith(
        '<ellipse cx="100" cy="305" rx="21.0" ry="3.0" fill="#000" opacity=".12"/><g transform="rotate(8.0 100 300) translate(0 -1.3)">',
      ),
    ).toBe(true);
  });

  it("hidden_by esconde a camada quando outra peça tem a tag", () => {
    expect(renderSlots(cat, ch, rest).has("hair_front")).toBe(true);
    const withCap = { ...ch, parts: { ...ch.parts, hat: { id: "cap" } } };
    const slots = renderSlots(cat, withCap, rest);
    expect(slots.has("hair_front")).toBe(false);
    expect(slots.get("hat")).toBe(`<circle r="1.0" fill="#e8443a" stroke="${det("#e8443a")}"/>`);
  });

  it("slots de trás usam dk(); sleeve usa dk(det()) e foot det(dk())", () => {
    const s = renderSlots(cat, ch, rest);
    expect(s.get("arm_far_garment")).toContain('stroke="#3f6691"'); // dk(#4f7fb5)
    expect(s.get("arm_far")).toContain('stroke="#cccccc"'); // dk(pele branca)
    expect(s.get("shoe_far")).toContain('fill="#cccccc" stroke="#ffffff"'); // light(dk(branco))
    expect(s.get("shoe_near")).toContain('fill="#ffffff" stroke="#e7e3da"');
    expect(s.get("shoe_near")).toContain('<g transform="translate(100.0 294.0)">');
  });

  it("held_item vai para a mão, gira com o antebraço e fica atrás do braço", () => {
    const items: Catalog = {
      ...cat,
      assets: {
        ...cat.assets,
        stick: {
          category: "item",
          colorable: true,
          default_color: "#e8443a",
          layers: [
            {
              slot: "held_item",
              type: "held_item",
              limb: "arm_near",
              views: { side: '<path d="M0 0" fill="{{color}}"/>' },
            },
          ],
        },
      },
    };
    const rest = sampleFrame(walk, 0);
    const pose: Pose = { ...rest, arm_near: [90, 0] };
    const held: Character = { ...ch, parts: { ...ch.parts, item: { id: "stick" } } };
    const slot = (p: Pose): string => renderSlots(items, held, p).get("held_item")!;
    expect(slot(pose)).toBe(
      '<g transform="translate(166.0 144.0) rotate(0.0)"><path d="M0 0" fill="#e8443a"/></g>',
    );
    expect(slot({ ...pose, arm_near: [30, 60] })).toContain("rotate(0.0)");
    expect(slot({ ...pose, arm_near: [0, 0] })).toContain("translate(100.0 210.0) rotate(90.0)");
    const order = SLOTS.map((s) => s.slot);
    expect(order.indexOf("held_item")).toBe(order.indexOf("arm_near") - 1);
    expect(renderSlots(items, ch, pose).has("held_item")).toBe(false);
  });

  it("bare_foot desenha o pezinho na cor da pele do slot", () => {
    const bare = { ...ch, parts: { ...ch.parts, shoes: { id: "barefoot" } } };
    expect(renderSlots(cat, bare, rest).get("shoe_near")).toContain(
      'points="100.0,294.0 108.0,296.0"',
    );
  });

  it("peça desconhecida gera erro claro", () => {
    expect(() =>
      renderSlots(cat, { ...ch, parts: { ...ch.parts, face: { id: "nope" } } }, rest),
    ).toThrow('peça desconhecida: "nope"');
  });
});

describe("renderSheet", () => {
  it("layout e metadados (§8–9)", () => {
    const sheet = renderSheet(cat, ch, { height: 178, animations: ["walk"] });
    expect(sheet.meta.cell).toEqual([110, 178]);
    expect(sheet.meta.origin).toEqual([55, 168]);
    expect(sheet.pages).toHaveLength(1);
    expect(sheet.pages[0]!.size).toEqual([880, 178]);
    expect(sheet.meta.animations.walk).toEqual({
      page: 0,
      row: 0,
      frames: 8,
      fps: 8 / 0.9,
      loop: true,
    });
    expect(sheet.pages[0]!.svg).toContain('viewBox="-10 -40 1760.0 356.0"');
    expect(sheet.pages[0]!.svg).toContain(renderCharacter(cat, ch, sampleFrame(walk, 3)));
  });

  it("divide em páginas acima de 16384 px", () => {
    const sheet = renderSheet(cat, ch, { height: 8000, animations: ["walk"] });
    expect(sheet.meta.animations.walk!.page).toBe(0);
    const two = renderSheet(
      { ...cat, animations: { side: { walk, w2: { ...walk, id: "w2" } } } },
      ch,
      { height: 8000 },
    );
    expect(two.pages).toHaveLength(2);
    // ordem padrão: alfabética (w2, walk)
    expect(two.meta.animations.w2).toMatchObject({ page: 0, row: 0 });
    expect(two.meta.animations.walk).toMatchObject({ page: 1, row: 0 });
  });
});
