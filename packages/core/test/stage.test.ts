import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  layerRng,
  renderStageLayer,
  renderStageLayerSvg,
  renderStageSvg,
  STAGE_LAYERS,
  STAGE_W,
  StageRng,
  stageProblems,
} from "../src/stage.ts";
import type { Stage, StageCatalog, StageTheme } from "../src/types.ts";

// Tema real, lido da fonte, para não depender do build.
const theme = (id: string): StageTheme =>
  JSON.parse(
    readFileSync(new URL(`../../../assets/src/stages/${id}.json`, import.meta.url), "utf8"),
  ) as StageTheme;
const city = theme("city");
const forest = theme("forest");
const stages: StageCatalog = {
  format: "palito.stages/1",
  hash: "sha256-x",
  themes: { city, forest },
};
const stage = (time = "day", seed = 42, themeId = "city"): Stage => ({
  format: "palito.stage/1",
  theme: themeId,
  time,
  seed,
});

describe("sorteio (StageRng)", () => {
  it("mesma semente, mesma sequência; valores em [0, 1)", () => {
    const a = new StageRng(123);
    const b = new StageRng(123);
    const xs = Array.from({ length: 1000 }, () => a.next());
    expect(Array.from({ length: 1000 }, () => b.next())).toEqual(xs);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
  });

  it("valores fixos (o GDScript tem que dar os mesmos)", () => {
    const r = new StageRng(42);
    expect([r.next(), r.next(), r.next()]).toEqual([
      0.22255426598712802, 0.37566019711084664, 0.02566390484571457,
    ]);
    const big = new StageRng(4294967295);
    expect([big.next(), big.int(0, 9)]).toEqual([0.6308505318593234, 7]);
    // Os mesmos valores como estado inteiro (next() × 2^32), que é como o GDScript confere.
    const s = new StageRng(42);
    expect([s.next(), s.next(), s.next()].map((v) => v * 4294967296)).toEqual([
      955863294, 1613448261, 110225632,
    ]);
  });

  it("int cobre os dois extremos e pick escolhe da lista", () => {
    const r = new StageRng(7);
    const seen = new Set(Array.from({ length: 500 }, () => r.int(3, 6)));
    expect([...seen].sort()).toEqual([3, 4, 5, 6]);
    expect(["a", "b"]).toContain(r.pick(["a", "b"]));
  });

  it("cada camada tem a sua sequência", () => {
    expect(layerRng(1, 0).next()).not.toBe(layerRng(1, 1).next());
  });
});

describe("cenário", () => {
  it("determinístico e diferente por semente e por hora", () => {
    expect(renderStageSvg(stages, stage())).toBe(renderStageSvg(stages, stage()));
    expect(renderStageLayer(stages, stage("day", 1), "mid")).not.toBe(
      renderStageLayer(stages, stage("day", 2), "mid"),
    );
    // A hora muda as cores, não a cidade: as posições dos prédios são as mesmas.
    const pos = (svg: string): string[] => [...svg.matchAll(/x="([\d.-]+)"/g)].map((m) => m[1]!);
    expect(pos(renderStageLayer(stages, stage("day"), "far"))).toEqual(
      pos(renderStageLayer(stages, stage("night"), "far")),
    );
  });

  it("camadas: SVG no subconjunto do ThorVG, com o tamanho fixo", () => {
    for (const themeId of ["city", "forest"])
      for (const time of ["day", "dusk", "night"])
        for (const l of STAGE_LAYERS) {
          const svg = renderStageLayerSvg(stages, stage(time, 42, themeId), l.id);
          expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 1920 720" width="1920" height="720">/);
          expect(svg).not.toMatch(/style=|var\(|rgba\(|<text|gradient|filter|mask|undefined|NaN/);
          const tags = new Set([...svg.matchAll(/<(\w+)/g)].map((m) => m[1]));
          for (const t of tags) expect(["svg", "rect", "circle", "path"]).toContain(t);
          // caminhos só com M, L, A e Z
          for (const m of svg.matchAll(/ d="([^"]*)"/g)) expect(m[1]).toMatch(/^[MLAZ\d. -]+$/);
        }
  });

  it("noite tem estrelas e janelas acesas; dia não acende janelas", () => {
    const n = renderStageSvg(stages, stage("night"));
    const d = renderStageSvg(stages, stage("day"));
    expect(n).toContain('fill="#f3f1e6"');
    expect(n).toContain(`fill="${city.times.night!.lit}"`);
    expect(renderStageLayer(stages, stage("day"), "mid")).not.toContain(
      `fill="${city.times.day!.lit}"`,
    );
    expect(d).toContain(`fill="${city.times.day!.sun}"`);
  });

  it("emenda: o que passa da borda direita reaparece à esquerda", () => {
    // A calçada cobre a largura toda; algum prédio do fundo cruza a borda e tem cópia em x < 0.
    const farLayer = renderStageLayer(stages, stage(), "far");
    const xs = [...farLayer.matchAll(/<rect x="([\d.-]+)" y="[\d.]+" width="([\d.]+)"/g)].map(
      (m) => [Number(m[1]), Number(m[2])] as const,
    );
    const crossing = xs.filter(([x, w]) => x + w > STAGE_W);
    expect(crossing.length).toBeGreaterThan(0);
    for (const [x, w] of crossing) expect(xs).toContainEqual([x - STAGE_W, w]);
  });

  it("recusa tema, hora ou semente inválidos", () => {
    expect(stageProblems(stages, stage())).toEqual([]);
    expect(stageProblems(stages, { ...stage(), theme: "praia" })).toEqual([
      'tema desconhecido: "praia"',
    ]);
    expect(stageProblems(stages, stage("madrugada"))).toEqual([
      'hora "madrugada" não existe no tema "city"',
    ]);
    expect(stageProblems(stages, stage("day", -1))).toEqual(["semente inválida: -1"]);
    expect(() => renderStageLayer(stages, stage("madrugada"), "sky")).toThrow(/cenário inválido/);
    expect(() => renderStageLayer(stages, stage(), "chao")).toThrow(/camada desconhecida/);
  });

  it("floresta: estilo próprio, céu igual ao da cidade, vaga-lumes só com lit_chance", () => {
    const f = (time: string, layer: string): string =>
      renderStageLayer(stages, stage(time, 42, "forest"), layer);
    // céu e nuvens não dependem do estilo; as outras camadas sim
    expect(f("dusk", "sky")).toBe(renderStageLayer(stages, stage("dusk"), "sky"));
    expect(f("day", "mid")).not.toBe(renderStageLayer(stages, stage("day"), "mid"));
    expect(f("day", "mid")).toContain("<path");
    expect(f("day", "near")).toContain(`fill="${forest.times.day!.path}"`);
    expect(f("day", "near")).not.toContain(`fill="${forest.times.day!.lit}"`);
    const fireflies = (time: string): number =>
      f(time, "near").split(`r="3.0" fill="${forest.times[time]!.lit}"`).length - 1;
    // quem cruza a borda direita aparece duas vezes (emenda)
    const n = Math.round(forest.times.night!.lit_chance * 40);
    expect(fireflies("night")).toBeGreaterThanOrEqual(n);
    expect(fireflies("night")).toBeLessThanOrEqual(n + 2);
    expect(fireflies("night")).toBeGreaterThan(fireflies("dusk"));
  });
});
