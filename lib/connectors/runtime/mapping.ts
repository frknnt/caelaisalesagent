import { ConnectorFailure } from "./types";

export type MappingSpec = {
  fields: Record<string, string>;
  required: string[];
};

const fieldName = /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/;
const sourcePath =
  /^(lead|dossier|qualification|source|route)(\.[A-Za-z0-9_-]+)*$/;

export function parseMapping(value: unknown): MappingSpec {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ConnectorFailure("MAPPING_FAILED", false);
  const row = value as Record<string, unknown>;
  if (
    !row.fields ||
    typeof row.fields !== "object" ||
    Array.isArray(row.fields) ||
    !Array.isArray(row.required)
  )
    throw new ConnectorFailure("MAPPING_FAILED", false);
  const fields = Object.fromEntries(
    Object.entries(row.fields).filter(
      ([target, path]) =>
        fieldName.test(target) &&
        typeof path === "string" &&
        sourcePath.test(path),
    ),
  );
  const required = row.required.filter(
    (item): item is string => typeof item === "string" && fieldName.test(item),
  );
  if (
    Object.keys(fields).length !== Object.keys(row.fields).length ||
    required.length !== row.required.length ||
    required.some((item) => !(item in fields))
  )
    throw new ConnectorFailure("MAPPING_FAILED", false);
  return { fields, required };
}

function getPath(payload: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((value, key) => {
    if (!value || typeof value !== "object" || Array.isArray(value))
      return undefined;
    return (value as Record<string, unknown>)[key];
  }, payload);
}

export function mapPayload(
  payload: unknown,
  rawMapping: unknown,
): Record<string, unknown> {
  if (!payload || typeof payload !== "object" || Array.isArray(payload))
    throw new ConnectorFailure("MAPPING_FAILED", false);
  const mapping = parseMapping(rawMapping);
  const result = Object.fromEntries(
    Object.entries(mapping.fields).map(([target, path]) => [
      target,
      getPath(payload as Record<string, unknown>, path),
    ]),
  );
  if (
    mapping.required.some((field) => {
      const value = result[field];
      return value === undefined || value === null || value === "";
    })
  )
    throw new ConnectorFailure("MAPPING_FAILED", false);
  return Object.fromEntries(
    Object.entries(result).filter(([, value]) => value !== undefined),
  );
}
