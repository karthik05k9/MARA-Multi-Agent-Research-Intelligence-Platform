import assert from "node:assert/strict";
import test from "node:test";
import type { NormalizedSource } from "../shared/research";
import { dedupeAndSortSources, scoreRelevance } from "../server/utils/normalize";

function source(overrides: Partial<NormalizedSource>): NormalizedSource {
  return {
    id: "source",
    type: "paper",
    title: "Reliable multi-agent evaluation",
    url: "https://example.com/research",
    source: "Test",
    publishedAt: "2025-01-01T00:00:00.000Z",
    snippet: "Short abstract",
    tags: ["evaluation"],
    relevance: 0.5,
    freshness: 0.5,
    ...overrides,
  };
}

test("deduplicates tracking URL variants and merges useful metadata", () => {
  const results = dedupeAndSortSources([
    source({ id: "first", url: "https://example.com/research?utm_source=newsletter", tags: ["agents"] }),
    source({
      id: "second",
      url: "https://example.com/research",
      snippet: "A longer and more informative abstract",
      tags: ["reliability"],
      relevance: 0.9,
    }),
  ]);

  assert.equal(results.length, 1);
  assert.equal(results[0].id, "second");
  assert.equal(results[0].snippet, "A longer and more informative abstract");
  assert.deepEqual(new Set(results[0].tags), new Set(["agents", "reliability"]));
});

test("relevance scoring ignores common query filler words", () => {
  const relevant = scoreRelevance(
    "Evaluation methods for reliable multi-agent coordination",
    "How are multi-agent systems evaluated for reliability and coordination?"
  );
  const unrelated = scoreRelevance(
    "A recipe for sourdough bread",
    "How are multi-agent systems evaluated for reliability and coordination?"
  );

  assert.ok(relevant > unrelated);
  assert.ok(relevant > 0.3);
});
