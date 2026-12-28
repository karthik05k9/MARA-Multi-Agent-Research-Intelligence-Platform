import type { JsonLLM } from "./types";
import { fetchWithTimeout } from "../utils/fetchWithTimeout";

function getEnv(name: string): string | undefined {
  const value = process.env[name];
  return value?.trim() || undefined;
}

function withSchemaHint(prompt: string, schema?: Record<string, unknown>): string {
  if (!schema) return prompt;
  return `${prompt}\n\nReturn JSON that matches this schema exactly:\n${JSON.stringify(schema, null, 2)}`;
}

function extractGeminiText(data: any): string {
  return (data?.candidates?.[0]?.content?.parts ?? [])
    .map((p: any) => p?.text ?? "")
    .join("")
    .trim();
}

function extractOpenAIText(data: any): string {
  return data?.choices?.[0]?.message?.content?.trim?.() ?? "";
}

function extractAnthropicText(data: any): string {
  return (data?.content ?? [])
    .map((part: any) => part?.text ?? "")
    .join("")
    .trim();
}

function abortError() {
  const error = new Error("Request aborted");
  error.name = "AbortError";
  return error;
}

async function retryDelay(milliseconds: number, signal?: AbortSignal | null) {
  if (signal?.aborted) throw abortError();
  await new Promise<void>((resolve, reject) => {
    const cleanup = () => signal?.removeEventListener("abort", onAbort);
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, milliseconds);
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(abortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function requestJson(url: string, init: RequestInit) {
  const retryableStatuses = new Set([408, 429, 500, 502, 503, 504]);
  let lastResponse: Response | null = null;
  let lastData: any = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetchWithTimeout(url, init, 45_000);
    const data = await response.json().catch(() => ({}));
    lastResponse = response;
    lastData = data;
    if (response.ok || !retryableStatuses.has(response.status) || attempt === 2) {
      return { response, data };
    }

    const retryAfter = Number(response.headers.get("retry-after"));
    const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
      ? Math.min(retryAfter * 1_000, 5_000)
      : 750 * (2 ** attempt);
    await retryDelay(delayMs, init.signal);
  }

  return { response: lastResponse!, data: lastData };
}

export function createLLMClient(): JsonLLM {
  const provider = (getEnv("LLM_PROVIDER") ?? "gemini").toLowerCase();
  const apiKey = getEnv("LLM_API_KEY");
  const model =
    getEnv("LLM_MODEL") ??
    (provider === "openai" ? "gpt-4o-mini" : provider === "anthropic" ? "claude-3-5-sonnet-latest" : "gemini-2.5-flash");
  const baseUrl =
    getEnv("LLM_BASE_URL") ??
    getEnv("LLM_URL") ??
    (provider === "openai"
      ? "https://api.openai.com/v1"
      : provider === "anthropic"
        ? "https://api.anthropic.com"
        : "");

  if (!apiKey) throw new Error("LLM_API_KEY is required");

  return {
    async generateJson(prompt: string, schema?: Record<string, unknown>, signal?: AbortSignal) {
      const finalPrompt = withSchemaHint(prompt, schema);

      if (provider === "gemini") {
        const url = new URL(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
        );
        url.searchParams.set("key", apiKey);

        const { response: res, data } = await requestJson(url.toString(), {
          method: "POST",
          signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: finalPrompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.2,
            },
          }),
        });
        if (!res.ok) {
          throw new Error(`Gemini request failed: ${res.status}`);
        }

        const text = extractGeminiText(data);
        if (!text) {
          return "";
        }

        return text;
      }

      if (provider === "openai") {
        const url = `${baseUrl.replace(/\/$/, "")}/chat/completions`;

        const { response: res, data } = await requestJson(url, {
          method: "POST",
          signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            response_format: { type: "json_object" },
            messages: [{ role: "user", content: finalPrompt }],
          }),
        });
        if (!res.ok) {
          throw new Error(`OpenAI request failed: ${res.status}`);
        }

        return extractOpenAIText(data);
      }

      if (provider === "anthropic") {
        const url = `${baseUrl.replace(/\/$/, "")}/v1/messages`;

        const { response: res, data } = await requestJson(url, {
          method: "POST",
          signal,
          headers: {
            "Content-Type": "application/json",
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model,
            max_tokens: 1024,
            temperature: 0.2,
            system: "Return JSON only.",
            messages: [{ role: "user", content: finalPrompt }],
          }),
        });
        if (!res.ok) {
          throw new Error(`Anthropic request failed: ${res.status}`);
        }

        return extractAnthropicText(data);
      }

      throw new Error(`Unsupported LLM_PROVIDER: ${provider}`);
    },
  };
}
