// Gerador de criaturas por semente, com animação. Contrato: docs/CREATURES.md.
// Puro: sem DOM. Qualquer mudança aqui exige a mesma mudança em palito_creature_renderer.gd e nos goldens.
import { cord, circ, ell, merge, mix, P, rect, shape, stroke } from "./draw.ts";
import { dk, fmt, INK, shade } from "./math.ts";
import { StageRng } from "./stage.ts";
import type { Creature } from "./types.ts";

/** Versão do desenho das criaturas. Suba quando a saída mudar de propósito. */
export const CREATURE_VERSION = 1;

/** [x, y, largura, altura] na escala do personagem: x = 0 no meio, y = 0 no chão. */
export type CreatureRect = readonly [number, number, number, number];

export interface CreatureKind {
  id: string;
  name: { "pt-BR": string; en: string };
  /** Prancheta fixa: contém todos os quadros de todas as sementes. */
  board: CreatureRect;
  /** Duração do ciclo parado e do ciclo andando, em segundos. */
  idle: number;
  walk: number;
}

/** Tipos de criatura. A posição entra no sorteio: acrescente no fim e não reordene. */
export const CREATURE_KINDS: readonly CreatureKind[] = [
  {
    id: "slime",
    name: { "pt-BR": "Gosma", en: "Slime" },
    board: [-128, -224, 256, 248],
    idle: 1.4,
    walk: 0.9,
  },
  {
    id: "flyer",
    name: { "pt-BR": "Voador", en: "Flyer" },
    board: [-160, -280, 320, 304],
    idle: 0.6,
    walk: 0.45,
  },
  {
    id: "crawler",
    name: { "pt-BR": "Rastejante", en: "Crawler" },
    board: [-160, -256, 320, 280],
    idle: 1.6,
    walk: 0.6,
  },
  {
    id: "beast",
    name: { "pt-BR": "Quadrúpede", en: "Beast" },
    board: [-192, -232, 384, 256],
    idle: 1.8,
    walk: 0.7,
  },
  {
    id: "monster",
    name: { "pt-BR": "Monstro", en: "Monster" },
    board: [-172, -272, 344, 296],
    idle: 1.6,
    walk: 0.8,
  },
  {
    id: "bot",
    name: { "pt-BR": "Máquina", en: "Bot" },
    board: [-184, -240, 368, 264],
    idle: 1.4,
    walk: 0.6,
  },
];

export interface CreatureAct {
  id: string;
  name: { "pt-BR": string; en: string };
  frames: number;
  loop: boolean;
  /** Duração em segundos; 0 = depende do tipo (idle e walk). */
  seconds: number;
}

/** Animações, na ordem da folha. Todas as criaturas têm todas. */
export const CREATURE_ACTS: readonly CreatureAct[] = [
  { id: "idle", name: { "pt-BR": "Esperar", en: "Idle" }, frames: 10, loop: true, seconds: 0 },
  { id: "walk", name: { "pt-BR": "Andar", en: "Walk" }, frames: 12, loop: true, seconds: 0 },
  { id: "attack", name: { "pt-BR": "Atacar", en: "Attack" }, frames: 8, loop: false, seconds: 0.5 },
  { id: "hurt", name: { "pt-BR": "Dano", en: "Hurt" }, frames: 4, loop: false, seconds: 0.25 },
  {
    id: "defeat",
    name: { "pt-BR": "Derrota", en: "Defeat" },
    frames: 8,
    loop: false,
    seconds: 0.6,
  },
];

export interface CreatureDrawing {
  svg: string;
  /** Corpo na pose parada, para colisão e dano. Não muda com a animação. */
  body: CreatureRect;
}

const VIVID = [
  "#e8443a",
  "#ff8a3d",
  "#ffd23f",
  "#4cb86a",
  "#2f8f9d",
  "#3f6fa8",
  "#6b5bd2",
  "#e85d9e",
  "#8bc34a",
  "#9aa0a6",
];
const FUR = [
  "#8a5a3b",
  "#d9a27a",
  "#6b4430",
  "#e7e3da",
  "#9aa0a6",
  "#ff9f4a",
  "#4a4e5a",
  "#c98a5a",
];
const METAL = ["#b9c4d0", "#9aa0a6", "#ffd23f", "#e8443a", "#4f7fb5", "#4cb86a", "#e7e3da"];
const BONE = "#f4efe0";
const TAU = Math.PI * 2;

// Movimento

/** Valor em p numa lista de [instante, valor], em linha reta entre os pontos. */
function track(p: number, keys: readonly (readonly [number, number])[]): number {
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1]!;
    const b = keys[i]!;
    if (p <= b[0]) return a[1] + ((b[1] - a[1]) * (p - a[0])) / (b[0] - a[0]);
  }
  return keys[keys.length - 1]![1];
}

/** Balanço de um ciclo; parado nas animações que não repetem. */
function swing(act: string, p: number): number {
  return act === "idle" || act === "walk" ? Math.sin(p * TAU) : 0;
}

/** Quanto a criatura vai para a frente (ataque) ou para trás (dano). */
function push(act: string, p: number): number {
  if (act === "attack")
    return track(p, [
      [0, 0],
      [0.3, -14],
      [0.55, 34],
      [0.7, 34],
      [1, 0],
    ]);
  if (act === "hurt")
    return track(p, [
      [0, -10],
      [0.34, -16],
      [1, 0],
    ]);
  return 0;
}

/** Passo: metade do ciclo no chão indo para trás, metade no ar indo para a frente. */
function stepX(p: number, stride: number): number {
  const u = p - Math.floor(p);
  return u < 0.5 ? (stride * (1 - 4 * u)) / 2 : (stride * (4 * u - 3)) / 2;
}
function stepY(p: number, lift: number): number {
  const u = p - Math.floor(p);
  return u < 0.5 ? 0 : -lift * Math.sin(TAU * (u - 0.5));
}

function group(transform: string, s: string): string {
  return `<g transform="${transform}">${s}</g>`;
}

/**
 * Corpo inteiro: avança no ataque e recua no dano, inclinando `lean` graus por unidade, e, na derrota, pula e gira `turn` graus em volta de
 * (0, -cy) até descer `rest` e ficar deitado no chão.
 */
function acted(
  s: string,
  act: string,
  p: number,
  lean: number,
  turn: number,
  cy: number,
  rest: number,
): string {
  if (act === "attack" || act === "hurt") {
    const d = push(act, p);
    return group(P`translate(${d} 0) rotate(${d * lean})`, s);
  }
  if (act !== "defeat") return s;
  const u = Math.min(1, p / 0.8);
  return group(
    P`translate(0 ${rest * u - (turn > 90 ? 84 : 46) * Math.sin(Math.PI * u)}) rotate(${turn * u} 0 ${-cy})`,
    s,
  );
}

// Peças comuns

function shadow(x: number, rx: number): string {
  return ell(x, 4, rx, 6, "#000", 0, ".12");
}

/** Cara conforme a animação: 0 normal, 1 bravo, 2 atordoado (olhos em X). */
function mood(act: string, brow: number): number {
  if (act === "attack") return 1;
  return act === "hurt" || act === "defeat" ? 2 : brow;
}

/** Olho branco com pupila para a frente; lid é a cor da pálpebra de bravo. */
function eye(x: number, y: number, r: number, look: number, lid: string): string {
  let s = circ(x, y, r, "#ffffff");
  if (look === 2) {
    const q = r * 0.42;
    return (
      s +
      stroke(
        P`M${x - q} ${y - q} L${x + q} ${y + q} M${x + q} ${y - q} L${x - q} ${y + q}`,
        INK,
        3.5,
      )
    );
  }
  s += circ(x + r * 0.3, y + r * 0.05, Math.max(2.4, r * 0.42), INK, 0);
  if (look === 1)
    s += shape(
      P`M${x - r * 0.81} ${y - r * 0.58} Q${x - r * 0.39} ${y - r * 1.17} ${x + r * 0.3} ${y - r * 0.96} Q${x + r * 0.99} ${y - r * 0.74} ${x + r} ${y - r * 0.02} Z`,
      lid,
    );
  return s;
}

/** Boca: 0 sorriso, 1 e 2 aberta com dentes. most: altura máxima. */
function mouth(x: number, y: number, w: number, type: number, most: number): string {
  if (type === 0)
    return stroke(P`M${x - w / 2} ${y} Q${x} ${y + w * 0.35} ${x + w / 2} ${y}`, INK, 3.5);
  const h = Math.min(most, w * (type === 1 ? 0.42 : 0.6));
  let s = shape(
    P`M${x - w / 2} ${y} Q${x} ${y + 5} ${x + w / 2} ${y} Q${x + w * 0.42} ${y + h} ${x} ${y + h} Q${x - w * 0.42} ${y + h} ${x - w / 2} ${y} Z`,
    "#7a1f2b",
  );
  const n = Math.max(2, Math.floor(w / 15 + 0.5));
  for (let i = 0; i < n; i++) {
    const a = x - w / 2 + (w / n) * (i + 0.25);
    const b = a + (w / n) * 0.55;
    const c = (a + b) / 2;
    const v = (c - x) / (w / 2);
    const top = y + 2.6 * (1 - v * v);
    s += shape(P`M${a} ${top} L${c} ${top + Math.min(8, h * 0.6)} L${b} ${top} Z`, "#ffffff", 2);
  }
  return s;
}

/** Perna de dois segmentos iguais do quadril ao pé; bend: 1 = joelho para a frente, -1 = para trás. */
function leg(
  x: number,
  y: number,
  fx: number,
  fy: number,
  bend: number,
  c: string,
  w: number,
): string {
  const kx = (x + fx) / 2 + (fy - y) * 0.176 * bend;
  const ky = (y + fy) / 2 - (fx - x) * 0.176 * bend;
  return cord(P`M${x} ${y} L${kx} ${ky} L${fx} ${fy}`, c, w);
}

/** half e top: alcance do corpo; low: altura em que ele começa (0 = no chão). */
function made(svg: string, half: number, top: number, low: number): CreatureDrawing {
  return { svg, body: [-half, -top, 2 * half, top - low] };
}

// <criaturas> Cada função faz todos os sorteios no começo, sempre na mesma ordem: a animação não muda a criatura.

function slime(rng: StageRng, act: string, p: number): CreatureDrawing {
  const c = rng.pick(VIVID);
  const w0 = rng.int(46, 72);
  const h0 = rng.int(66, 112);
  const eyes = rng.int(0, 3);
  const grin = rng.int(0, 2);
  const top = rng.int(0, 4);
  const spots = rng.int(0, 3);
  const er = rng.int(9, 13);
  const brow = rng.int(0, 1);
  let sx: number;
  let sy: number;
  let up = 0;
  if (act === "idle") {
    sy = 1 + 0.05 * Math.sin(p * TAU);
    sx = 1 - 0.04 * Math.sin(p * TAU);
  } else if (act === "walk") {
    if (p > 0.22 && p < 0.78) {
      const air = ((p - 0.22) / 0.56) * Math.PI;
      up = Math.sin(air) * 46;
      sy = 1 + 0.16 * Math.abs(Math.cos(air));
      sx = 1 - 0.12 * Math.abs(Math.cos(air));
    } else {
      const down = Math.sin((Math.min(p, 1 - p) / 0.22) * Math.PI);
      sy = 1 - 0.22 * down;
      sx = 1 + 0.18 * down;
    }
  } else if (act === "attack") {
    sy = track(p, [
      [0, 1],
      [0.3, 0.72],
      [0.55, 1.2],
      [0.7, 1.1],
      [1, 1],
    ]);
    sx = track(p, [
      [0, 1],
      [0.3, 1.16],
      [0.55, 0.92],
      [0.7, 0.96],
      [1, 1],
    ]);
    up = track(p, [
      [0, 0],
      [0.3, 0],
      [0.55, 24],
      [0.8, 0],
      [1, 0],
    ]);
  } else if (act === "hurt") {
    sy = track(p, [
      [0, 0.74],
      [0.34, 0.84],
      [1, 1],
    ]);
    sx = track(p, [
      [0, 1.18],
      [0.34, 1.1],
      [1, 1],
    ]);
  } else {
    sy = track(p, [
      [0, 0.8],
      [0.25, 1.15],
      [0.8, 0.22],
      [1, 0.22],
    ]);
    sx = track(p, [
      [0, 1.1],
      [0.25, 0.9],
      [0.8, 1.42],
      [1, 1.42],
    ]);
  }
  const w = w0 * sx;
  const h = h0 * sy;
  const look = mood(act, brow);
  let s = "";
  if (top === 1) {
    s += shape(
      P`M${-w * 0.42} ${-h * 0.86} L${-w * 0.62} ${-h * 1.24} L${-w * 0.12} ${-h * 0.98} Z`,
      BONE,
    );
    s += shape(
      P`M${w * 0.14} ${-h * 0.98} L${w * 0.5} ${-h * 1.28} L${w * 0.46} ${-h * 0.86} Z`,
      BONE,
    );
  } else if (top === 2) {
    s += stroke(P`M0 ${-h * 0.98} Q-6 ${-h * 1.2} 6 ${-h * 1.3}`, INK, 6);
    s += shape(
      P`M6 ${-h * 1.28} Q26 ${-h * 1.5} 44 ${-h * 1.28} Q24 ${-h * 1.12} 6 ${-h * 1.28} Z`,
      "#4cb86a",
    );
  } else if (top === 3) {
    for (const u of [-0.3, 0.2]) {
      s += stroke(P`M${w * u} ${-h * 0.94} L${w * u * 1.8} ${-h * 1.24}`, INK, 6);
      s += circ(w * u * 1.8, -h * 1.26, 7, shade(c, 0.35));
    }
  }
  s += shape(
    P`M${-w} -6 C${-w * 1.02} ${-h * 0.62} ${-w * 0.62} ${-h} 0 ${-h} C${w * 0.62} ${-h} ${w * 1.02} ${-h * 0.62} ${w} -6 Q${w * 0.96} 2 ${w * 0.8} 0 Q${w * 0.6} -7 ${w * 0.4} 0 Q${w * 0.2} 5 0 0 Q${-w * 0.2} -6 ${-w * 0.4} 0 Q${-w * 0.6} 5 ${-w * 0.8} 0 Q${-w * 0.97} 1 ${-w} -6 Z`,
    c,
  );
  s += group(
    P`rotate(28 ${-w * 0.5} ${-h * 0.68})`,
    ell(-w * 0.5, -h * 0.68, w * 0.11, h * 0.13, shade(c, 0.5), 0),
  );
  for (let i = 0; i < spots; i++)
    s += circ(
      -w * (0.62 - i * 0.24),
      -h * (0.2 + ((i * 7) % 3) * 0.1),
      4 + ((i * 5) % 4),
      shade(c, -0.16),
      0,
    );
  const x = w * 0.3;
  const y = -h * 0.58;
  if (eyes === 0) s += eye(x, y, er * 1.5, look, c);
  else if (eyes < 3)
    s += eye(x - er * 1.15, y, er, look, c) + eye(x + er * 1.25, y, er * 0.92, look, c);
  else
    s +=
      eye(x - er * 1.3, y + 3, er * 0.8, look, c) +
      eye(x + er * 1.3, y + 3, er * 0.8, look, c) +
      eye(x, y - er * 1.3, er * 0.95, look, c);
  s += mouth(x, -h * 0.3, w * 0.62, act === "attack" ? 2 : grin, h * 0.3 - 7);
  return made(
    shadow(push(act, p), w * (0.95 - up / 180)) + group(P`translate(${push(act, p)} ${-up})`, s),
    w0,
    h0,
    0,
  );
}

function wing(type: number, w: number, c: string): string {
  if (type === 0)
    return shape(
      P`M0 0 C${-w * 0.2} ${-w * 0.62} ${-w * 0.62} ${-w * 0.8} ${-w} ${-w * 0.62} Q${-w * 0.86} ${-w * 0.3} ${-w * 0.9} ${-w * 0.06} Q${-w * 0.66} ${-w * 0.24} ${-w * 0.52} ${w * 0.08} Q${-w * 0.32} ${-w * 0.12} ${-w * 0.12} ${w * 0.2} Z`,
      c,
    );
  if (type === 1)
    return shape(
      P`M0 0 C${-w * 0.1} ${-w * 0.7} ${-w * 0.7} ${-w * 0.95} ${-w * 0.74} ${-w * 0.5} C${-w * 0.76} ${-w * 0.2} ${-w * 0.3} ${w * 0.02} 0 0 Z`,
      c,
    );
  return shape(
    P`M4 0 C${-w * 0.1} ${-w * 0.5} ${-w * 0.5} ${-w * 0.74} ${-w * 0.96} ${-w * 0.66} L${-w * 0.76} ${-w * 0.46} L${-w * 0.86} ${-w * 0.38} L${-w * 0.6} ${-w * 0.24} L${-w * 0.68} ${-w * 0.12} L${-w * 0.34} ${w * 0.02} Q${-w * 0.16} ${w * 0.18} 6 ${w * 0.1} Z`,
    c,
  );
}

function flyer(rng: StageRng, act: string, p: number): CreatureDrawing {
  const type = rng.int(0, 2);
  const c = rng.pick(
    type === 0
      ? ["#6b5bd2", "#4a4e5a", "#8a5a3b", "#e8443a", "#2f8f9d"]
      : type === 1
        ? ["#ffd23f", "#ff8a3d", "#8bc34a", "#e8443a"]
        : VIVID,
  );
  const r = rng.int(28, 38);
  const w = rng.int(66, 92);
  const ears = rng.int(0, 1);
  const er = rng.int(8, 11);
  const grin = rng.int(0, 1);
  const brow = rng.int(0, 1);
  const look = mood(act, brow);
  const flap = Math.sin(p * TAU * (act === "attack" ? 2 : 1));
  const x = push(act, p);
  let y = -148 + swing(act, p) * (act === "walk" ? 9 : 6);
  let tilt = act === "walk" ? 8 : 0;
  if (act === "attack") {
    y += Math.max(0, x);
    tilt = x * 0.6;
  } else if (act === "hurt") {
    tilt = x;
  } else if (act === "defeat") {
    // de cabeça para baixo, apoiado nas orelhas ou antenas
    const low = r * (type === 1 ? 1.45 : ears === 1 ? 1.6 : 1) + 3;
    y = track(p, [
      [0, -148],
      [0.15, -170],
      [0.8, -low],
      [0.9, -low - 12],
      [1, -low],
    ]);
    tilt = -180 * Math.min(1, p / 0.55);
  }
  const angle = act === "defeat" ? -80 : type === 1 ? flap * 30 : flap * 42 - 14;
  const near = type === 1 ? "#e6f4fb" : shade(c, -0.08);
  let s = group(
    P`translate(8 ${-r * 0.55}) rotate(${angle + 14})`,
    wing(type, w, dk(type === 1 ? "#cfe7f5" : c)),
  );
  if (type === 0) {
    if (ears === 1) {
      s += shape(
        P`M${-r * 0.5} ${-r * 0.72} L${-r * 0.44} ${-r * 1.62} L${r * 0.16} ${-r * 0.92} Z`,
        c,
      );
      s += shape(
        P`M${r * 0.18} ${-r * 0.94} L${r * 0.66} ${-r * 1.56} L${r * 0.74} ${-r * 0.62} Z`,
        c,
      );
    }
    s += circ(0, 0, r, c) + ell(r * 0.2, r * 0.5, r * 0.52, r * 0.34, shade(c, 0.3), 0);
  } else if (type === 1) {
    s +=
      shape(P`M${-r * 1.15} 2 L${-r * 1.75} 8 L${-r * 1.1} 12 Z`, INK) +
      ell(-4, 0, r * 1.22, r * 0.95, c);
    s += stroke(
      P`M${-r * 0.34} ${-r * 0.8} Q${-r * 0.1} 0 ${-r * 0.34} ${r * 0.82} M${-r * 0.86} ${-r * 0.6} Q${-r * 0.66} 0 ${-r * 0.86} ${r * 0.62}`,
      INK,
      8,
    );
    s +=
      stroke(P`M${r * 0.5} ${-r * 0.76} Q${r * 0.7} ${-r * 1.4} ${r * 1.1} ${-r * 1.42}`, INK, 4) +
      circ(r * 1.12, -r * 1.42, 4, INK, 0);
  } else {
    s += shape(
      P`M${-r * 0.8} -4 L${-r * 1.9} -12 L${-r * 1.6} 2 L${-r * 1.85} 14 L${-r * 0.7} 12 Z`,
      dk(c),
    );
    if (ears === 1)
      s += stroke(
        P`M${r * 0.1} ${-r} Q${r * 0.1} ${-r * 1.5} ${r * 0.5} ${-r * 1.56} M${r * 0.3} ${-r * 0.9} Q${r * 0.4} ${-r * 1.3} ${r * 0.8} ${-r * 1.3}`,
        INK,
        5,
      );
    s += circ(0, 0, r, c) + ell(r * 0.2, r * 0.5, r * 0.52, r * 0.34, shade(c, 0.3), 0);
    s += shape(P`M${r * 0.72} -2 L${r * 1.62} 6 L${r * 0.68} 14 Z`, "#ffb02e");
  }
  if (type === 2) {
    s += eye(r * 0.36, -r * 0.3, er * 1.05, look, c);
  } else {
    s +=
      eye(r * 0.14, -r * 0.2, er, look, c) +
      eye(r * 0.14 + er * 2.15, -r * 0.2, er * 0.86, look, c);
    if (type === 1) {
      s += mouth(r * 0.5, r * 0.36, r * 0.55, act === "attack" ? 1 : grin, r * 0.4);
    } else {
      s += stroke(
        P`M${r * 0.1} ${r * 0.34} Q${r * 0.44} ${r * 0.56} ${r * 0.78} ${r * 0.34}`,
        INK,
        3.5,
      );
      s += shape(
        P`M${r * 0.24} ${r * 0.42} L${r * 0.33} ${r * 0.72} L${r * 0.42} ${r * 0.47} Z`,
        "#ffffff",
        2,
      );
      s += shape(
        P`M${r * 0.52} ${r * 0.46} L${r * 0.6} ${r * 0.72} L${r * 0.68} ${r * 0.41} Z`,
        "#ffffff",
        2,
      );
    }
  }
  s += group(P`translate(-6 ${-r * 0.3}) rotate(${angle})`, wing(type, w, near));
  return made(group(P`translate(${x} ${y}) rotate(${tilt})`, s), r, 148 + r, 148 - r);
}

function crawlerLegs(
  act: string,
  p: number,
  pairs: number,
  y: number,
  far: boolean,
  c: string,
  w: number,
): string {
  let s = "";
  for (let i = 0; i < pairs; i++) {
    const u = i / (pairs - 1) - 0.5;
    const q = p + (i % 2) * 0.5 + (far ? 0.5 : 0) + i * 0.06;
    const hip = 6 + u * 40;
    const lift = act === "walk" ? stepY(q, 15) : 0;
    const foot = 6 + u * 170 + (far ? 10 : 0) + (act === "walk" ? stepX(q, 30) : 0);
    const kx = (hip + foot) / 2 + u * 26;
    s += cord(
      P`M${hip} ${y + 4} L${kx} ${y - 26 - Math.abs(u) * 6 + lift * 0.4} L${foot} ${lift - 5}`,
      far ? dk(c) : c,
      w,
    );
  }
  return s;
}

function crawler(rng: StageRng, act: string, p: number): CreatureDrawing {
  const type = rng.int(0, 2);
  const c = rng.pick(type === 0 ? ["#4a4e5a", "#8a5a3b", "#6b5bd2", "#e8443a", "#2f8f9d"] : VIVID);
  const more = rng.int(3, 4);
  const a = rng.int(30, 42);
  const hr = rng.int(18, 24);
  const tall = rng.int(38, 58);
  const pat = rng.int(0, 2);
  const brow = rng.int(0, 1);
  const look = mood(act, brow);
  const pairs = type === 0 ? 4 : more;
  const y = 2.5 * swing(act, act === "walk" ? p * 2 : p) - tall;
  const w = type === 1 ? 6 : 5;
  let s = crawlerLegs(act, p, pairs, y, true, c, w);
  if (type === 0) {
    s += ell(-a * 0.72, y - a * 0.42, a, a * 0.86, c);
    if (pat === 1)
      s += shape(
        P`M${-a * 0.72 - 9} ${y - a * 0.86} H${9 - a * 0.72} L${-a * 0.72 - 9} ${y - a * 0.12} H${9 - a * 0.72} Z`,
        shade(c, 0.45),
        0,
      );
    if (pat === 2)
      s += stroke(
        P`M${-a * 1.2} ${y - a * 0.94} Q${-a * 1.02} ${y - a * 0.4} ${-a * 1.22} ${y + a * 0.1} M${-a * 0.72} ${y - a * 1.1} Q${-a * 0.5} ${y - a * 0.4} ${-a * 0.72} ${y + a * 0.28}`,
        shade(c, 0.35),
        6,
      );
    s += crawlerLegs(act, p, pairs, y, false, c, w) + circ(26, y + 2, hr + 3, c);
    s += eye(18, y - 3, 7, look, c) + eye(35, y - 3, 7, look, c);
    s += circ(17, y - 15, 3, "#ffffff", 2) + circ(29, y - 16, 3, "#ffffff", 2);
    s +=
      shape(P`M17 ${y + 11} L20 ${y + 22} L25 ${y + 11} Z`, "#ffffff", 2.5) +
      shape(P`M30 ${y + 11} L34 ${y + 22} L38 ${y + 9} Z`, "#ffffff", 2.5);
  } else if (type === 1) {
    s += crawlerLegs(act, p, pairs, y, false, c, w);
    const snap = act === "attack" ? push(act, p) * 0.6 : swing(act, p) * 5;
    for (const m of [-1, 1]) {
      const x = 6 + m * (a + 26);
      const v = y - 30 - m * snap;
      s += cord(P`M${6 + m * a * 0.8} ${y - 2} L${x + m * 4} ${y - 10} L${x} ${v + 6}`, c, 7);
      s += shape(
        P`M${x + m * 10} ${v + 8} C${x + m * 24} ${v - 14} ${x + m * 8} ${v - 32} ${x - m * 4} ${v - 30} L${x + m * 2} ${v - 12} L${x - m * 12} ${v - 24} C${x - m * 24} ${v - 8} ${x - m * 14} ${v + 10} ${x + m * 10} ${v + 8} Z`,
        c,
      );
    }
    s += stroke(P`M0 ${y - 14} V${y - 38} M22 ${y - 14} V${y - 38}`, INK, 6);
    s +=
      eye(0, y - 42, 9, look, c) + eye(22, y - 42, 8.4, look, c) + ell(6, y, a + 14, a * 0.62, c);
    s += stroke(P`M4 ${y + 5} Q14 ${y + 12} 24 ${y + 4}`, INK, 3.5);
    if (pat > 0) for (const x of [-24, -13, -2]) s += circ(x, y - 8, 3.6, shade(c, -0.2), 0);
  } else {
    s += crawlerLegs(act, p, pairs, y, false, c, w);
    s +=
      circ(a + 8, y - 2, hr, dk(c)) +
      shape(
        P`M${-a - 8} ${y + 14} C${-a - 12} ${y - a * 1.35} ${a + 6} ${y - a * 1.35} ${a + 8} ${y + 14} Z`,
        c,
      );
    s += stroke(P`M-2 ${y - a * 0.95} Q4 ${y - 10} 0 ${y + 12}`, INK, 3.5);
    if (pat > 0)
      for (const [x, v, q] of [
        [-0.6, -0.16, 6],
        [-0.28, -0.6, 5],
        [0.36, -0.52, 5],
        [0.5, -0.02, 6],
      ] as [number, number, number][])
        s += circ(a * x, y + a * v, q, pat === 1 ? INK : shade(c, 0.4), 0);
    s += stroke(P`M${a + 14} ${y - hr} Q${a + 20} ${y - hr - 20} ${a + 36} ${y - hr - 18}`, INK, 4);
    s +=
      eye(a + 14, y - 5, 8.5, look, dk(c)) +
      stroke(P`M${a + 12} ${y + 9} Q${a + 18} ${y + 13} ${a + 24} ${y + 8}`, INK, 3.5);
  }
  const top = type === 0 ? tall + a * 1.3 : type === 1 ? tall + 52 : tall + a;
  return made(shadow(push(act, p), 74) + acted(s, act, p, 0.08, 180, top / 2, 0), a + 24, top, 0);
}

/** Derrota do quadrúpede: dá um pulinho e desaba de barriga (1 = no chão). */
const FLOP = [
  [0, 0],
  [0.25, -0.25],
  [0.7, 1],
  [0.85, 0.9],
  [1, 1],
] as const;

function beastLeg(
  act: string,
  p: number,
  x: number,
  y: number,
  long: number,
  back: boolean,
  c: string,
  w: number,
): string {
  const flop = act === "defeat" ? track(p, FLOP) * long * 0.8 : 0;
  const fx = x + (act === "walk" ? stepX(p, long * 0.72) : 0) + (back ? -3 - flop : 2 + flop);
  const fy = (act === "walk" ? stepY(p, long * 0.22) : 0) - w * 0.45 - 2;
  return (
    leg(x, y, fx, fy, back ? -1 : 1, c, w) +
    ell(fx + 4, fy + w * 0.05, w * 0.82, w * 0.5, shade(c, -0.12))
  );
}

function beast(rng: StageRng, act: string, p: number): CreatureDrawing {
  const furry = rng.int(0, 3);
  const c = rng.pick(furry > 0 ? FUR : VIVID);
  const wide = rng.int(76, 116);
  const t = rng.int(38, 56);
  const long = rng.int(44, 78);
  const ear = rng.int(0, 3);
  const tail = rng.int(0, 3);
  const pat = rng.int(0, 3);
  const r = rng.int(23, 30);
  const snout = rng.int(12, 26);
  const neck = rng.int(14, 44);
  const horn = rng.int(0, 5);
  const mane = rng.int(0, 4) === 0;
  const k = swing(act, p);
  const w = Math.max(11, t * 0.27);
  const flop = act === "defeat" ? track(p, FLOP) : 0;
  const y =
    flop * (long - t * 0.18) - long - t * 0.36 - (act === "walk" ? Math.abs(k) * 4 : k * 1.6);
  const x0 = -wide / 2;
  const x1 = wide / 2;
  const belly = shade(c, 0.32);
  const far = dk(c);
  const hip = y + t * 0.16;
  const hx = x1 + neck * 0.72;
  const hy = Math.min(-r - 2, y - t * 0.28 - neck * (0.9 - Math.max(0, flop) * 0.7) + k * 2);
  let s =
    beastLeg(act, p + 0.5, x1 - 8, hip, long, false, far, w) +
    beastLeg(act, p, x0 + 12, hip, long, true, far, w);
  const wag = k * (act === "walk" ? 9 : 6);
  const tx = x0 - t * 0.3;
  const ty = Math.min(y - t * 0.2, tail === 3 ? -54 : -20);
  if (tail === 0) {
    s += cord(P`M${tx + 14} ${ty} Q${tx - 18} ${ty - 4} ${tx - 24} ${ty - 34 + wag}`, c, 8);
  } else if (tail === 1) {
    s += shape(
      P`M${tx + 16} ${ty - 4} Q${tx - 22} ${ty - 34 + wag} ${tx - 44} ${ty - 16 + wag} Q${tx - 30} ${ty + 14} ${tx + 14} ${ty + 12} Z`,
      c,
    );
    s += shape(
      P`M${tx - 42} ${ty - 16 + wag} Q${tx - 35} ${ty - 2 + wag * 0.6} ${tx - 22} ${ty + 1} Q${tx - 30} ${ty - 14} ${tx - 26} ${ty - 22 + wag} Z`,
      "#ffffff",
      0,
    );
  } else if (tail === 2) {
    s += circ(tx + 2, ty - 6, 10, belly);
  } else {
    s +=
      stroke(P`M${tx + 12} ${ty} Q${tx - 12} ${ty + 4} ${tx - 14} ${ty + 34 + wag}`, INK, 8) +
      ell(tx - 14, ty + 40 + wag, 7, 11, shade(c, -0.35));
  }
  if (mane) s += circ(hx - 4, hy + 4, r * 1.42, shade(c, -0.3));
  s += merge(
    [
      [P`M${x0} ${y} L${x1} ${y}`, t],
      [P`M${x1 - 4} ${y - 2} L${hx - 2} ${hy + 4}`, Math.max(24, t * 0.62)],
      [hx, hy, r, r],
    ],
    c,
  );
  if (mane) s += circ(hx, hy, r, c);
  s += ell(0, y + t * 0.32, wide * 0.42, t * 0.13, belly, 0);
  if (pat === 1)
    for (let i = 0; i < 4; i++) {
      const v = x0 + 8 + (i * wide) / 4.2;
      s += stroke(
        P`M${v} ${y - t * 0.42} Q${v + 5} ${y - t * 0.2} ${v - 1} ${y}`,
        shade(c, -0.35),
        6,
      );
    }
  if (pat === 2)
    for (let i = 0; i < 5; i++)
      s += circ(
        x0 + 2 + (i * wide) / 4.4,
        y - t * (i % 2 === 1 ? 0.06 : 0.27),
        5 + (i % 3),
        shade(c, -0.25),
        0,
      );
  if (ear === 0) {
    s += shape(
      P`M${hx - r * 0.86} ${hy - r * 0.5} L${hx - r * 0.7} ${hy - r * 1.62} L${hx - r * 0.02} ${hy - r * 0.95} Z`,
      c,
    );
    s += shape(
      P`M${hx + r * 0.1} ${hy - r * 0.98} L${hx + r * 0.5} ${hy - r * 1.56} L${hx + r * 0.68} ${hy - r * 0.7} Z`,
      c,
    );
  } else if (ear === 1) {
    s +=
      circ(hx - r * 0.62, hy - r * 0.86, r * 0.36, c) +
      circ(hx + r * 0.46, hy - r * 0.92, r * 0.32, c);
    s += circ(hx - r * 0.62, hy - r * 0.86, r * 0.15, shade(c, 0.3), 0);
  } else if (ear === 2) {
    s += group(
      P`rotate(-10 ${hx - r * 0.3} ${hy - r * 1.5})`,
      ell(hx - r * 0.3, hy - r * 1.5, r * 0.26, r * 0.84, c),
    );
    s += group(
      P`rotate(10 ${hx + r * 0.28} ${hy - r * 1.5})`,
      ell(hx + r * 0.28, hy - r * 1.5, r * 0.24, r * 0.78, c),
    );
  }
  s +=
    ell(hx + r * 0.72 + snout * 0.3, hy + r * 0.3, snout * 0.75, r * 0.42, belly) +
    ell(hx + r * 0.72 + snout * 0.95, hy + r * 0.12, 5.4, 4.2, INK, 0);
  if (act === "attack")
    s += mouth(hx + r * 0.66 + snout * 0.3, hy + r * 0.42, r * 0.5 + snout * 0.7, 2, 20);
  else
    s += stroke(
      P`M${hx + r * 0.6} ${hy + r * 0.5} Q${hx + r * 0.8 + snout * 0.3} ${hy + r * 0.68} ${hx + r * 0.7 + snout * 0.75} ${hy + r * 0.4}`,
      INK,
      3,
    );
  const ex = hx + r * 0.3;
  const ey = hy - r * 0.22;
  if (act === "hurt" || act === "defeat") {
    s += stroke(
      P`M${ex - 5} ${ey - 5} L${ex + 5} ${ey + 5} M${ex + 5} ${ey - 5} L${ex - 5} ${ey + 5}`,
      INK,
      4,
    );
  } else {
    s += ell(ex, ey, 3.8, 6, INK, 0) + circ(ex + 1, ey - 2.6, 1.5, "#ffffff", 0);
    if (act === "attack") s += stroke(P`M${ex - 8} ${ey - 11} L${ex + 7} ${ey - 5}`, INK, 4);
  }
  if (horn === 0)
    s += shape(
      P`M${hx + r * 0.24} ${hy - r * 0.9} L${hx + r * 1.02} ${hy - r * 2.1} L${hx + r * 0.68} ${hy - r * 0.72} Z`,
      "#ffd23f",
    );
  if (horn === 1)
    s += shape(
      P`M${hx - r * 0.1} ${hy - r * 0.94} Q${hx - r * 0.5} ${hy - r * 1.7} ${hx + r * 0.24} ${hy - r * 1.96} Q${hx - r * 0.02} ${hy - r * 1.5} ${hx + r * 0.3} ${hy - r * 0.94} Z`,
      BONE,
    );
  if (ear === 3)
    s += shape(
      P`M${hx - r * 0.5} ${hy - r * 0.9} Q${hx - r * 1.42} ${hy - r * 0.6} ${hx - r * 1.02} ${hy + r * 0.62} Q${hx - r * 0.48} ${hy + r * 0.5} ${hx - r * 0.12} ${hy - r * 0.72} Z`,
      shade(c, -0.25),
    );
  s +=
    beastLeg(act, p + 0.5, x0 + 4, hip, long, true, c, w) +
    beastLeg(act, p, x1 - 2, hip, long, false, c, w);
  s +=
    ell(x0 + 4, y + t * 0.12, w * 0.6, t * 0.2, c, 0) +
    ell(x1 - 2, y + t * 0.12, w * 0.6, t * 0.2, c, 0);
  const top = long + t * 0.64 + neck * 0.9 + r;
  return made(
    shadow(push(act, p), wide * 0.72) + acted(s, act === "defeat" ? "" : act, p, 0.08, 0, 0, 0),
    wide / 2 + t * 0.4,
    top,
    0,
  );
}

function monsterArm(x: number, y: number, a: number, c: string): string {
  const ex = x + 4 + a * 0.4;
  const hx = ex + 16 + a * 0.5;
  const hy = y + 40 - Math.abs(a) * 0.6;
  return (
    cord(P`M${x} ${y} L${ex} ${y + 26 - Math.abs(a) * 0.2} L${hx} ${hy}`, c, 11) +
    shape(
      P`M${hx - 6} ${hy + 4} L${hx - 2} ${hy + 15} L${hx + 3} ${hy + 5} L${hx + 9} ${hy + 13} L${hx + 9} ${hy} Z`,
      BONE,
      2.5,
    )
  );
}

function monsterLeg(act: string, p: number, x: number, y: number, c: string): string {
  const fx = x + (act === "walk" ? stepX(p, 46) : 0);
  const fy = (act === "walk" ? stepY(p, 18) : 0) - 9;
  return leg(x, y, fx, fy, 1, c, 14) + ell(fx + 6, fy, 15, 7.5, shade(c, -0.14));
}

function monster(rng: StageRng, act: string, p: number): CreatureDrawing {
  const c = rng.pick(VIVID);
  const w = rng.int(42, 62);
  const h = rng.int(100, 150);
  const long = rng.int(24, 46);
  const eyes = rng.int(0, 3);
  const horn = rng.int(0, 3);
  const spikes = rng.int(0, 1);
  const belly = rng.int(0, 1);
  const er = rng.int(11, 16);
  const pat = rng.int(0, 2);
  const grin = rng.int(1, 2);
  const k = swing(act, p);
  const look = mood(act, horn === 1 ? 1 : 0);
  const y0 = -long - (act === "walk" ? Math.abs(k) * 6 : k * 2);
  const lean = P`rotate(${act === "walk" ? 4 + k * 2 : 0} 0 ${y0})`;
  const reach = act === "attack" ? Math.abs(push(act, p)) * 1.1 : k * (act === "walk" ? 24 : 5);
  const t = y0 - h;
  const back = act === "attack" ? reach : -reach;
  let b = monsterArm(w * 0.72, y0 - h * 0.52, back, dk(c));
  if (spikes === 1)
    for (let i = 0; i < 4; i++) {
      const u = 0.2 + i * 0.2;
      const x = -w * (0.72 + 0.34 * Math.sin(u * Math.PI));
      b += shape(
        P`M${x + 12} ${t + h * u - 11} L${x - 13} ${t + h * u - 4} L${x + 10} ${t + h * u + 12} Z`,
        shade(c, -0.3),
      );
    }
  if (horn === 1) {
    b += shape(
      P`M${-w * 0.5} ${t + 16} Q${-w * 0.98} ${t - 8} ${-w * 0.74} ${t - 36} Q${-w * 0.6} ${t - 8} ${-w * 0.08} ${t + 4} Z`,
      BONE,
    );
    b += shape(
      P`M${w * 0.2} ${t + 4} Q${w * 0.66} ${t - 8} ${w * 0.72} ${t - 36} Q${w} ${t - 6} ${w * 0.6} ${t + 18} Z`,
      BONE,
    );
  } else if (horn === 2) {
    b += shape(P`M-9 ${t + 6} L6 ${t - 34} L19 ${t + 6} Z`, "#ffd23f");
  } else if (horn === 3) {
    for (const u of [-0.34, 0.01, 0.34])
      b += stroke(
        P`M${w * u} ${t + 8} Q${w * u * 1.3} ${t - 14} ${w * u * 1.9 - 6} ${t - 24}`,
        INK,
        6,
      );
  }
  b += shape(
    P`M${-w * 0.62} ${t + h * 0.24} C${-w * 0.6} ${t - 6} ${w * 0.62} ${t - 6} ${w * 0.7} ${t + h * 0.24} C${w * 0.84} ${t + h * 0.5} ${w * 1.12} ${t + h * 0.66} ${w} ${t + h * 0.88} C${w * 0.9} ${t + h * 1.04} ${-w * 0.9} ${t + h * 1.04} ${-w} ${t + h * 0.86} C${-w * 1.1} ${t + h * 0.62} ${-w * 0.7} ${t + h * 0.5} ${-w * 0.62} ${t + h * 0.24} Z`,
    c,
  );
  if (belly === 1) b += ell(w * 0.26, t + h * 0.79, w * 0.58, h * 0.16, shade(c, 0.35), 0);
  if (pat === 1)
    for (const [u, v, q] of [
      [-0.6, 0.62, 6],
      [-0.42, 0.46, 5],
      [-0.68, 0.8, 5],
      [-0.3, 0.7, 4],
    ] as [number, number, number][])
      b += circ(w * u, t + h * v, q, shade(c, -0.18), 0);
  if (pat === 2)
    for (const v of [0.4, 0.56, 0.72])
      b += stroke(
        P`M${-w * 0.7} ${t + h * v} Q${-w * 0.5} ${t + h * v + 5} ${-w * 0.32} ${t + h * v}`,
        shade(c, -0.25),
        6,
      );
  const x = w * 0.16;
  const y = t + h * 0.24;
  if (eyes < 2) b += eye(x + 6, y, er * 1.35, look, c);
  else if (eyes === 2)
    b += eye(x - er * 0.7, y, er, look, c) + eye(x + er * 1.45, y, er * 0.88, look, c);
  else
    b +=
      eye(x - er, y + 4, er * 0.72, look, c) +
      eye(x + er * 1.5, y + 4, er * 0.72, look, c) +
      eye(x + er * 0.25, y - er * 0.72, er * 0.86, look, c);
  b += mouth(w * 0.24, t + h * 0.42, w * 0.98, act === "attack" ? 2 : grin, h * 0.3);
  const s =
    monsterLeg(act, p + 0.5, w * 0.36, y0 - 12, dk(c)) +
    group(lean, b) +
    monsterLeg(act, p, -w * 0.34, y0 - 12, c) +
    group(lean, monsterArm(-w * 0.3, y0 - h * 0.52, reach, c));
  const cy = (long + h) / 2;
  return made(
    shadow(push(act, p), w * 1.02) + acted(s, act, p, 0.28, -90, cy, cy - w * 1.1),
    w,
    long + h,
    0,
  );
}

function wheel(x: number, turn: number): string {
  return (
    circ(x, -23, 21, "#3d4150") +
    circ(x, -23, 9, "#9aa0a6", 3) +
    group(P`rotate(${turn} ${x} -23)`, stroke(P`M${x} -38 V-8 M${x - 15} -23 H${x + 15}`, INK, 3))
  );
}

function bot(rng: StageRng, act: string, p: number): CreatureDrawing {
  const c = rng.pick(METAL);
  const c2 = rng.pick(["#e8443a", "#ffd23f", "#4cb86a", "#7fe3ff", "#ff8a3d"]);
  const w = rng.int(66, 104);
  const h = rng.int(48, 78);
  const base = rng.int(0, 2);
  const head = rng.int(0, 2);
  const tool = rng.int(0, 2);
  const type = rng.int(0, 2);
  const ant = rng.int(0, 1);
  const k = swing(act, p);
  const jig = act === "walk" ? Math.abs(Math.sin(p * TAU * 2)) * 2 : 1.5 + k * 1.5;
  const off = act === "hurt" || act === "defeat";
  let y = -36 - jig;
  let s = "";
  if (base === 0) {
    const turn = act === "walk" ? p * 360 : 0;
    s += wheel(-w * 0.32, turn) + wheel(w * 0.32, turn);
  } else if (base === 1) {
    s += rect(-w * 0.62, -38, w * 1.24, 36, "#3d4150", 18);
    for (const u of [-0.36, 0.01, 0.36]) s += circ(w * u, -20, 9, "#9aa0a6", 3);
    const slide = act === "walk" ? (p * 2 - Math.floor(p * 2)) * 14 : 0;
    for (let i = 0; i < 4; i++) s += rect(slide - w * 0.42 + i * w * 0.2, -36, 6, 5, INK, 1, 0);
  } else {
    y = act === "defeat" ? -8 : -56 - k * 5;
    if (!off) {
      s += shape(P`M-14 ${y + 2} L0 ${y + 24 + k * 7} L14 ${y + 2} Z`, "#ff8a3d");
      s += shape(P`M-6 ${y + 2} L0 ${y + 13 + k * 4} L6 ${y + 2} Z`, "#ffd23f", 0);
    }
  }
  const t = y - h;
  s += rect(-w / 2, t, w, h, c, 10) + rect(8 - w / 2, t + h - 20, w * 0.34, 10, c2, 3, 3);
  s += stroke(
    P`M${w * 0.06} ${t + h - 18} H${w * 0.36} M${w * 0.06} ${t + h - 10} H${w * 0.36}`,
    INK,
    3,
  );
  s += circ(7 - w / 2, t + 7, 2.2, INK, 0) + circ(w / 2 - 7, t + 7, 2.2, INK, 0);
  const x = w * 0.1;
  let v = t + h * 0.3;
  let top = t;
  if (head === 0) {
    s += rect(x - 6, t - 9, 12, 12, "#3d4150") + rect(x - 25, t - 44, 50, 36, shade(c, 0.2), 8);
    v = t - 26;
    top = t - 44;
  } else if (head === 1) {
    s += shape(
      P`M${x - 28} ${t} C${x - 28} ${t - 40} ${x + 28} ${t - 40} ${x + 28} ${t} Z`,
      shade(c, 0.2),
    );
    v = t - 13;
    top = t - 29;
  }
  if (ant === 1)
    s +=
      stroke(P`M${x - 12} ${top} Q${x - 14} ${top - 12} ${x - 14 + k * 4} ${top - 20}`, INK, 4) +
      circ(x - 14 + k * 4, top - 23, 6, c2);
  const light = act === "attack" ? "#ff3b30" : c2;
  if (off) {
    s += rect(x - 17, v - 8, 38, 16, INK, 7, 0);
    for (const u of [-6, 9])
      s += stroke(
        P`M${x + u - 4} ${v - 4} L${x + u + 4} ${v + 4} M${x + u + 4} ${v - 4} L${x + u - 4} ${v + 4}`,
        "#9aa0a6",
        2.5,
      );
  } else if (type === 0) {
    s +=
      rect(x - 17, v - 8, 38, 16, INK, 7, 0) +
      rect(x + (act === "idle" ? k * 6 - 2 : 6), v - 4, 9, 8, light, 2, 0);
  } else if (type === 1) {
    s += circ(x + 6, v, 11.5, "#ffffff") + circ(x + 9, v, 5, light, 3);
  } else {
    s +=
      rect(x - 17, v - 8, 38, 16, INK, 7, 0) +
      rect(x - 9, v - 4, 7, 8, light, 1, 0) +
      rect(x + 7, v - 4, 7, 8, light, 1, 0);
  }
  const ax = w * 0.5 + (act === "attack" ? Math.max(0, push(act, p)) * 0.4 : 0);
  const ay = t + h * 0.62 + (tool === 0 ? k * 7 : 0);
  if (tool === 0) {
    s += cord(
      P`M${w * 0.3} ${t + h * 0.62} L${ax + 16} ${ay + 6} L${ax + 34} ${ay - 8}`,
      "#6b7280",
      7,
    );
    s += shape(
      P`M${ax + 30} ${ay - 2} C${ax + 26} ${ay - 24} ${ax + 46} ${ay - 28} ${ax + 52} ${ay - 22} L${ax + 42} ${ay - 14} L${ax + 56} ${ay - 8} C${ax + 54} ${ay + 4} ${ax + 38} ${ay + 8} ${ax + 30} ${ay - 2} Z`,
      c2,
    );
  } else if (tool === 1) {
    s +=
      rect(w * 0.14, ay - 5, ax - w * 0.14 + 26, 14, "#6b7280", 4) +
      rect(ax + 22, ay - 8, 10, 20, c2, 3);
    if (act === "attack" && p > 0.45 && p < 0.75)
      s += circ(ax + 44, ay + 2, 13, "#ffd23f") + circ(ax + 44, ay + 2, 6, "#ffffff", 0);
  }
  const back = base === 0 ? w * 0.32 + 23 : base === 1 ? w * 0.62 + 2 : w / 2 + 2;
  const cy = (head === 0 ? h + 80 : h + 60) / 2;
  const tall = h + (base === 2 ? 56 : 36) + (head === 0 ? 44 : head === 1 ? 29 : 0);
  return made(
    shadow(push(act, p), w * (base === 2 ? 0.42 : 0.62)) +
      acted(s, act, p, 0.28, -90, cy, cy - back),
    w / 2,
    tall,
    0,
  );
}
// </criaturas>

const DRAW: Record<string, (rng: StageRng, act: string, p: number) => CreatureDrawing> = {
  slime,
  flyer,
  crawler,
  beast,
  monster,
  bot,
};

const TWO32 = 4294967296;

/** Problemas do creature.json (vazio quando válido). */
export function creatureProblems(c: Creature): string[] {
  if (!CREATURE_KINDS.some((k) => k.id === c.kind)) return [`criatura desconhecida: "${c.kind}"`];
  if (!Number.isInteger(c.seed) || c.seed < 0 || c.seed >= TWO32)
    return [`semente inválida: ${c.seed}`];
  return [];
}

/** Sorteio de uma criatura: depende do tipo (posição em CREATURE_KINDS) e da semente. */
export function creatureRng(kindIndex: number, seed: number): StageRng {
  return new StageRng(mix((seed + (kindIndex + 101) * 1000003) % TWO32));
}

/** Duração de uma animação, em segundos. */
export function actSeconds(kind: CreatureKind, act: CreatureAct): number {
  if (act.seconds > 0) return act.seconds;
  return act.id === "walk" ? kind.walk : kind.idle;
}

/** Instante (0 a 1) de um quadro: o ciclo não repete o primeiro; as outras vão até o fim. */
export function actTime(act: CreatureAct, frame: number): number {
  return act.loop ? frame / act.frames : frame / (act.frames - 1);
}

/** Desenha uma criatura num instante (p, de 0 a 1) de uma animação. */
export function drawCreature(c: Creature, act = "idle", p = 0): CreatureDrawing {
  const problems = creatureProblems(c);
  if (!CREATURE_ACTS.some((a) => a.id === act)) problems.push(`animação desconhecida: "${act}"`);
  if (problems.length) throw new Error(problems.join("; "));
  const index = CREATURE_KINDS.findIndex((k) => k.id === c.kind);
  return DRAW[c.kind]!(creatureRng(index, c.seed), act, p);
}

export interface CreatureSheet {
  svg: string;
  /** Tamanho da folha e de cada quadro, em pixels. */
  size: [number, number];
  cell: [number, number];
  /** Ponto do chão (x = 0, y = 0) dentro do quadro, em pixels. */
  origin: [number, number];
  columns: number;
  /** Uma por animação: os quadros são seguidos na folha, da esquerda para a direita. */
  acts: { id: string; first: number; frames: number; loop: boolean; seconds: number }[];
}

const COLUMNS = 7;

/**
 * Folha com todas as animações na escala pedida (pixels por unidade; o personagem usa altura / 356).
 * Cada quadro tem tamanho inteiro e o ponto do chão cai num pixel inteiro.
 */
export function renderCreatureSheet(c: Creature, scale = 1): CreatureSheet {
  const kind = CREATURE_KINDS.find((k) => k.id === c.kind);
  if (!kind) throw new Error(creatureProblems(c).join("; "));
  const b = kind.board;
  const left = Math.ceil(-b[0] * scale);
  const up = Math.ceil(-b[1] * scale);
  const w = left + Math.ceil((b[0] + b[2]) * scale);
  const h = up + Math.ceil((b[1] + b[3]) * scale);
  const acts: CreatureSheet["acts"] = [];
  let s = "";
  let n = 0;
  for (const act of CREATURE_ACTS) {
    acts.push({
      id: act.id,
      first: n,
      frames: act.frames,
      loop: act.loop,
      seconds: actSeconds(kind, act),
    });
    for (let i = 0; i < act.frames; i++) {
      const x = ((n % COLUMNS) * w + left) / scale;
      const y = (Math.floor(n / COLUMNS) * h + up) / scale;
      s += `<g transform="translate(${fmt(x)} ${fmt(y)})">${drawCreature(c, act.id, actTime(act, i)).svg}</g>`;
      n++;
    }
  }
  const size: [number, number] = [COLUMNS * w, Math.ceil(n / COLUMNS) * h];
  const [bw, bh] = [fmt(size[0] / scale), fmt(size[1] / scale)];
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${bw} ${bh}" width="${bw}" height="${bh}">${s}</svg>`,
    size,
    cell: [w, h],
    origin: [left, up],
    columns: COLUMNS,
    acts,
  };
}

/** Um quadro sozinho, na prancheta do tipo. */
export function renderCreature(c: Creature, act = "idle", p = 0): string {
  const { svg } = drawCreature(c, act, p);
  const [x, y, w, h] = CREATURE_KINDS.find((k) => k.id === c.kind)!.board;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}">${svg}</svg>`;
}
