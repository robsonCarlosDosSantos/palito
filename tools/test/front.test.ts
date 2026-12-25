// Vista frontal: toda peça precisa aparecer, com arte própria ou com a lateral.
import { FRONT_SLOTS, renderSlots, renderSvg, sampleFrame, SLOTS } from "@palito/core";
import type { Character } from "@palito/core";
import { describe, expect, it } from "vitest";
import { cat } from "./board.ts";

const rest = sampleFrame(cat.animations.front!.idle!, 0);
const base: Character = {
  format: "palito.character/1",
  body: "default",
  skin: "#ffffff",
  parts: { face: { id: "neutral" }, shoes: { id: "barefoot" } },
};

describe("vista frontal", () => {
  it("tem os mesmos slots da lateral, em outra ordem", () => {
    const ids = (l: readonly { slot: string }[]): string[] => l.map((s) => s.slot).sort();
    expect(ids(FRONT_SLOTS)).toEqual(ids(SLOTS));
  });

  it("tem as animações de diálogo", () => {
    expect(Object.keys(cat.animations.front!).sort()).toEqual(["cheer", "idle", "talk", "wave"]);
  });

  it.each(Object.keys(cat.assets))("%s desenha alguma coisa de frente", (id) => {
    const { category } = cat.assets[id]!;
    const parts =
      category === "accessory"
        ? { ...base.parts, accessories: [{ id }] }
        : { ...base.parts, [category]: { id } };
    const without = { ...base, parts: { ...base.parts, [category]: undefined } } as Character;
    const plain = renderSvg(cat, without, rest, "front");
    expect(renderSvg(cat, { ...base, parts }, rest, "front")).not.toBe(plain);
  });

  it("não escurece o braço e a perna do outro lado", () => {
    const slots = renderSlots(cat, { ...base, skin: "#d9a27a" }, rest, "front");
    expect(slots.get("arm_far")).toContain("#d9a27a");
    expect(slots.get("leg_far")).toContain("#d9a27a");
  });
});
