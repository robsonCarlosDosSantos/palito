import { describe, expect, it } from "vitest";
import { ARTBOARD_VIEWBOX, FOOT_VIEWBOX, sanitizeSvg } from "../src/index.ts";

const wrap = (art: string, vb = ARTBOARD_VIEWBOX, extra = ""): string =>
  `<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">\n${extra}<g id="guide"><circle cx="100" cy="76" r="44"/></g>\n<g id="art">\n${art}\n</g>\n</svg>\n`;

describe("sanitizeSvg", () => {
  it("devolve só o conteúdo de art, com números via fmt", () => {
    const r = sanitizeSvg(
      wrap(
        '<path d="M57 84C50,38 80 28 100 30Z" fill="{{color}}" stroke="{{ink}}" stroke-width="4"/>',
      ),
      { viewBox: ARTBOARD_VIEWBOX },
    );
    expect(r.errors).toEqual([]);
    expect(r.art).toBe(
      '<path d="M57.0 84.0 C50.0 38.0 80.0 28.0 100.0 30.0 Z" fill="{{color}}" stroke="{{ink}}" stroke-width="4"/>',
    );
  });

  it("preserva as flags de arco", () => {
    const r = sanitizeSvg(wrap('<path d="M0 0 A13 13 0 0 1 10.04 5Z" fill="#AABBCC"/>'));
    expect(r.art).toBe('<path d="M0.0 0.0 A13.0 13.0 0.0 0 1 10.0 5.0 Z" fill="#aabbcc"/>');
  });

  it("remove metadados do Inkscape e do Figma", () => {
    const src = wrap(
      '<g inkscape:label="x" id="g1"><rect x="1" y="2" width="3" height="4" data-figma="1" fill="none"/></g>',
      ARTBOARD_VIEWBOX,
      '<sodipodi:namedview id="nv"/>\n<metadata/>',
    );
    const r = sanitizeSvg(src);
    expect(r.errors).toEqual([]);
    expect(r.art).toBe('<g><rect x="1.0" y="2.0" width="3.0" height="4.0" fill="none"/></g>');
  });

  it("normaliza points e transform", () => {
    const r = sanitizeSvg(
      wrap(
        '<g transform="translate(1.25, 2) rotate(-0.04)"><polyline points="1,2 3.33 4" fill="none"/></g>',
      ),
    );
    expect(r.art).toBe(
      '<g transform="translate(1.3 2.0) rotate(0.0)"><polyline points="1.0,2.0 3.3,4.0" fill="none"/></g>',
    );
  });

  it("aceita o viewBox do pé", () => {
    expect(
      sanitizeSvg(wrap('<circle r="1" cx="0" cy="0"/>', FOOT_VIEWBOX), { viewBox: FOOT_VIEWBOX })
        .errors,
    ).toEqual([]);
  });

  it.each([
    ['<path d="M0 0" style="fill:red"/>', 'atributo proibido "style"'],
    ['<path d="M0 0" class="a"/>', 'atributo proibido "class"'],
    ['<path d="M0 0" fill="rgba(0,0,0,.5)"/>', "cor inválida"],
    ['<path d="M0 0" fill="var(--x)"/>', "cor inválida"],
    ['<path d="M0 0" fill="{{cor}}"/>', "token desconhecido"],
    ['<path d="M0 0" onclick="x()"/>', 'atributo proibido "onclick"'],
    ['<text x="0">oi</text>', "elemento não permitido <text>"],
    ['<use href="#a"/>', "elemento não permitido <use>"],
    ['<image href="a.png"/>', "elemento não permitido <image>"],
    ['<linearGradient id="g"/>', "elemento não permitido <linearGradient>"],
    ['<path d="M0 0" filter="url(#f)"/>', 'atributo proibido "filter"'],
    ['<path d="M0 0 Q 1"/>', "caminho inválido"],
    ['<g transform="skewX(10)"/>', "transform inválido"],
  ])("rejeita %s", (art, msg) => {
    const r = sanitizeSvg(wrap(art));
    expect(r.art).toBe("");
    expect(r.errors.map((e) => e.message).join("\n")).toContain(msg);
  });

  it("informa a linha do erro", () => {
    const r = sanitizeSvg(wrap('<circle r="1"/>\n<path d="M0 0" style="x"/>'));
    expect(r.errors[0]!.line).toBe(6);
  });

  it("rejeita entidades e viewBox errado", () => {
    expect(
      sanitizeSvg('<!DOCTYPE svg [<!ENTITY x "y">]><svg><g id="art"/></svg>').errors[0]!.message,
    ).toContain("entidades");
    expect(
      sanitizeSvg(wrap('<circle r="1"/>', "0 0 10 10"), { viewBox: ARTBOARD_VIEWBOX }).errors[0]!
        .message,
    ).toContain("viewBox");
  });

  it("exige o grupo art", () => {
    expect(
      sanitizeSvg('<svg viewBox="0 0 1 1"><circle r="1"/></svg>').errors[0]!.message,
    ).toContain('falta o grupo <g id="art">');
  });
});
