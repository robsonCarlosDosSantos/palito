// Interpolação e amostragem de animações. Contrato: docs/RIG_AND_ANIMATION.md §Formato de animação.
import type { Animation, AnimationKey, Interpolation, Pose, Sway } from "./types.ts";

export const DEFAULT_FRAMES = 8;

const SCALARS = ["bob", "tilt", "lean", "shadow"] as const;
const LIMBS = ["arm_near", "arm_far", "leg_near", "leg_far"] as const;

/** Preenche campos omitidos herdando da chave anterior (a primeira usa os padrões). */
export function resolveKeys(keys: readonly AnimationKey[]): { t: number; pose: Pose }[] {
  if (keys.length === 0) throw new Error("animação sem chaves");
  const out: { t: number; pose: Pose }[] = [];
  let prev: Pose | null = null;
  for (const k of keys) {
    const base: Pose = prev ?? {
      bob: 0,
      tilt: 0,
      lean: 0,
      shadow: 1,
      arm_near: [0, 0],
      arm_far: [0, 0],
      leg_near: [0, 0],
      leg_far: [0, 0],
    };
    const pose: Pose = {
      bob: k.bob ?? base.bob,
      tilt: k.tilt ?? base.tilt,
      lean: k.lean ?? base.lean,
      shadow: k.shadow ?? base.shadow,
      arm_near: [...(k.arm_near ?? base.arm_near)],
      arm_far: [...(k.arm_far ?? base.arm_far)],
      leg_near: [...(k.leg_near ?? base.leg_near)],
      leg_far: [...(k.leg_far ?? base.leg_far)],
    };
    out.push({ t: k.t, pose });
    prev = pose;
  }
  return out;
}

/** Catmull-Rom uniforme entre p1 e p2. */
function catmull(p0: number, p1: number, p2: number, p3: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
  );
}

function mapPose(
  poses: readonly [Pose, Pose, Pose, Pose],
  f: (a: number, b: number, c: number, d: number) => number,
): Pose {
  const [a, b, c, d] = poses;
  const out = {} as Pose;
  for (const s of SCALARS) out[s] = f(a[s], b[s], c[s], d[s]);
  for (const l of LIMBS) {
    out[l] = [f(a[l][0], b[l][0], c[l][0], d[l][0]), f(a[l][1], b[l][1], c[l][1], d[l][1])];
  }
  return out;
}

/**
 * Pose no tempo normalizado t (0–1). Com `loop`, t = 1 equivale a t = 0.
 * Algoritmo (igual no GDScript):
 *  1. resolve a herança das chaves;
 *  2. acha o segmento [i, j] que contém t (com loop, o último vai da última chave à primeira + 1);
 *  3. u = (t - ti) / (tj - ti); interpola cada número independentemente.
 */
export function interpolate(
  keys: readonly AnimationKey[],
  t: number,
  interpolation: Interpolation,
  loop: boolean,
): Pose {
  const ks = resolveKeys(keys);
  const n = ks.length;
  const first = ks[0]!;
  const last = ks[n - 1]!;
  if (n === 1) return first.pose;

  if (loop) {
    t = t - Math.floor(t);
  } else {
    if (t <= first.t) return first.pose;
    if (t >= last.t) return last.pose;
  }

  // Índice i da chave em que o segmento começa.
  let i: number;
  if (t < first.t) {
    i = n - 1; // só acontece com loop: segmento que dá a volta
  } else {
    i = 0;
    while (i + 1 < n && ks[i + 1]!.t <= t) i++;
  }
  if (!loop && i === n - 1) return last.pose;

  const j = (i + 1) % n;
  const ti = ks[i]!.t;
  let tj = ks[j]!.t;
  let tt = t;
  if (j <= i) {
    tj += 1; // volta do loop
    if (tt < ti) tt += 1;
  }
  const u = tj === ti ? 0 : (tt - ti) / (tj - ti);

  const at = (k: number): Pose => {
    if (loop) return ks[((k % n) + n) % n]!.pose;
    return ks[Math.max(0, Math.min(n - 1, k))]!.pose;
  };
  const p1 = ks[i]!.pose;
  const p2 = at(i + 1);

  switch (interpolation) {
    case "step":
      return p1;
    case "linear":
      return mapPose([p1, p1, p2, p2], (_a, b, c) => b + (c - b) * u);
    case "smooth":
      return mapPose([at(i - 1), p1, p2, at(i + 2)], (a, b, c, d) => catmull(a, b, c, d, u));
  }
}

/** Atraso de um segmento da corrente para o seguinte, em ciclos. */
const SWAY_DELAY = 0.15;

/** Ângulos dos segmentos: cada um repete o anterior com atraso, um pouco mais forte. */
export function swayAngles(sway: Sway, t: number): [number, number, number] {
  const at = (i: number): number =>
    sway.angle +
    (sway.curl ?? 0) * i +
    sway.swing *
      (0.4 + 0.3 * i) *
      Math.sin(2 * Math.PI * ((sway.cycles ?? 1) * t - SWAY_DELAY * i));
  return [at(0), at(1), at(2)];
}

/** Pose da animação no tempo normalizado t. */
export function sample(anim: Animation, t: number): Pose {
  const pose = interpolate(anim.keys, t, anim.interpolation, anim.loop);
  return anim.sway ? { ...pose, sway: swayAngles(anim.sway, t) } : pose;
}

export function frameCount(anim: Animation): number {
  return anim.frames ?? DEFAULT_FRAMES;
}

/** Pose do quadro i da sprite sheet: t = i / frames. */
export function sampleFrame(anim: Animation, i: number): Pose {
  return sample(anim, i / frameCount(anim));
}

/** Quadros por segundo no Godot: frames / duration, sem arredondar. */
export function fps(anim: Animation): number {
  return frameCount(anim) / anim.duration;
}
