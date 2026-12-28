import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import dotenv from "dotenv";
import { createApp } from "../server/app";
import type { ResearchResult, ResearchStreamEvent } from "../shared/research";
import { readResearchEventStream } from "../src/researchStream";

dotenv.config();

const query =
  process.env.MARA_SMOKE_QUERY ??
  "How are multi-agent AI systems evaluated for reliability and coordination?";
const app = createApp();
const server = app.listen(0, "127.0.0.1");
await new Promise<void>((resolve) => server.once("listening", resolve));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

try {
  const response = await fetch(`${baseUrl}/api/research/query/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, maxResults: 5 }),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/event-stream/);

  const progressSteps: number[] = [];
  let result: ResearchResult | null = null;
  await readResearchEventStream(response, (event: ResearchStreamEvent) => {
    if (event.type === "progress") {
      progressSteps.push(event.progress.step);
      process.stdout.write(`[${event.progress.stage}] ${event.progress.message}\n`);
    } else if (event.type === "result") {
      result = event.result;
    } else {
      throw new Error(event.error);
    }
  });

  assert.ok(result, "stream should return a research result");
  const completedResult = result as ResearchResult;
  assert.deepEqual([...new Set(progressSteps)], [0, 1, 2, 3, 4]);
  assert.ok(completedResult.sources.length > 0, "live retrieval should return sources");
  assert.ok(completedResult.nodes.length > 0, "research should return evidence graph nodes");
  if (process.env.REQUIRE_LLM === "true") {
    assert.equal(completedResult.intelligence.usedLLM, true, "configured LLM synthesis should complete");
  }

  const sourceIds = new Set(completedResult.sources.map((source) => source.id));
  for (const source of completedResult.sources) {
    assert.equal("raw" in source, false, "raw provider payloads must not reach clients");
  }
  for (const node of completedResult.nodes) {
    for (const sourceId of node.sourceIds) assert.ok(sourceIds.has(sourceId));
  }

  const followUpResponse = await fetch(`${baseUrl}/api/research/follow-up`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question: "What reliability gaps are most important in this evidence?",
      originalQuery: completedResult.query,
      sources: completedResult.sources.slice(0, 20),
      history: [],
    }),
  });
  assert.equal(followUpResponse.status, 200);
  const followUp = await followUpResponse.json() as {
    answer?: unknown;
    citationIds?: unknown;
  };
  assert.ok(typeof followUp.answer === "string" && followUp.answer.trim());
  assert.ok(Array.isArray(followUp.citationIds));
  for (const citationId of followUp.citationIds) {
    assert.ok(sourceIds.has(String(citationId)), `unknown citation ${citationId}`);
  }

  process.stdout.write(JSON.stringify({
    query: completedResult.query,
    sources: completedResult.sources.length,
    concepts: completedResult.nodes.length,
    insights: completedResult.intelligence.insights.length,
    usedLLM: completedResult.intelligence.usedLLM,
    partialAgents: completedResult.intelligence.agentRuns
      .filter((agent) => agent.status !== "completed")
      .map((agent) => agent.name),
    followUpCitations: followUp.citationIds.length,
  }, null, 2));
  process.stdout.write("\n");
} finally {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}
