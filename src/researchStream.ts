import type { ResearchStreamEvent } from "./types/researchResult";

function parseEvent(block: string): ResearchStreamEvent | null {
  const data = block
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  if (!data) return null;

  const value: unknown = JSON.parse(data);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid research stream event");
  }
  const candidate = value as Record<string, unknown>;
  if (!["progress", "result", "error"].includes(String(candidate.type))) {
    throw new Error("Unknown research stream event");
  }
  return value as ResearchStreamEvent;
}

export async function readResearchEventStream(
  response: Response,
  onEvent: (event: ResearchStreamEvent) => void
) {
  if (!response.body) throw new Error("The research stream was unavailable.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });

    let boundary = buffer.search(/\r?\n\r?\n/);
    while (boundary >= 0) {
      const block = buffer.slice(0, boundary);
      const separator = buffer.slice(boundary).match(/^\r?\n\r?\n/)?.[0] ?? "\n\n";
      buffer = buffer.slice(boundary + separator.length);
      const event = parseEvent(block);
      if (event) onEvent(event);
      boundary = buffer.search(/\r?\n\r?\n/);
    }

    if (done) break;
  }

  const finalEvent = parseEvent(buffer);
  if (finalEvent) onEvent(finalEvent);
}
