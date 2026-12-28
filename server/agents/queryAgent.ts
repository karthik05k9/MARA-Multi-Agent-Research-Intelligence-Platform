import type { JsonLLM } from "../llm/types";
import { parseJsonObject, stringArray, stringValue } from "../llm/json";

const querySchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    topic: { type: "string" },
    intent: { type: "string" },
    outputStyle: { type: "string" },
    timeWindow: { type: "string" },
    subareas: { type: "array", items: { type: "string" } },
    searchTerms: { type: "array", items: { type: "string" } },
  },
  required: ["topic", "intent", "outputStyle", "timeWindow", "subareas", "searchTerms"],
};

export async function understandQuery(
  llm: JsonLLM,
  query: string,
  timeWindow: string,
  mode: string,
  signal?: AbortSignal
) {
  const fallback = {
    topic: query.trim(),
    intent: "research",
    outputStyle: mode,
    timeWindow,
    subareas: [],
    searchTerms: query.split(/\s+/).filter(Boolean),
  };

  const prompt = `
You are a research query parser.

Return JSON only. No markdown, no code fences.

Schema:
- topic: string
- intent: string
- outputStyle: string
- timeWindow: string
- subareas: string[]
- searchTerms: string[]

User query: "${query}"
Mode: "${mode}"
Time window: "${timeWindow}"
`;

  try {
    const raw = await llm.generateJson(prompt, querySchema, signal);
    if (!raw?.trim()) return fallback;

    const parsed = parseJsonObject(raw, "Query planner response");
    const subareas = stringArray(parsed, "subareas", 12);
    const searchTerms = stringArray(parsed, "searchTerms", 12);

    return {
      topic: stringValue(parsed, "topic", { required: true, maxLength: 500 }),
      intent: stringValue(parsed, "intent", { fallback: fallback.intent, maxLength: 100 }),
      outputStyle: stringValue(parsed, "outputStyle", { fallback: fallback.outputStyle, maxLength: 100 }),
      timeWindow: stringValue(parsed, "timeWindow", { fallback: fallback.timeWindow, maxLength: 100 }),
      subareas: subareas.length ? subareas : fallback.subareas,
      searchTerms: searchTerms.length ? searchTerms : fallback.searchTerms,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw err;
    console.error("Query agent failed, using fallback:", err);
    return fallback;
  }
}
