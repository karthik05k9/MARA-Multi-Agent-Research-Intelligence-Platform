import assert from "node:assert/strict";
import test from "node:test";
import { DEMO_FOLLOW_UPS, DEMO_RESULT } from "../src/data/demoResearch";

test("demo graph and insights only reference sources in the snapshot", () => {
  const sourceIds = new Set(DEMO_RESULT.sources.map((source) => source.id));

  for (const node of DEMO_RESULT.nodes) {
    assert.ok(node.sourceIds.length > 0, `${node.label} should have evidence`);
    for (const sourceId of node.sourceIds) assert.ok(sourceIds.has(sourceId), sourceId);
  }

  for (const insight of DEMO_RESULT.intelligence.insights) {
    for (const sourceId of insight.sourceIds) assert.ok(sourceIds.has(sourceId), sourceId);
  }

  for (const followUp of DEMO_FOLLOW_UPS) {
    for (const sourceId of followUp.citationIds) assert.ok(sourceIds.has(sourceId), sourceId);
  }
});

test("demo summary citation numbers resolve to sources", () => {
  const text = `${DEMO_RESULT.summary.brief}\n${DEMO_RESULT.summary.extensive}`;
  const citationNumbers = [...text.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1]));

  assert.ok(citationNumbers.length > 0);
  for (const number of citationNumbers) {
    assert.ok(number >= 1 && number <= DEMO_RESULT.sources.length, `citation ${number}`);
  }
});
