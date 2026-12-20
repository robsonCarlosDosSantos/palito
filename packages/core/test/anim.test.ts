import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { interpolate, resolveKeys, sample, sampleFrame } from "../src/anim.ts";
import type { Animation, AnimationKey } from "../src/types.ts";

const walk = JSON.parse(
  readFileSync(new URL("../../../assets/src/animations/side/walk.json", import.meta.url), "utf8"),
) as Animation;

const keys: AnimationKey[] = [
  { t: 0, bob: 0, arm_near: [0, 0], arm_far: [0, 0], leg_near: [0, 0], leg_far: [0, 0] },
  { t: 0.25, bob: 10 },
  { t: 0.5, bob: 0 },
  { t: 0.75, bob: -10 },
];

describe("resolveKeys", () => {
  it("herda campos omitidos e usa padrões na primeira", () => {
    const r = resolveKeys([
      { t: 0, arm_near: [1, 2], arm_far: [0, 0], leg_near: [0, 0], leg_far: [0, 0] },
      { t: 0.5, bob: 3 },
    ]);
    expect(r[0]!.pose.shadow).toBe(1);
    expect(r[1]!.pose.arm_near).toEqual([1, 2]);
    expect(r[1]!.pose.bob).toBe(3);
  });
});

describe("interpolate", () => {
  it("smooth com loop passa exatamente pelas chaves", () => {
    for (const k of walk.keys) {
      const p = sample(walk, k.t);
      expect(p.bob).toBe(k.bob);
      expect(p.arm_near).toEqual(k.arm_near);
      expect(p.leg_far).toEqual(k.leg_far);
    }
  });

  it("smooth com loop é contínuo na volta (t → 1 tende a t = 0)", () => {
    const a = sample(walk, 0.99999).bob;
    expect(a).toBeCloseTo(walk.keys[0]!.bob!, 3);
  });

  it("linear", () => {
    expect(interpolate(keys, 0.125, "linear", true).bob).toBeCloseTo(5);
    expect(interpolate(keys, 0.875, "linear", true).bob).toBeCloseTo(-5); // volta: -10 → 0
  });

  it("step", () => {
    expect(interpolate(keys, 0.3, "step", true).bob).toBe(10);
    expect(interpolate(keys, 0.24, "step", true).bob).toBe(0);
  });

  it("sem loop prende nas pontas", () => {
    expect(interpolate(keys, 0.9, "smooth", false).bob).toBe(-10);
    expect(interpolate(keys, 0.875, "linear", false).bob).toBe(-10);
  });

  it("sem loop, smooth repete a primeira e a última chave nas pontas", () => {
    // Segmento 0→1 com p0 = p1 = 0 (primeira repetida), p2 = 10, p3 = 0, u = 0.5:
    // 0.5 * (2·0 + 10·0.5 + 40·0.25 − 30·0.125) = 5.625
    expect(interpolate(keys, 0.125, "smooth", false).bob).toBeCloseTo(5.625, 9);
  });

  it("sampleFrame usa t = i / frames", () => {
    expect(sampleFrame(walk, 2)).toEqual(sample(walk, 0.25));
  });
});
