// Localiza o binário do Godot 4.7: $GODOT, `godot` no PATH ou /Applications (macOS).
import { spawnSync } from "node:child_process";

export function findGodot(): string {
  const candidates = [
    process.env.GODOT,
    "godot",
    "/Applications/Godot.app/Contents/MacOS/Godot",
  ].filter((c): c is string => !!c);
  for (const c of candidates) {
    const r = spawnSync(c, ["--version"], { encoding: "utf8" });
    if (r.status === 0 && /^4\.7/.test(r.stdout.trim())) return c;
  }
  throw new Error("Godot 4.7 não encontrado: defina GODOT=/caminho/do/godot");
}
