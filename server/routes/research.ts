import { Router } from "express";
import type { Request, Response } from "express";
import type {
  NormalizedSource,
  ResearchStreamEvent,
  SourceType,
} from "../../shared/research";
import { answerFromRetrievedSources } from "../agents/groundedFollowUpAgent";
import { runResearch } from "../research/runResearch";

const router = Router();
const MAX_QUERY_LENGTH = 500;
const MAX_FOLLOW_UP_SOURCES = 30;
const MAX_HISTORY_MESSAGES = 12;
const MAX_SNIPPET_LENGTH = 4_000;
const SOURCE_TYPES = new Set<SourceType>(["paper", "article", "news", "repo", "model"]);

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function parseResearchRequest(req: Request, res: Response) {
  const query = String(req.body?.query ?? "").trim();
  const maxResultsRaw = Number(req.body?.maxResults ?? 10);
  const maxResults = Number.isFinite(maxResultsRaw)
    ? Math.max(1, Math.min(maxResultsRaw, 25))
    : 10;

  if (!query) {
    res.status(400).json({ error: "query is required" });
    return null;
  }
  if (query.length > MAX_QUERY_LENGTH) {
    res.status(400).json({ error: `query must be at most ${MAX_QUERY_LENGTH} characters` });
    return null;
  }
  return { query, maxResults };
}

function parseSource(value: unknown): NormalizedSource | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  const id = String(candidate.id ?? "").trim();
  const title = String(candidate.title ?? "").trim();
  const type = String(candidate.type ?? "") as SourceType;
  if (!id || !title || !SOURCE_TYPES.has(type)) return null;

  return {
    id: id.slice(0, 200),
    type,
    title: title.slice(0, 500),
    url: String(candidate.url ?? "").slice(0, 2_000),
    source: String(candidate.source ?? "").slice(0, 200),
    publishedAt: String(candidate.publishedAt ?? "").slice(0, 100),
    snippet: String(candidate.snippet ?? "").slice(0, MAX_SNIPPET_LENGTH),
    tags: Array.isArray(candidate.tags)
      ? candidate.tags.map(String).map((tag) => tag.slice(0, 100)).slice(0, 20)
      : [],
    relevance: Number.isFinite(Number(candidate.relevance)) ? Number(candidate.relevance) : 0,
    freshness: Number.isFinite(Number(candidate.freshness)) ? Number(candidate.freshness) : 0,
  };
}

function sendEvent(res: Response, event: ResearchStreamEvent) {
  if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
}

router.post("/research/query", async (req, res) => {
  const request = parseResearchRequest(req, res);
  if (!request) return;
  const controller = new AbortController();
  req.once("aborted", () => controller.abort());

  try {
    res.json(await runResearch({ ...request, signal: controller.signal }));
  } catch (error) {
    console.error("POST /api/research/query failed:", error);
    res.status(500).json({ error: errorMessage(error, "Failed to build research result") });
  }
});

router.post("/research/query/stream", async (req, res) => {
  const request = parseResearchRequest(req, res);
  if (!request) return;

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();
  const controller = new AbortController();
  const abortDisconnectedRequest = () => {
    if (!res.writableEnded) controller.abort();
  };
  res.on("close", abortDisconnectedRequest);

  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(": keep-alive\n\n");
  }, 15_000);

  try {
    const result = await runResearch({
      ...request,
      signal: controller.signal,
      onProgress: (progress) => sendEvent(res, { type: "progress", progress }),
    });
    sendEvent(res, { type: "result", result });
  } catch (error) {
    console.error("POST /api/research/query/stream failed:", error);
    sendEvent(res, {
      type: "error",
      error: errorMessage(error, "Failed to build research result"),
    });
  } finally {
    clearInterval(heartbeat);
    res.off("close", abortDisconnectedRequest);
    if (!res.writableEnded) res.end();
  }
});

router.post("/research/follow-up", async (req, res) => {
  try {
    const question = String(req.body?.question ?? "").trim();
    const originalQuery = String(req.body?.originalQuery ?? "").trim().slice(0, MAX_QUERY_LENGTH);
    if (!question) {
      res.status(400).json({ error: "question is required" });
      return;
    }
    if (question.length > MAX_QUERY_LENGTH) {
      res.status(400).json({ error: `question must be at most ${MAX_QUERY_LENGTH} characters` });
      return;
    }

    const sources = (Array.isArray(req.body?.sources) ? req.body.sources : [])
      .slice(0, MAX_FOLLOW_UP_SOURCES)
      .map(parseSource)
      .filter((source): source is NormalizedSource => source !== null);
    const history = (Array.isArray(req.body?.history) ? req.body.history : [])
      .slice(-MAX_HISTORY_MESSAGES)
      .map((message: unknown) => {
        const candidate = message && typeof message === "object"
          ? message as Record<string, unknown>
          : {};
        return {
          role: candidate.role === "assistant" ? "assistant" as const : "user" as const,
          content: String(candidate.content ?? "").slice(0, 2_000),
        };
      });

    const answer = await answerFromRetrievedSources(question, originalQuery, sources, history);
    res.json(answer);
  } catch (error) {
    console.error("POST /api/research/follow-up failed:", error);
    res.status(500).json({
      error: errorMessage(error, "Failed to answer from retrieved documents"),
    });
  }
});

export default router;
