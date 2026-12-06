import { test } from "node:test";
import assert from "node:assert/strict";
import {
  opsToAguiEvents,
  opsToA2uiMessages,
  opsToMarkdown,
  validateOps,
} from "../packages/core/dist-lib/agent.js";

// Reference answers mirroring the the reference chat product Intelligent UI hands-on set
// (Not an AI App, 2026-10-08): six everyday questions, checked by hand.
const CASES = [
  {
    id: "trip",
    question: "Plan a 3-day train trip Amsterdam to Maastricht for two",
    ops: [
      { t: "p", lvl: 2 }, { t: "md", v: "Three days by train, easy pace." },
      { t: "comp", id: "days", type: "dayList", props: { items: [
        { day: "Day 1", title: "Old town", body: "Walk the squares." },
        { day: "Day 2", title: "Hills nearby", body: "Hike if dry." },
        { day: "Day 3", title: "Market morning", body: "Train home after lunch." },
      ] } },
      { t: "done" },
    ],
    expectBlocks: ["dayList"],
  },
  {
    id: "heatpump",
    question: "Explain how a heat pump heats and cools a house",
    ops: [
      { t: "p", lvl: 2 }, { t: "md", v: "1 kWh of electricity moves up to 3 kWh of outside heat indoors." },
      { t: "comp", id: "f", type: "formula", props: { expression: "1 + 3 = 4 kWh heat", result: "4" } },
      { t: "done" },
    ],
    expectBlocks: ["formula"],
  },
  {
    id: "billsplit",
    question: "Bill splitter: EUR 86.40, 4 people, 10% tip",
    compute: () => {
      const total = 86.4 * 1.1;
      return { total: total.toFixed(2), per: (total / 4).toFixed(2) };
    },
    ops: null, // built below from compute()
    expectBlocks: ["formula"],
  },
  {
    id: "savings",
    question: "Savings calculator: EUR 200/month, 20 years, 5%",
    compute: () => {
      const r = 0.05 / 12;
      const n = 20 * 12;
      const fv = 200 * (((1 + r) ** n - 1) / r);
      return { total: Math.round(fv).toLocaleString("en-US") };
    },
    ops: null,
    expectBlocks: ["formula"],
  },
  {
    id: "compare",
    question: "Compare Amsterdam to Paris by train, car, plane",
    ops: [
      { t: "p", lvl: 2 }, { t: "md", v: "Three ways compared." },
      { t: "table", head: ["", "Train", "Car", "Plane"], rows: [
        ["Time", "3h20", "6h", "1h20"],
        ["Cost", "79", "120", "149"],
      ] },
      { t: "done" },
    ],
    expectBlocks: [],
  },
  {
    id: "capital",
    question: "What is the capital of Australia?",
    ops: [
      { t: "p", lvl: 0 }, { t: "md", v: "Canberra." }, { t: "done" },
    ],
    expectBlocks: [], // form choice: plain text only, no components
    textOnly: true,
  },
];

function buildOps(testCase) {
  if (testCase.ops) return testCase.ops;
  const nums = testCase.compute();
  const result = testCase.id === "billsplit" ? `€${nums.per} per person (€${nums.total} total)` : `€${nums.total}`;
  return [
    { t: "p", lvl: 2 }, { t: "md", v: testCase.question },
    { t: "comp", id: "calc", type: "formula", props: {
      expression: testCase.id === "billsplit" ? "86.40 × 1.10 ÷ 4" : "200/month, 20y, 5%",
      result,
      assumptions: testCase.id === "billsplit" ? ["10% tip included"] : ["5% annual return, before tax"],
    } },
    { t: "done" },
  ];
}

for (const testCase of CASES) {
  test(`P9-21 six-question: ${testCase.id}`, () => {
    const ops = buildOps(testCase);
    const { ops: valid, issues } = validateOps(ops);
    assert.deepEqual(issues.filter((i) => i.message.includes("unknown")), []);
    const blocks = valid.filter((o) => o.t === "comp").map((o) => o.type);
    assert.deepEqual(blocks, testCase.expectBlocks);
    if (testCase.textOnly) assert.equal(valid.some((o) => o.t === "comp"), false);
    if (testCase.id === "billsplit") {
      const nums = testCase.compute();
      assert.equal(nums.total, "95.04");
      assert.equal(nums.per, "23.76");
      assert.match(opsToMarkdown(valid), /23\.76/);
    }
    if (testCase.id === "savings") {
      assert.match(opsToMarkdown(valid), /82,207/);
    }
    const a2ui = opsToA2uiMessages(valid, { surfaceId: `six-${testCase.id}` });
    assert.equal(a2ui[0].version, "1.0");
    const events = opsToAguiEvents(valid, { threadId: "six", runId: testCase.id });
    assert.equal(events[0].type, "RUN_STARTED");
    assert.equal(events.at(-1).type, "RUN_FINISHED");
  });
}
