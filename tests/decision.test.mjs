import assert from "node:assert/strict";
import test from "node:test";
import { SurfaceRuntime, surfaceViewToText, compileSurface } from "@intelligent-ui/core";
import {
  calculateDecision,
  createDecisionSurface,
  EXAMPLE_DECISION,
  MAX_BUDGET_CENTS,
  MAX_QUANTITY,
  renderDecisionMarkdown,
  SELECT_PLAN_ACTION,
  validateDecisionCase,
} from "@intelligent-ui/decision-kit";
import { parseObservations, parseRates, summarizeObservations } from "../evals/metrics.mjs";
import { TASKS } from "../evals/tasks.mjs";
import { evaluateGenerations } from "../evals/generations.mjs";

function walk(nodes, tag) {
  return nodes.flatMap((node) =>
    node.kind === "element"
      ? [...(node.tag === tag ? [node] : []), ...walk(node.children, tag)]
      : [],
  );
}

function nodeText(node) {
  return node.kind === "text" ? node.text : (node.children ?? []).map(nodeText).join("");
}

test("plan costs include seats and only usage above the allowance", () => {
  const result = calculateDecision(EXAMPLE_DECISION);
  assert.deepEqual(
    result.rows.map((row) => row.totalCents),
    [245000, 256000, 348000],
  );
  assert.equal(result.recommendedId, "starter");
  assert.equal(
    calculateDecision(EXAMPLE_DECISION, { seats: 12, units: 1200, budgetCents: 0 }).recommendedId,
    null,
  );
  const tie = {
    ...EXAMPLE_DECISION,
    plans: [EXAMPLE_DECISION.plans[0], { ...EXAMPLE_DECISION.plans[0], id: "tie" }],
  };
  assert.equal(calculateDecision(tie).recommendedId, "starter");
  assert.throws(() => calculateDecision(EXAMPLE_DECISION, { seats: -1, units: 0, budgetCents: 0 }));
  assert.throws(() =>
    validateDecisionCase({ ...EXAMPLE_DECISION, plans: [tie.plans[0], tie.plans[0]] }),
  );
});

test("interactive calculations follow edits and send the selected inputs to the host", () => {
  let view;
  const intents = [];
  const runtime = new SurfaceRuntime({
    renderer: {
      render(next) {
        view = next;
      },
    },
    host: {
      capabilities: { actions: [SELECT_PLAN_ACTION] },
      onAction: (intent) => intents.push(intent),
    },
  });
  const source = createDecisionSurface(EXAMPLE_DECISION, { selection: "host" });
  assert.deepEqual(compileSurface(source, { final: true }).diagnostics, []);
  assert.deepEqual(runtime.setSource(source), []);
  const inputs = walk(view.children, "input");
  inputs[0].events.input({ type: "input", value: "20", preventDefault() {} });
  inputs[1].events.input({ type: "input", value: "4000", preventDefault() {} });
  inputs[2].events.input({ type: "input", value: "10000", preventDefault() {} });
  const expected = calculateDecision(EXAMPLE_DECISION, {
    seats: 20,
    units: 4000,
    budgetCents: 1000000,
  });
  const index = EXAMPLE_DECISION.plans.findIndex((plan) => plan.id === expected.recommendedId);
  walk(view.children, "button")[index].events.click({ type: "click", preventDefault() {} });
  assert.deepEqual(intents[0], {
    name: "select_plan",
    args: { planId: expected.recommendedId, seats: 20, units: 4000, budgetCents: 1000000 },
  });
  assert.match(surfaceViewToText(view), /Recommendation/);
  assert.match(renderDecisionMarkdown(EXAMPLE_DECISION), /CNY 2450.00/);
  runtime.destroy();
});

test("five plans and local selection compile with quoted labels", () => {
  const scenario = {
    ...EXAMPLE_DECISION,
    title: 'Plans "A" & B',
    plans: [
      ...EXAMPLE_DECISION.plans,
      ...EXAMPLE_DECISION.plans
        .slice(0, 2)
        .map((plan, index) => ({ ...plan, id: `extra${index}`, name: `Plan "${index}"` })),
    ],
  };
  let view;
  const runtime = new SurfaceRuntime({
    renderer: {
      render(next) {
        view = next;
      },
    },
  });
  assert.deepEqual(runtime.setSource(createDecisionSurface(scenario)), []);
  walk(view.children, "button")[0].events.click({ type: "click", preventDefault() {} });
  assert.equal(runtime.getState().selected, "starter");
  assert.match(surfaceViewToText(view), /Selected plan: starter/);
  runtime.destroy();
});

test("interactive totals match calculations across plan counts and boundary inputs", () => {
  const money = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  for (let count = 2; count <= 5; count += 1) {
    for (const inputs of [
      { seats: 0, units: 0, budgetCents: 0 },
      { seats: 1, units: 1500, budgetCents: 160000 },
      { seats: MAX_QUANTITY, units: MAX_QUANTITY, budgetCents: MAX_BUDGET_CENTS },
    ]) {
      const scenario = {
        ...EXAMPLE_DECISION,
        defaults: inputs,
        plans: Array.from({ length: count }, (_, index) => ({
          id: `plan${index}`,
          name: `Plan ${index}`,
          baseCents: 10001 + index,
          seatCents: index === 0 ? 100000000 : 101 + index,
          includedUnits: 500 * index,
          unitCents: index === 1 ? 100000000 : 33 + index,
        })),
      };
      const expected = calculateDecision(scenario);
      let view;
      const runtime = new SurfaceRuntime({
        locale: "en-US",
        renderer: {
          render(next) {
            view = next;
          },
        },
      });
      assert.deepEqual(runtime.setSource(createDecisionSurface(scenario)), []);
      const rows = walk(view.children, "tr").slice(1);
      assert.equal(rows.length, count);
      for (const [index, row] of expected.rows.entries()) {
        assert.ok(nodeText(rows[index]).includes(`CNY ${money.format(row.totalCents / 100)}`));
      }
      runtime.destroy();
    }
  }
});

test("synthetic tasks have stable unique IDs", () => {
  assert.equal(TASKS.length, 100);
  assert.equal(new Set(TASKS.map((task) => task.id)).size, 100);
});

test("observation summaries pair matching runs and reject duplicate records", () => {
  const base = { caseId: TASKS[0].id, runId: "1", model: "test", success: true, completionMs: 100 };
  const lines = [
    { ...base, variant: "markdown" },
    { ...base, variant: "core", completionMs: 75 },
  ]
    .map(JSON.stringify)
    .join("\n");
  const ids = new Set(TASKS.map((task) => task.id));
  const [summary] = summarizeObservations(parseObservations(lines, ids));
  assert.equal(summary.pairedCount, 1);
  assert.equal(summary.pairedSuccessfulTimeReduction, 0.25);
  assert.throws(() => parseObservations(`${lines}\n${lines}`, ids), /Duplicate/);
});

test("external generations distinguish compilable surfaces from plain text", () => {
  const base = { caseId: TASKS[0].id, runId: "1", model: "test", variant: "core" };
  const ids = new Set(TASKS.map((task) => task.id));
  const good = evaluateGenerations(
    JSON.stringify({ ...base, text: '<Metric label="Count" value={2} />' }),
    ids,
  );
  assert.equal(good[0].validRate, 1);
  const bad = evaluateGenerations(JSON.stringify({ ...base, text: "Only prose" }), ids);
  assert.equal(bad[0].validRate, 0);
});

test("cost per success includes failed attempts and requires complete token data", () => {
  const rows = [
    { model: "test", variant: "core", success: true, inputTokens: 100, outputTokens: 50 },
    { model: "test", variant: "core", success: false, inputTokens: 100, outputTokens: 50 },
  ];
  const rates = parseRates(
    '{"currency":"USD","models":{"test":{"inputPerMillion":2,"outputPerMillion":8}}}',
  );
  const [summary] = summarizeObservations(rows, rates);
  assert.equal(summary.variants.core.costPerSuccessfulTask, 0.0012);
  assert.equal(summary.variants.markdown.costPerSuccessfulTask, null);
  assert.equal(
    summarizeObservations([...rows, { ...rows[0], outputTokens: undefined }], rates)[0].variants
      .core.costPerSuccessfulTask,
    null,
  );
  assert.throws(() =>
    parseRates('{"currency":"USD","models":{"test":{"inputPerMillion":-1,"outputPerMillion":8}}}'),
  );
});
