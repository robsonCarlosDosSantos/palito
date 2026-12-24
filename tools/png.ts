// PNG mínimo (RGBA de 8 bits, sem filtro) para os goldens de pixel art: não precisa de outra dependência.
import { deflateSync, inflateSync } from "node:zlib";
import type { PixelImage } from "@palito/core";

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc(bytes: Uint8Array): number {
  let c = ~0;
  for (const b of bytes) c = CRC[(c ^ b) & 255]! ^ (c >>> 8);
  return ~c >>> 0;
}

function chunk(type: string, body: Buffer): Buffer {
  const out = Buffer.alloc(body.length + 12);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, "latin1");
  body.copy(out, 8);
  out.writeUInt32BE(crc(out.subarray(4, body.length + 8)), body.length + 8);
  return out;
}

export function encodePng(img: PixelImage): Buffer {
  const row = img.width * 4;
  const raw = Buffer.alloc((row + 1) * img.height); // 1 byte por linha: filtro 0
  for (let y = 0; y < img.height; y++)
    raw.set(img.data.subarray(y * row, (y + 1) * row), y * (row + 1) + 1);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(img.width, 0);
  head.writeUInt32BE(img.height, 4);
  head.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA
  return Buffer.concat([
    SIGNATURE,
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Lê só os PNGs escritos por encodePng. */
export function decodePng(file: Buffer): PixelImage {
  if (!file.subarray(0, 8).equals(SIGNATURE)) throw new Error("não é um PNG");
  let width = 0;
  let height = 0;
  const parts: Buffer[] = [];
  for (let p = 8; p < file.length;) {
    const size = file.readUInt32BE(p);
    const type = file.toString("latin1", p + 4, p + 8);
    const body = file.subarray(p + 8, p + 8 + size);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 6 || body[12] !== 0)
        throw new Error("PNG não é RGBA de 8 bits");
    } else if (type === "IDAT") parts.push(body);
    p += size + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const row = width * 4;
  const data = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    if (raw[y * (row + 1)] !== 0) throw new Error("PNG com filtro: gere de novo com golden:update");
    data.set(raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)), y * row);
  }
  return { width, height, data };
}
