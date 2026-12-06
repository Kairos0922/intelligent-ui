import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCK_CATALOG, opsToMarkdown } from "../packages/core/dist-lib/agent.js";

test("P9-11 every catalog block has a non-empty text fallback", () => {
  assert.equal(BLOCK_CATALOG.length, 33);
  for (const block of BLOCK_CATALOG) {
    const md = opsToMarkdown([{ t: "comp", id: "c1", type: block.type, props: {} }, { t: "done" }]);
    assert.ok(md.includes(`[Interactive ${block.type}`), `${block.type} fallback missing`);
  }
});

test("P9-11 data-bearing fallbacks carry the readable content", () => {
  const chart = opsToMarkdown([
    { t: "comp", id: "c1", type: "chart", props: { title: "Trend", series: [{ name: "Rev", values: [10, 20] }] } },
    { t: "done" },
  ]);
  assert.match(chart, /Rev: 10, 20/);

  const list = opsToMarkdown([
    { t: "comp", id: "c2", type: "checklist", props: { items: [{ label: "Pack bags", done: true }, { label: "Book train" }] } },
    { t: "done" },
  ]);
  assert.match(list, /\[x\] Pack bags/);
  assert.match(list, /\[ \] Book train/);

  const code = opsToMarkdown([
    { t: "comp", id: "c3", type: "code", props: { code: "const x = 1;" } },
    { t: "done" },
  ]);
  assert.match(code, /const x = 1;/);
});

test("P9-14 deleted blocks disappear from text fallback", () => {
  const md = opsToMarkdown([
    { t: "comp", id: "c9", type: "card", props: { title: "Gone" } },
    { t: "del", id: "c9" },
    { t: "done" },
  ]);
  assert.ok(!md.includes("Gone"), `deleted card leaked into fallback: ${md}`);
});
