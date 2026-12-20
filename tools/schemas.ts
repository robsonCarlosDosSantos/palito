// Reexporta a validação de schemas de @palito/validate e acrescenta o caminho dos arquivos (só Node).
import { fileURLToPath } from "node:url";
import type { SchemaName } from "@palito/validate";

export * from "@palito/validate";

const SCHEMAS_DIR = new URL("../schemas/", import.meta.url);

export function schemaPath(name: SchemaName): string {
  return fileURLToPath(new URL(`${name}.schema.json`, SCHEMAS_DIR));
}
