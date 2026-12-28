import assert from "node:assert/strict";
import test from "node:test";
import { normalizeGroundedCitations } from "../server/agents/groundedFollowUpAgent";
import type { NormalizedSource } from "../shared/research";

function source(id: string): NormalizedSource {
  return {
    id,
    type: "paper",
    title: `Source ${id}`,
    url: `https://example.com/${id}`,
    source: "Test",
    publishedAt: "2025-01-01T00:00:00.000Z",
    snippet: "Evidence",
    tags: [],
    relevance: 1,
    freshness: 1,
  };
}

test("renumbers inline citations to match the displayed source list", () => {
  const sources = ["one", "two", "three", "four", "five"].map(source);
  const result = normalizeGroundedCitations(
    "The first claim uses [5], while the second uses [2].",
    [2, 5],
    sources
  );

  assert.equal(result.answer, "The first claim uses [1], while the second uses [2].");
  assert.deepEqual(result.citationIds, ["five", "two"]);
});

test("removes references to source numbers that do not exist", () => {
  const result = normalizeGroundedCitations("Supported [1], unavailable [9].", [1, 9], [source("one")]);

  assert.equal(result.answer, "Supported [1], unavailable .");
  assert.deepEqual(result.citationIds, ["one"]);
});
