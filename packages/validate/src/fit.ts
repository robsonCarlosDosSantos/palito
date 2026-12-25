// Ajusta aos outros corpos os desenhos presos ao tronco, sem engrossar o contorno: mexe nas coordenadas, não
// na escala. Roda no build e no modo de autoria; o jogo recebe pronto. Ver docs/ASSET_FORMAT.md §Corpos.
import { fitPoint, fmt, type Body } from "@palito/core";

type Fit = Pick<Body, "hip" | "torso">;

const NUMBER = /-?(?:\d+\.?\d*|\.\d+)/g;
/** Quantos números cada comando de path usa. */
const ARITY: Record<string, number> = {
  M: 2,
  L: 2,
  T: 2,
  S: 4,
  Q: 4,
  C: 6,
  H: 1,
  V: 1,
  A: 7,
  Z: 0,
};

/** Path com as coordenadas levadas para o corpo. */
export function fitPath(d: string, body: Fit): string {
  const [sx, sy] = body.torso ?? [1, 1];
  const out: string[] = [];
  for (const [, cmd, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const up = cmd!.toUpperCase();
    const n = ARITY[up];
    if (n === undefined) throw new Error(`comando de path desconhecido: "${cmd}"`);
    // relativo: só a escala; absoluto: o ponto inteiro
    const abs = cmd === up;
    const px = (v: number): string => fmt(abs ? fitPoint(body, [v, 0])[0] : v * sx);
    const py = (v: number): string => fmt(abs ? fitPoint(body, [0, v])[1] : v * sy);
    const values = (rest!.match(NUMBER) ?? []).map((text, i) => {
      const v = Number(text);
      if (up === "H") return px(v);
      if (up === "V") return py(v);
      if (up !== "A") return i % 2 ? py(v) : px(v);
      // arco: rx ry rotação flag flag x y
      const k = i % 7;
      if (k < 2) return fmt(v * (k ? sy : sx));
      if (k < 5) return text;
      return k === 5 ? px(v) : py(v);
    });
    out.push([cmd! + (values[0] ?? ""), ...values.slice(1)].join(" "));
  }
  return out.join(" ");
}

/** Fragmento já sanitizado (`{{tokens}}`, números normalizados) ajustado ao corpo. */
export function fitFragment(art: string, body: Fit): string {
  const [sx, sy] = body.torso ?? [1, 1];
  if (/ transform="/.test(art)) {
    // transformações dentro do desenho: estica o conjunto (o contorno estica junto)
    const [tx, ty] = fitPoint(body, [0, 0]);
    return `<g transform="matrix(${sx} 0 0 ${sy} ${fmt(tx)} ${fmt(ty)})">${art}</g>`;
  }
  return art.replace(/ ([a-z0-9-]+)="([^"]*)"/g, (attr, key: string, value: string) => {
    const v = Number(value);
    switch (key) {
      case "d":
        return ` d="${fitPath(value, body)}"`;
      case "points": {
        const n = (value.match(NUMBER) ?? []).map(Number);
        const pts: string[] = [];
        for (let i = 0; i + 1 < n.length; i += 2)
          pts.push(
            fitPoint(body, [n[i]!, n[i + 1]!])
              .map(fmt)
              .join(","),
          );
        return ` points="${pts.join(" ")}"`;
      }
      case "x":
      case "cx":
      case "x1":
      case "x2":
        return ` ${key}="${fmt(fitPoint(body, [v, 0])[0])}"`;
      case "y":
      case "cy":
      case "y1":
      case "y2":
        return ` ${key}="${fmt(fitPoint(body, [0, v])[1])}"`;
      case "width":
        return ` width="${fmt(v * sx)}"`;
      case "height":
        return ` height="${fmt(v * sy)}"`;
      default:
        return attr; // raios e traços ficam: botões continuam redondos
    }
  });
}
