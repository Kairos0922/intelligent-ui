import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { createIuiExtractor } from "../packages/core/dist-lib/agent.js";

function runExtractor(text, chunkSizes) {
  const ops = [];
  const textParts = [];
  const extractor = createIuiExtractor({
    onOp: (op) => ops.push(op),
    onText: (chunk) => textParts.push(chunk),
  });
  if (chunkSizes === null) {
    extractor.push(text);
  } else {
    let offset = 0;
    let stepIndex = 0;
    while (offset < text.length) {
      const size = chunkSizes[stepIndex % chunkSizes.length];
      extractor.push(text.slice(offset, offset + size));
      offset += size;
      stepIndex += 1;
    }
  }
  extractor.end();
  return { ops, text: textParts.join("") };
}

const lineArb = fc.stringMatching(/^[a-zA-Z0-9 ]{0,40}$/);

test("extractor result does not depend on chunk splits", () => {
  fc.assert(
    fc.property(
      fc.array(lineArb, { maxLength: 4 }),
      fc.array(lineArb, { maxLength: 4 }),
      fc.array(lineArb, { minLength: 1, maxLength: 4 }),
      fc.array(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 6 }),
      (before, opTexts, after, chunkSizes) => {
        const ops = opTexts.map((value, index) =>
          index % 2 === 0 ? { t: "p", v: value } : { t: "md", v: value },
        );
        const answer =
          before.join("\n") +
          (before.length > 0 ? "\n" : "") +
          "```iui\n" +
          ops.map((op) => JSON.stringify(op)).join("\n") +
          "\n```\n" +
          after.join("\n");
        const whole = runExtractor(answer, null);
        const chunked = runExtractor(answer, chunkSizes);
        assert.deepEqual(chunked.ops, whole.ops);
        assert.equal(chunked.text, whole.text);
      },
    ),
    { seed: 20261206, numRuns: 150 },
  );
});
