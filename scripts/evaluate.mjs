import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { recommendRepresentation, SurfaceRuntime } from "@intelligent-ui/core";
import {
  calculateDecision,
  createDecisionSurface,
  EXAMPLE_DECISION,
} from "@intelligent-ui/decision-kit";
import { TASKS } from "../evals/tasks.mjs";
import { parseObservations, parseRates, summarizeObservations } from "../evals/metrics.mjs";
import { evaluateGenerations } from "../evals/generations.mjs";

function walk(nodes, tag) {
  return nodes.flatMap((node) =>
    node.kind === "element"
      ? [...(node.tag === tag ? [node] : []), ...walk(node.children, tag)]
      : [],
  );
}

function text(node) {
  return node.kind === "text" ? node.text : (node.children ?? []).map(text).join("");
}

const mismatches = [];
const samples = [];
let decisions = 0;
for (const task of TASKS) {
  const choice = recommendRepresentation(task.signals);
  if (choice.representation !== task.expected) mismatches.push({ id: task.id, choice });
  if (!task.decision) continue;
  decisions += 1;
  const scenario = { ...EXAMPLE_DECISION, defaults: task.decision };
  const expected = calculateDecision(scenario);
  let view;
  const intents = [];
  const runtime = new SurfaceRuntime({
    renderer: {
      render(next) {
        view = next;
      },
    },
    host: {
      capabilities: { actions: [{ name: "select_plan", risk: "read" }] },
      onAction(intent) {
        intents.push(intent);
      },
    },
  });
  const start = performance.now();
  const source = createDecisionSurface(scenario, { selection: "host" });
  const diagnostics = runtime.setSource(source);
  samples.push(performance.now() - start);
  const rows = walk(view.children, "tr").slice(1);
  const money = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const correct =
    rows.length === expected.rows.length &&
    expected.rows.every((row, index) =>
      text(rows[index]).includes(`${scenario.currency} ${money.format(row.totalCents / 100)}`),
    );
  const recommendation = expected.recommendedId
    ? expected.rows.find((row) => row.id === expected.recommendedId)?.name
    : "No plan is within budget";
  const buttons = walk(view.children, "button");
  if (expected.recommendedId) {
    const index = scenario.plans.findIndex((plan) => plan.id === expected.recommendedId);
    buttons[index]?.events?.click?.({ type: "click", preventDefault() {} });
    if (intents[0]?.args.planId !== expected.recommendedId)
      mismatches.push({ id: task.id, error: "selection" });
  }
  if (diagnostics.length || !correct || !text(view.children[0]).includes(recommendation ?? "")) {
    mismatches.push({ id: task.id, error: "surface mismatch", diagnostics });
  }
  runtime.destroy();
}

const sorted = samples.sort((a, b) => a - b);
const report = {
  syntheticTasks: TASKS.length,
  taskFamilies: new Set(TASKS.map((task) => task.family)).size,
  policyMatches: TASKS.length - mismatches.filter((item) => item.choice).length,
  decisionSurfaces: decisions,
  localCompileAndRenderMs: {
    p50: sorted[Math.ceil(sorted.length * 0.5) - 1],
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
  },
  mismatches,
  evidence: "Synthetic deterministic checks only. No model or human task outcomes were measured.",
};
const ids = new Set(TASKS.map((task) => task.id));
const ratesFlag = process.argv.indexOf("--rates");
let rates;
if (ratesFlag >= 0) {
  const path = process.argv[ratesFlag + 1];
  if (!path || path.startsWith("--") || !process.argv.includes("--observations")) {
    throw new Error("--rates requires a JSON file and --observations");
  }
  rates = parseRates(await readFile(path, "utf8"));
}
for (const flagName of ["--observations", "--generations"]) {
  const flag = process.argv.indexOf(flagName);
  if (flag < 0) continue;
  const path = process.argv[flag + 1];
  if (!path || path.startsWith("--")) throw new Error(`${flagName} requires a JSONL file`);
  const input = await readFile(path, "utf8");
  if (flagName === "--observations") {
    report.observations = summarizeObservations(parseObservations(input, ids), rates);
  } else {
    report.generations = evaluateGenerations(input, ids);
  }
}
console.log(JSON.stringify(report, null, 2));
if (mismatches.length) process.exitCode = 1;
