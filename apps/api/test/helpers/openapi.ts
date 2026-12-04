import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Ajv2020, type ValidateFunction } from "ajv/dist/2020.js";
import addFormatsModule from "ajv-formats";
import { parse } from "yaml";

// ajv-formats is CommonJS; its default export arrives wrapped under ESM.
const addFormats = (addFormatsModule as unknown as { default?: typeof addFormatsModule }).default ?? addFormatsModule;

const specPath = fileURLToPath(new URL("../../../../openapi/openapi.yaml", import.meta.url));

interface OpenApiDocument {
  paths: Record<string, Record<string, unknown>>;
  components: { schemas: Record<string, unknown> };
}

/** The contract, read from openapi/openapi.yaml. */
export const spec = parse(readFileSync(specPath, "utf8")) as OpenApiDocument;

const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
// OpenAPI-only formats, documentation only.
ajv.addFormat("int64", true);
ajv.addFormat("password", true);
ajv.addSchema(spec, "openapi");

const cache = new Map<string, ValidateFunction>();

/** Validator for `#/components/schemas/<name>` of the contract. */
export function schemaValidator(name: string): ValidateFunction {
  if (!(name in spec.components.schemas)) throw new Error(`No schema "${name}" in openapi.yaml`);
  let validate = cache.get(name);
  if (!validate) {
    validate = ajv.compile({ $ref: `openapi#/components/schemas/${name}` });
    cache.set(name, validate);
  }
  return validate;
}

/** Asserts that `data` matches the named contract schema, with a readable failure. */
export function expectSchema(name: string, data: unknown): void {
  const validate = schemaValidator(name);
  if (!validate(data)) {
    throw new Error(
      `Response does not match ${name}: ${ajv.errorsText(validate.errors)}\n${JSON.stringify(data, null, 2)}`,
    );
  }
}
