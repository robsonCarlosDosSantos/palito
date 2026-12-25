// Ajuste das roupas aos corpos (docs/ASSET_FORMAT.md §Corpos).
import { describe, expect, it } from "vitest";
import { fitFragment, fitPath } from "../src/fit.ts";

const body = { hip: 240, torso: [0.5, 0.5] as [number, number] };

describe("ajuste ao corpo", () => {
  it("leva os pontos absolutos para o quadril do corpo", () => {
    expect(fitPath("M100 212 L120 202 H80 V212 Z", body)).toBe(
      "M100.0 240.0 L110.0 235.0 H90.0 V240.0 Z",
    );
  });

  it("nos comandos relativos muda só o tamanho", () => {
    expect(fitPath("M100 212 l10 -4 h-6 v2 c1 2 3 4 5 6 z", body)).toBe(
      "M100.0 240.0 l5.0 -2.0 h-3.0 v1.0 c0.5 1.0 1.5 2.0 2.5 3.0 z",
    );
  });

  it("arcos mantêm a rotação e as flags", () => {
    expect(fitPath("M100 212 A10 8 0 0 1 120 212", body)).toBe(
      "M100.0 240.0 A5.0 4.0 0 0 1 110.0 240.0",
    );
  });

  it("não engrossa o contorno nem deforma os raios", () => {
    expect(
      fitFragment('<rect x="80" y="202" width="40" height="20" rx="6" stroke-width="4"/>', body),
    ).toBe('<rect x="90.0" y="235.0" width="20.0" height="10.0" rx="6" stroke-width="4"/>');
    expect(fitFragment('<circle cx="80" cy="212" r="5" fill="{{color}}"/>', body)).toBe(
      '<circle cx="90.0" cy="240.0" r="5" fill="{{color}}"/>',
    );
    expect(fitFragment('<polyline points="80,212 120,202"/>', body)).toBe(
      '<polyline points="90.0,240.0 110.0,235.0"/>',
    );
  });

  it("desenho com transform é esticado inteiro", () => {
    expect(fitFragment('<g transform="rotate(5)"><path d="M0 0"/></g>', body)).toBe(
      '<g transform="matrix(0.5 0 0 0.5 50.0 134.0)"><g transform="rotate(5)"><path d="M0 0"/></g></g>',
    );
  });
});
