import assert from "node:assert/strict";
import test from "node:test";
import type { ResearchStreamEvent } from "../shared/research";
import { readResearchEventStream } from "../src/researchStream";

test("parses server-sent research events split across network chunks", async () => {
  const encoder = new TextEncoder();
  const chunks = [
    'data: {"type":"progress","progress":{"step":0,"stage":"planning",',
    '"message":"Planning"}}\n\n: keep-alive\n\n',
    'data: {"type":"error","error":"example"}\n\n',
  ];
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  const events: ResearchStreamEvent[] = [];

  await readResearchEventStream(new Response(stream), (event) => events.push(event));

  assert.equal(events.length, 2);
  assert.equal(events[0].type, "progress");
  assert.equal(events[1].type, "error");
});
