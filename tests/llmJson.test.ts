import assert from "node:assert/strict";
import test from "node:test";
import {
  numberArray,
  objectArray,
  parseJsonObject,
  stringArray,
  stringValue,
} from "../server/llm/json";

test("parses fenced JSON and validates typed values", () => {
  const parsed = parseJsonObject(
    "```json\n" +
    '{"title":"  Finding  ","labels":["one",2,"two"],"numbers":[1,"2",3],"items":[{"id":1},null,[]]}' +
    "\n```"
  );

  assert.equal(stringValue(parsed, "title", { required: true }), "Finding");
  assert.deepEqual(stringArray(parsed, "labels"), ["one", "two"]);
  assert.deepEqual(numberArray(parsed, "numbers"), [1, 3]);
  assert.deepEqual(objectArray(parsed, "items"), [{ id: 1 }]);
});

test("rejects non-object and missing required LLM values", () => {
  assert.throws(() => parseJsonObject("[]"), /JSON object/);
  assert.throws(() => stringValue({}, "answer", { required: true }), /non-empty string/);
});
