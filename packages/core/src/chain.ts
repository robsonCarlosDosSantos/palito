// Camada chain: capa e cabelo solto. Contrato: docs/RENDERING_SPEC.md §6 (chain).
import { fitPoint, type BodyShape } from "./body.ts";
import { fmt, lerp, path, type Vec } from "./math.ts";
import type { ChainShape } from "./types.ts";

const RAD = Math.PI / 180;
const FLOOR = 296;

/** A capa acompanha o tronco e o comprimento até o chão: a da criança é menor. */
function fitChain(c: ChainShape, body: BodyShape): ChainShape {
  const root = fitPoint({ hip: body.hip[1], torso: [...body.torso] }, c.root);
  const k = (FLOOR - root[1]) / (FLOOR - c.root[1]);
  return {
    root: [root[0], root[1]],
    lengths: c.lengths.map((l) => l * k),
    widths: c.widths.map((w) => w * body.torso[0]),
  };
}

/** Curva suave (Catmull-Rom em Bézier) que passa pelos pontos; não inclui o primeiro. */
function smooth(p: readonly Vec[]): string {
  let d = "";
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b, c, e] = [
      p[Math.max(0, i - 1)]!,
      p[i]!,
      p[i + 1]!,
      p[Math.min(p.length - 1, i + 2)]!,
    ];
    d += ` C${fmt(b[0] + (c[0] - a[0]) / 6)} ${fmt(b[1] + (c[1] - a[1]) / 6)} ${fmt(c[0] - (e[0] - b[0]) / 6)} ${fmt(c[1] - (e[1] - b[1]) / 6)} ${fmt(c[0])} ${fmt(c[1])}`;
  }
  return d;
}

/** Desenha a corrente. `body` só quando ela é presa ao tronco. */
export function renderChain(
  c: ChainShape,
  sway: readonly number[],
  flex: number,
  color: string,
  detail: string,
  body: BodyShape | null,
): string {
  const { root, lengths, widths } = body ? fitChain(c, body) : c;
  const n = lengths.length;
  const angle = (i: number): number => (sway[i] ?? 0) * flex;
  const joints: Vec[] = [root];
  for (let i = 0; i < n; i++) {
    const p = joints[i]!;
    const a = angle(i) * RAD;
    joints.push([p[0] - Math.sin(a) * lengths[i]!, p[1] + Math.cos(a) * lengths[i]!]);
  }
  const left: Vec[] = [];
  const right: Vec[] = [];
  joints.forEach((p, i) => {
    const a = ((angle(Math.max(0, i - 1)) + angle(Math.min(n - 1, i))) / 2) * RAD;
    const h = widths[i]! / 2;
    left.push([p[0] - Math.cos(a) * h, p[1] - Math.sin(a) * h]);
    right.push([p[0] + Math.cos(a) * h, p[1] + Math.sin(a) * h]);
  });
  right.reverse();
  // barra arredondada
  const end = joints[n]!;
  const a = angle(n - 1) * RAD;
  const sag = widths[n]! * 0.2;
  const hem: Vec = [end[0] - Math.sin(a) * sag, end[1] + Math.cos(a) * sag];
  const p0 = left[0]!;
  const r0 = right[0]!;
  const d = `M${fmt(p0[0])} ${fmt(p0[1])}${smooth(left)} Q${fmt(hem[0])} ${fmt(hem[1])} ${fmt(r0[0])} ${fmt(r0[1])}${smooth(right)} Z`;
  // uma dobra no meio, que para antes da barra
  const fold = [...joints.slice(0, n), lerp(joints[n - 1]!, end, 0.7)];
  return (
    path(d, color) +
    `<path d="M${fmt(root[0])} ${fmt(root[1])}${smooth(fold)}" fill="none" stroke="${detail}" stroke-width="3" stroke-linecap="round"/>`
  );
}
