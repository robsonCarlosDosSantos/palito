import { Resvg } from "@resvg/resvg-js";
import { describe, expect, it } from "vitest";
import {
  actTime,
  CREATURE_ACTS,
  CREATURE_KINDS,
  creatureProblems,
  creatureRng,
  drawCreature,
  renderCreatureSheet,
} from "../src/creature.ts";
import type { Creature } from "../src/types.ts";

const creature = (kind: string, seed = 1): Creature => ({
  format: "palito.creature/1",
  kind,
  seed,
});

describe("criaturas", () => {
  it("valores fixos do sorteio (o GDScript tem que dar os mesmos)", () => {
    const state = (k: number, seed: number): number => creatureRng(k, seed).next() * 4294967296;
    expect([state(0, 1), state(0, 2), state(5, 4294967295)]).toEqual([
      2411308865, 3526890094, 2620835066,
    ]);
  });

  it("a mesma semente gera a mesma criatura; sementes vizinhas, criaturas diferentes", () => {
    for (const { id } of CREATURE_KINDS) {
      expect(drawCreature(creature(id, 7), "walk", 0.3)).toEqual(
        drawCreature(creature(id, 7), "walk", 0.3),
      );
      const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
      expect(new Set(seeds.map((s) => drawCreature(creature(id, s)).svg)).size, id).toBe(12);
    }
  });

  it("só usa o SVG que o ThorVG entende, sem NaN, em todos os quadros", () => {
    for (const { id } of CREATURE_KINDS)
      for (let seed = 1; seed <= 10; seed++)
        for (const act of CREATURE_ACTS)
          for (let i = 0; i < act.frames; i++) {
            const { svg } = drawCreature(creature(id, seed), act.id, actTime(act, i));
            expect(svg).not.toMatch(/NaN|undefined|Infinity|url\(|style=|class=|<text/);
            expect(
              svg.replace(/<(rect|ellipse|path) [^<>]*\/>|<g transform="[^"<>]*">|<\/g>/g, ""),
              id,
            ).toBe("");
          }
  });

  it("anima: os quadros de cada animação são diferentes e o corpo é sempre o mesmo", () => {
    for (const { id } of CREATURE_KINDS)
      for (const act of CREATURE_ACTS) {
        const frames = Array.from({ length: act.frames }, (_, i) =>
          drawCreature(creature(id, 5), act.id, actTime(act, i)),
        );
        expect(new Set(frames.map((f) => f.svg)).size, `${id} ${act.id}`).toBeGreaterThan(2);
        for (const f of frames) expect(f.body).toEqual(drawCreature(creature(id, 5)).body);
        // o ciclo fecha: o instante 1 é igual ao 0
        if (act.loop && id !== "bot") {
          const [a, b] = [0, 1].map((p) => drawCreature(creature(id, 5), act.id, p).svg);
          expect(b!.replace(/-?[\d.]+/g, (n) => Number(n).toFixed(0))).toBe(
            a!.replace(/-?[\d.]+/g, (n) => Number(n).toFixed(0)),
          );
        }
      }
  });

  it("nenhum quadro passa da prancheta, e o corpo fica dentro dela", () => {
    for (const { id, board } of CREATURE_KINDS)
      for (let seed = 1; seed <= 4; seed++) {
        const { body } = drawCreature(creature(id, seed));
        expect(body[1] + body[3]).toBeLessThanOrEqual(0);
        expect(body[0]).toBeGreaterThanOrEqual(board[0]);
        expect(body[1]).toBeGreaterThanOrEqual(board[1]);
        const k = 0.125;
        const sheet = renderCreatureSheet(creature(id, seed), k);
        const svg = sheet.svg.replace(
          / width="[^"]*" height="[^"]*"/,
          ` width="${sheet.size[0]}" height="${sheet.size[1]}"`,
        );
        const img = new Resvg(svg).render();
        const { pixels, width, height } = img; // img.pixels copia tudo a cada leitura
        const [cw, ch] = sheet.cell;
        let edge = 0;
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++) {
            const border = x % cw === 0 || x % cw === cw - 1 || y % ch === 0 || y % ch === ch - 1;
            if (border && pixels[(y * width + x) * 4 + 3]! > 60) edge++;
          }
        expect(edge, `${id} ${seed}`).toBe(0);
      }
  });

  it("folha: quadros de tamanho inteiro, com o chão num pixel inteiro", () => {
    for (const scale of [1, 0.5393, 0.27, 0.25]) {
      const { size, cell, origin, columns, acts } = renderCreatureSheet(
        creature("beast", 5),
        scale,
      );
      const total = acts.reduce((n, a) => n + a.frames, 0);
      expect([...size, ...cell, ...origin].every(Number.isInteger)).toBe(true);
      expect(size).toEqual([columns * cell[0], Math.ceil(total / columns) * cell[1]]);
      expect(acts.map((a) => a.first)).toEqual([0, 10, 22, 30, 34]);
      expect(acts.every((a) => a.seconds > 0)).toBe(true);
    }
  });

  it("recusa tipo e animação desconhecidos e semente inválida", () => {
    expect(creatureProblems(creature("slime"))).toEqual([]);
    expect(creatureProblems(creature("dragon"))).toHaveLength(1);
    expect(creatureProblems(creature("slime", -1))).toHaveLength(1);
    expect(creatureProblems(creature("slime", 1.5))).toHaveLength(1);
    expect(() => drawCreature(creature("dragon"))).toThrow(/dragon/);
    expect(() => drawCreature(creature("slime"), "dance")).toThrow(/dance/);
  });
});
