import { describe, expect, it } from "vitest";
import { drawProp, PROP_KINDS, propProblems, propRng, renderProp } from "../src/prop.ts";
import type { Prop } from "../src/types.ts";

const prop = (kind: string, seed = 1, lit = false): Prop => ({
  format: "palito.prop/1",
  kind,
  seed,
  ...(lit ? { lit } : {}),
});
const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

describe("objetos de cenário", () => {
  it("valores fixos do sorteio (o GDScript tem que dar os mesmos)", () => {
    const state = (k: number, seed: number): number => propRng(k, seed).next() * 4294967296;
    expect([state(0, 1), state(0, 2), state(20, 4294967295)]).toEqual([
      2146381610, 197711085, 1975666100,
    ]);
  });

  it("a mesma semente gera o mesmo objeto; sementes vizinhas, objetos diferentes", () => {
    for (const { id } of PROP_KINDS) {
      expect(drawProp(prop(id, 7))).toEqual(drawProp(prop(id, 7)));
      const distinct = new Set(SEEDS.slice(0, 12).map((s) => drawProp(prop(id, s)).svg));
      expect(distinct.size, id).toBeGreaterThanOrEqual(8);
    }
  });

  it("só usa o SVG que o ThorVG entende, sem NaN", () => {
    for (const { id } of PROP_KINDS)
      for (const seed of SEEDS) {
        const { svg } = drawProp(prop(id, seed, seed % 2 === 0));
        expect(svg).not.toMatch(/NaN|undefined|Infinity|url\(|style=|class=|<g|<text/);
        expect(svg.replace(/<(rect|ellipse|path) [^<>]*\/>/g, ""), id).toBe("");
      }
  });

  it("a luz não muda o sorteio: a caixa de colisão é a mesma, e só três tipos mudam", () => {
    for (const { id, light } of PROP_KINDS) {
      const [off, on] = [drawProp(prop(id, 3)), drawProp(prop(id, 3, true))];
      expect(on.solid).toEqual(off.solid);
      expect(on.svg !== off.svg, id).toBe(light === true);
    }
  });

  it("a colisão fica dentro do desenho, apoiada no chão", () => {
    for (const { id } of PROP_KINDS)
      for (const seed of SEEDS) {
        const { box, solid } = drawProp(prop(id, seed));
        if (!solid) continue;
        const [x, y, w, h] = solid;
        expect(y + h).toBeCloseTo(0);
        expect(x).toBeGreaterThanOrEqual(box[0]);
        expect(x + w).toBeLessThanOrEqual(box[0] + box[2]);
        expect(y).toBeGreaterThanOrEqual(box[1]);
      }
  });

  it("renderProp: imagem de tamanho inteiro com o chão num pixel inteiro", () => {
    for (const scale of [1, 0.5393, 0.27, 0.25]) {
      const { svg, size, origin } = renderProp(prop("bench", 5), scale);
      const { box } = drawProp(prop("bench", 5));
      expect([...size, ...origin].every(Number.isInteger)).toBe(true);
      expect(origin[0]).toBeGreaterThanOrEqual(-box[0] * scale);
      expect(size[0]).toBeGreaterThanOrEqual(box[2] * scale);
      expect(size[1]).toBeGreaterThanOrEqual(box[3] * scale);
      expect(svg).toMatch(/^<svg xmlns="[^"]+" viewBox="-[\d.]+ -[\d.]+ [\d.]+ [\d.]+" width=/);
    }
  });

  it("recusa tipo desconhecido e semente inválida", () => {
    expect(propProblems(prop("crate"))).toEqual([]);
    expect(propProblems(prop("sofa"))).toHaveLength(1);
    expect(propProblems(prop("crate", -1))).toHaveLength(1);
    expect(propProblems(prop("crate", 1.5))).toHaveLength(1);
    expect(() => drawProp(prop("sofa"))).toThrow(/sofa/);
  });
});
