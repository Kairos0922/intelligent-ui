#!/usr/bin/env node
/**
 * Runtime perf baseline for the optimization plan (task P0-06).
 *
 * Requires a built core package at packages/core/dist-lib/agent.js.
 * Measures DOM-free paths only: NDJSON validation and fence
 * extraction at several chunk sizes. The script throws when the
 * extracted op count differs between chunk sizes.
 */
import { createIuiExtractor, validateNdjson } from "../packages/core/dist-lib/agent.js";

const lineCount = 2000;
const lines = [];
for (let i = 0; i < lineCount; i += 1) {
  lines.push(
    JSON.stringify({
      t: "p",
      v: `Synthetic prose line ${i} with enough text to resemble a model answer paragraph in a real stream.`,
    }),
  );
}
const ndjson = `${lines.join("\n")}\n`;
const fenced = "```iui\n" + ndjson + "```\n";

function measure(label, run) {
  const start = performance.now();
  const result = run();
  const ms = performance.now() - start;
  console.log(`${label}\tms=${ms.toFixed(1)}\t${result}`);
  return ms;
}

measure("validate_ndjson", () => {
  const result = validateNdjson(ndjson, { maxOps: 10000 });
  return `ops=${result.ops.length} issues=${result.issues.length}`;
});

for (const chunkSize of [1, 7, 64, 0]) {
  const label = chunkSize === 0 ? "extractor_whole" : `extractor_chunk_${chunkSize}`;
  measure(label, () => {
    let ops = 0;
    const extractor = createIuiExtractor(
      {
        onOp: () => {
          ops += 1;
        },
      },
      { maxOps: 10000 },
    );
    if (chunkSize === 0) {
      extractor.push(fenced);
    } else {
      for (let i = 0; i < fenced.length; i += chunkSize) {
        extractor.push(fenced.slice(i, i + chunkSize));
      }
    }
    extractor.end();
    if (ops !== lineCount) {
      throw new Error(`${label} extracted ${ops} ops, expected ${lineCount}`);
    }
    return `ops=${ops} chars=${fenced.length}`;
  });
}
