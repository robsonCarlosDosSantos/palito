// Validação dos JSONs do Palito contra schemas/*.schema.json (JSON Schema 2020-12).
// Sem fs: os schemas entram por import, então funciona no Node (build, testes) e no navegador
// (modo de autoria da ferramenta web).
import { Ajv2020, type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";
import animationSchema from "../../../schemas/animation.schema.json" with { type: "json" };
import assetSchema from "../../../schemas/asset.schema.json" with { type: "json" };
import catalogSchema from "../../../schemas/catalog.schema.json" with { type: "json" };
import characterSchema from "../../../schemas/character.schema.json" with { type: "json" };
import creatureSchema from "../../../schemas/creature.schema.json" with { type: "json" };
import propSchema from "../../../schemas/prop.schema.json" with { type: "json" };
import stageSchema from "../../../schemas/stage.schema.json" with { type: "json" };
import stageThemeSchema from "../../../schemas/stage_theme.schema.json" with { type: "json" };

export type SchemaName =
  "asset" | "animation" | "character" | "catalog" | "creature" | "prop" | "stage" | "stage_theme";

export const SCHEMA_NAMES: readonly SchemaName[] = [
  "asset",
  "animation",
  "character",
  "catalog",
  "creature",
  "prop",
  "stage",
  "stage_theme",
];

const SCHEMAS: Record<SchemaName, object> = {
  asset: assetSchema,
  animation: animationSchema,
  character: characterSchema,
  catalog: catalogSchema,
  creature: creatureSchema,
  prop: propSchema,
  stage: stageSchema,
  stage_theme: stageThemeSchema,
};

export interface ValidationResult {
  valid: boolean;
  /** Uma linha por problema: `caminho: mensagem`. Vazio quando válido. */
  errors: string[];
}

export type Validator = (data: unknown) => ValidationResult;

/** Compila os schemas (que se referenciam por `urn:palito:schema:*`). */
export function createValidators(): Record<SchemaName, Validator> {
  const ajv = new Ajv2020({
    allErrors: true,
    // Pega palavras-chave desconhecidas. `required` dentro de if/then, subschemas sem
    // `type` e `prefixItems` seguido de `items` (primeira chave) são intencionais.
    strict: true,
    strictRequired: false,
    strictTypes: false,
    strictTuples: false,
  });
  for (const name of SCHEMA_NAMES) ajv.addSchema(SCHEMAS[name]);

  const wrap = (name: SchemaName): Validator => {
    const fn = ajv.getSchema(`urn:palito:schema:${name}`) as ValidateFunction | undefined;
    if (!fn) throw new Error(`schema não encontrado: ${name}`);
    return (data) => {
      const valid = fn(data) === true;
      return { valid, errors: valid ? [] : formatErrors(fn.errors ?? []) };
    };
  };

  return {
    asset: wrap("asset"),
    animation: wrap("animation"),
    character: wrap("character"),
    catalog: wrap("catalog"),
    creature: wrap("creature"),
    prop: wrap("prop"),
    stage: wrap("stage"),
    stage_theme: wrap("stage_theme"),
  };
}

/** `/keys/0/arm_near` → `keys[0].arm_near`; raiz → `(raiz)`. */
function formatPath(pointer: string): string {
  if (pointer === "") return "(raiz)";
  return pointer
    .slice(1)
    .split("/")
    .map((seg) => seg.replace(/~1/g, "/").replace(/~0/g, "~"))
    .map((seg, i) => (/^\d+$/.test(seg) ? `[${seg}]` : i === 0 ? seg : `.${seg}`))
    .join("");
}

function describe(e: ErrorObject): string {
  const p = e.params as Record<string, unknown>;
  switch (e.keyword) {
    case "required":
      return `falta o campo obrigatório "${String(p.missingProperty)}"`;
    case "additionalProperties":
      return `campo desconhecido "${String(p.additionalProperty)}"`;
    case "propertyNames":
      return `nome de campo inválido "${String(p.propertyName)}"`;
    case "type":
      return `deveria ser do tipo ${String(p.type)}`;
    case "const":
      return `deveria ser ${JSON.stringify(p.allowedValue)}`;
    case "enum":
      return `valor não permitido; use um de: ${(p.allowedValues as unknown[]).map((v) => JSON.stringify(v)).join(", ")}`;
    case "pattern":
      return `formato inválido (esperado ${String(p.pattern)})`;
    case "minimum":
    case "maximum":
    case "exclusiveMinimum":
    case "exclusiveMaximum":
      return `deveria ser ${String(p.comparison)} ${String(p.limit)}`;
    case "minItems":
      return `deveria ter ao menos ${String(p.limit)} item(ns)`;
    case "maxItems":
      return `deveria ter no máximo ${String(p.limit)} item(ns)`;
    case "minLength":
      return "não pode ser vazio";
    case "uniqueItems":
      return "tem itens repetidos";
    default:
      return e.message ?? e.keyword;
  }
}

/** Mensagens curtas e sem ruído (erros de `if`/`oneOf` são só consequência dos outros). */
export function formatErrors(errors: readonly ErrorObject[]): string[] {
  const noise = new Set(["if", "oneOf", "anyOf", "allOf", "not"]);
  const lines = errors
    .filter((e) => !noise.has(e.keyword))
    // propertyNames gera um erro extra no próprio nome; o resumo acima já basta.
    .filter((e) => !(e.propertyName !== undefined && e.keyword !== "propertyNames"))
    .map((e) => `${formatPath(e.instancePath)}: ${describe(e)}`);
  return [...new Set(lines)];
}
