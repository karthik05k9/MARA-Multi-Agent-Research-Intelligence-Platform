export type JsonRecord = Record<string, unknown>;

export function parseJsonObject(text: string, label = "LLM response"): JsonRecord {
  const cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (!cleaned) throw new Error(`${label} was empty`);

  const value: unknown = JSON.parse(cleaned);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object`);
  }
  return value as JsonRecord;
}

export function stringValue(
  record: JsonRecord,
  key: string,
  options: { required?: boolean; maxLength?: number; fallback?: string } = {}
) {
  const value = record[key];
  if (typeof value !== "string" || !value.trim()) {
    if (options.required) throw new Error(`${key} must be a non-empty string`);
    return options.fallback ?? "";
  }
  return value.trim().slice(0, options.maxLength ?? 20_000);
}

export function stringArray(record: JsonRecord, key: string, maxItems = 20): string[] {
  const value = record[key];
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

export function numberArray(record: JsonRecord, key: string, maxItems = 100): number[] {
  const value = record[key];
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is number => typeof item === "number" && Number.isFinite(item))
    .slice(0, maxItems);
}

export function objectArray(record: JsonRecord, key: string, maxItems = 20): JsonRecord[] {
  const value = record[key];
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is JsonRecord =>
      Boolean(item) && typeof item === "object" && !Array.isArray(item)
    )
    .slice(0, maxItems);
}
