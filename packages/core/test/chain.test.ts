import { describe, expect, it } from "vitest";
import { swayAngles } from "../src/anim.ts";
import { bodyShape } from "../src/body.ts";
import { renderChain } from "../src/chain.ts";
import type { Catalog, ChainShape } from "../src/types.ts";

const cape: ChainShape = { root: [100, 140], lengths: [30, 30], widths: [20, 30, 40] };
const bodies = {
  default: { bones: { arm: [34, 32], leg: [40, 42] } },
  child: { bones: { arm: [26, 24], leg: [26, 28] }, hip: 240, torso: [0.9, 0.78] },
} as unknown as Catalog["bodies"];
const shape = (body: string) => bodyShape({ bodies } as Catalog, { body });
/** Todos os pares x y do contorno. */
const outline = (svg: string): number[][] => {
  const n = svg
    .match(/ d="([^"]+)"/)![1]!
    .match(/-?\d+\.\d/g)!
    .map(Number);
  return n.flatMap((v, i) => (i % 2 ? [] : [[v, n[i + 1]!]]));
};

describe("swayAngles", () => {
  it("fecha o ciclo e atrasa cada segmento", () => {
    const sway = { angle: 20, swing: 10, cycles: 2 };
    const start = swayAngles(sway, 0);
    swayAngles(sway, 1).forEach((v, i) => expect(v).toBeCloseTo(start[i]!, 9));
    expect(start[0]).toBe(20);
    // o segundo segmento passa pela média 0,15 ciclo depois do primeiro
    expect(swayAngles(sway, 0.075)[1]).toBeCloseTo(20, 9);
  });

  it("curl inclina mais a ponta", () => {
    const a = swayAngles({ angle: 10, swing: 0, curl: 15 }, 0.3);
    expect(a).toEqual([10, 25, 40]);
  });
});

describe("renderChain", () => {
  it("sem balanço cai reta e simétrica", () => {
    const pts = outline(renderChain(cape, [0, 0, 0], 1, "#e8443a", "#aa0000", null));
    const xs = pts.map((p) => p[0]!);
    expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(200, 5);
    expect(Math.max(...pts.map((p) => p[1]!))).toBe(208); // 140 + 60 + barra
  });

  it("ângulo positivo vai para trás (esquerda), e flex 0 desliga", () => {
    const still = renderChain(cape, [0, 0, 0], 1, "#e8443a", "#aa0000", null);
    const blown = renderChain(cape, [40, 40, 40], 1, "#e8443a", "#aa0000", null);
    const minX = (s: string): number => Math.min(...outline(s).map((p) => p[0]!));
    expect(minX(blown)).toBeLessThan(minX(still) - 10);
    expect(renderChain(cape, [40, 40, 40], 0, "#e8443a", "#aa0000", null)).toBe(still);
  });

  it("na criança a capa encolhe e não chega ao chão", () => {
    const maxY = (b: string): number =>
      Math.max(
        ...outline(renderChain(cape, [0, 0, 0], 1, "#e8443a", "#aa0000", shape(b))).map(
          (p) => p[1]!,
        ),
      );
    expect(maxY("default")).toBe(208);
    expect(maxY("child")).toBeGreaterThan(208);
    expect(maxY("child")).toBeLessThan(296);
  });
});
