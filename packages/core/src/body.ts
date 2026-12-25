// Tipos de corpo: medidas prontas para o renderizador. Contrato: docs/RENDERING_SPEC.md §Corpos.
import type { Vec } from "./math.ts";
import type { Body, Catalog, Character } from "./types.ts";

/** Quadril e tronco do corpo padrão, para o qual as peças são desenhadas. */
const HIP_Y = 212;
const NECK_Y = 140;
const LEG = 82;

export interface BodyShape {
  bones: Body["bones"];
  shoulder: Vec;
  hip: Vec;
  /** Na vista frontal, quanto o ombro e o quadril ficam longe do centro. */
  spread: readonly [number, number];
  /** Escala do tronco a partir do quadril. */
  torso: readonly [number, number];
  /** Quanto a cabeça desce em relação ao corpo padrão. */
  headY: number;
  /** Engrossamento de [braço, perna]. */
  limbWidth: readonly [number, number];
  shadow: number;
  /** O sobe e desce das animações acompanha o tamanho da perna. */
  bob: number;
}

/** Leva um ponto do tronco do corpo padrão para este corpo. */
export function fitPoint(body: Pick<Body, "hip" | "torso">, [x, y]: Vec): Vec {
  const [sx, sy] = body.torso ?? [1, 1];
  return [100 + (x - 100) * sx, (body.hip ?? HIP_Y) + (y - HIP_Y) * sy];
}

export function bodyShape(cat: Catalog, ch: Pick<Character, "body">): BodyShape {
  const body = cat.bodies[ch.body] ?? cat.bodies.default;
  if (!body) throw new Error(`corpo desconhecido: "${ch.body}"`);
  return {
    bones: body.bones,
    shoulder: fitPoint(body, [100, 144]),
    hip: [100, body.hip ?? HIP_Y],
    spread: [17 * (body.torso?.[0] ?? 1), 10 * (body.torso?.[0] ?? 1)],
    torso: body.torso ?? [1, 1],
    headY: fitPoint(body, [100, NECK_Y])[1] - NECK_Y + (body.head ?? 0),
    limbWidth: body.limb_width ?? [0, 0],
    shadow: body.shadow ?? 1,
    bob: (body.bones.leg[0] + body.bones.leg[1]) / LEG,
  };
}
