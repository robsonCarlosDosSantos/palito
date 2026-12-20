import { describe, expect, it } from "vitest";
import { cut, det, dk, fmt, limb, line, lum, num, shade, tube } from "../src/math.ts";

describe("fmt", () => {
  it.each([
    [1.25, "1.3"],
    [-1.25, "-1.3"],
    [-0.04, "0.0"],
    [3, "3.0"],
    [0, "0.0"],
    [-0, "0.0"],
    [12.349, "12.3"],
    [-3.45, "-3.5"],
  ])("fmt(%s) = %s", (v, s) => expect(fmt(v)).toBe(s));
});

describe("cores (valores do protótipo)", () => {
  it.each([
    ["#ffffff", "#ffffff", "#b3b3b3", "#d6d6d6", "#cccccc", "#ababab", "#ababab"],
    ["#1d1d22", "#616164", "#141418", "#4f4f53", "#17171b", "#4a4a4d", "#3f3f42"],
    ["#4f7fb5", "#84a5cb", "#37597f", "#769bc5", "#3f6691", "#6988a9", "#5e7c9e"],
  ])("%s", (c, up, down, d, k, detDk, dkDet) => {
    expect(shade(c, 0.3)).toBe(up);
    expect(shade(c, -0.3)).toBe(down);
    expect(det(c)).toBe(d);
    expect(dk(c)).toBe(k);
    expect(det(dk(c))).toBe(detDk);
    expect(dk(det(c))).toBe(dkDet);
  });

  it("lum", () => {
    expect(lum("#ffffff")).toBe(1);
    expect(lum("#000000")).toBe(0);
  });
});

describe("limb", () => {
  it("a1 = 0 põe o pé em (100, 294)", () => {
    const [o, k, e] = limb([100, 212], 0, 0, 40, 42);
    expect(o).toEqual([100, 212]);
    expect(k[0]).toBeCloseTo(100);
    expect(k[1]).toBeCloseTo(252);
    expect(e[0]).toBeCloseTo(100);
    expect(e[1]).toBeCloseTo(294);
  });

  it("a1 = 90 aponta para +x", () => {
    const [, k] = limb([100, 144], 90, 0, 34, 32);
    expect(k[0]).toBeCloseTo(134);
    expect(k[1]).toBeCloseTo(144);
  });

  it("a2 é relativo a a1", () => {
    const [, , e] = limb([0, 0], 90, -90, 10, 10);
    expect(e[0]).toBeCloseTo(10);
    expect(e[1]).toBeCloseTo(10);
  });
});

describe("cut", () => {
  const L = limb([100, 212], 0, 0, 40, 42);
  it("t0 = 0, t1 = 1.3 gera 3 pontos", () => expect(cut(L, 0, 1.3)).toHaveLength(3));
  it("t1 = 0.5 gera 2 pontos", () => expect(cut(L, 0, 0.5)).toHaveLength(2));
  it("t1 = 1 não repete o joelho", () => expect(cut(L, 0, 1)).toHaveLength(2));
});

describe("primitivas", () => {
  it("line com formato exato", () => {
    expect(
      line(
        [
          [1, 2],
          [3.25, -4],
        ],
        15,
        "#fff",
      ),
    ).toBe(
      '<polyline points="1.0,2.0 3.3,-4.0" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>',
    );
  });
  it("tube = contorno + preenchimento", () => {
    expect(
      tube(
        [
          [0, 0],
          [1, 1],
        ],
        7,
        "#fff",
      ),
    ).toContain('stroke-width="15"');
  });
  it("num: inteiro sem casas, fracionário via fmt", () => {
    expect(num(15)).toBe("15");
    expect(num(3.5)).toBe("3.5");
  });
});
