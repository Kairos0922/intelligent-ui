/** Monetary amounts are integer minor units. This example supports two-decimal currencies. */
export type DecisionCurrency = "CNY" | "USD" | "EUR";

export interface Plan {
  id: string;
  name: string;
  baseCents: number;
  seatCents: number;
  includedUnits: number;
  unitCents: number;
}

export interface DecisionInputs {
  seats: number;
  units: number;
  budgetCents: number;
}

export interface DecisionCase {
  title: string;
  currency: DecisionCurrency;
  plans: readonly Plan[];
  defaults: DecisionInputs;
}

export interface PlanResult {
  id: string;
  name: string;
  baseCents: number;
  seatTotalCents: number;
  usageTotalCents: number;
  totalCents: number;
  withinBudget: boolean;
}

export interface DecisionResult {
  rows: PlanResult[];
  recommendedId: string | null;
}

export const MAX_QUANTITY = 1_000_000;
export const MAX_BUDGET_CENTS = 100_000_000_000_000;
const MAX_RATE_CENTS = 100_000_000;

function integer(value: unknown, name: string, max: number): asserts value is number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be an integer between 0 and ${max}`);
  }
}

function label(value: unknown, name: string): asserts value is string {
  if (typeof value !== "string" || !value.trim() || value.length > 100 || /[\r\n]/.test(value)) {
    throw new TypeError(`${name} must be a non-empty single-line label of at most 100 characters`);
  }
}

export function validateDecisionInputs(inputs: DecisionInputs): void {
  integer(inputs.seats, "seats", MAX_QUANTITY);
  integer(inputs.units, "units", MAX_QUANTITY);
  integer(inputs.budgetCents, "budgetCents", MAX_BUDGET_CENTS);
}

export function validateDecisionCase(scenario: DecisionCase): void {
  label(scenario.title, "title");
  if (!["CNY", "USD", "EUR"].includes(scenario.currency))
    throw new TypeError("Unsupported currency");
  if (!Array.isArray(scenario.plans) || scenario.plans.length < 2 || scenario.plans.length > 5) {
    throw new RangeError("A comparison requires two to five plans");
  }
  const ids = new Set<string>();
  for (const plan of scenario.plans) {
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(plan.id) || ids.has(plan.id)) {
      throw new TypeError("Plan IDs must be unique identifiers");
    }
    ids.add(plan.id);
    label(plan.name, "plan name");
    integer(plan.baseCents, "baseCents", MAX_RATE_CENTS);
    integer(plan.seatCents, "seatCents", MAX_RATE_CENTS);
    integer(plan.includedUnits, "includedUnits", MAX_QUANTITY);
    integer(plan.unitCents, "unitCents", MAX_RATE_CENTS);
  }
  validateDecisionInputs(scenario.defaults);
}

/** Choose the cheapest affordable plan. Equal totals retain the supplied order. */
export function calculateDecision(
  scenario: DecisionCase,
  inputs: DecisionInputs = scenario.defaults,
): DecisionResult {
  validateDecisionCase(scenario);
  validateDecisionInputs(inputs);
  const rows = scenario.plans.map((plan): PlanResult => {
    const seatTotalCents = inputs.seats * plan.seatCents;
    const usageTotalCents = Math.max(0, inputs.units - plan.includedUnits) * plan.unitCents;
    const totalCents = plan.baseCents + seatTotalCents + usageTotalCents;
    return {
      id: plan.id,
      name: plan.name,
      baseCents: plan.baseCents,
      seatTotalCents,
      usageTotalCents,
      totalCents,
      withinBudget: totalCents <= inputs.budgetCents,
    };
  });
  let best: PlanResult | undefined;
  for (const row of rows) {
    if (row.withinBudget && (!best || row.totalCents < best.totalCents)) best = row;
  }
  return { rows, recommendedId: best?.id ?? null };
}

function markdownCell(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("|", "\\|").replaceAll("\n", " ");
}

export function renderDecisionMarkdown(
  scenario: DecisionCase,
  inputs: DecisionInputs = scenario.defaults,
): string {
  const result = calculateDecision(scenario, inputs);
  const money = (cents: number) => `${scenario.currency} ${(cents / 100).toFixed(2)}`;
  const rows = result.rows.map(
    (row) =>
      `| ${markdownCell(row.name)} | ${money(row.baseCents)} | ${money(row.seatTotalCents)} | ${money(row.usageTotalCents)} | ${money(row.totalCents)} | ${row.withinBudget ? "Within budget" : "Over budget"} |`,
  );
  const best = result.rows.find((row) => row.id === result.recommendedId);
  return [
    `## ${markdownCell(scenario.title)}`,
    `Seats: ${inputs.seats}. Monthly units: ${inputs.units}. Budget: ${money(inputs.budgetCents)}.`,
    "| Plan | Base | Seats | Usage | Total | Budget |",
    "| --- | ---: | ---: | ---: | ---: | --- |",
    ...rows,
    best
      ? `Recommended by lowest affordable cost: ${markdownCell(best.name)}.`
      : "No plan is within budget.",
    "Costs are monthly. Usage charges apply only above each plan's included allowance.",
  ].join("\n");
}

/** Build a self-contained IUI-2 source. The same cost formula is used by calculateDecision. */
export function createDecisionSurface(
  scenario: DecisionCase,
  options: { selection?: "local" | "host" } = {},
): string {
  validateDecisionCase(scenario);
  const literal = (value: string) => JSON.stringify(value);
  const costs = scenario.plans.map(
    (plan) =>
      `(${plan.baseCents} + seats * ${plan.seatCents} + Math.max(0, units - ${plan.includedUnits}) * ${plan.unitCents})`,
  );
  const budget = "Math.round((budget || 0) * 100)";
  const money = (expression: string) =>
    `${literal(`${scenario.currency} `)} + format((${expression}) / 100, 2)`;
  const rows = scenario.plans.map((plan, index) => {
    const seats = `seats * ${plan.seatCents}`;
    const usage = `Math.max(0, units - ${plan.includedUnits}) * ${plan.unitCents}`;
    return `[${literal(plan.name)}, ${money(String(plan.baseCents))}, ${money(seats)}, ${money(usage)}, ${money(costs[index] ?? "0")}, ${costs[index]} <= ${budget} ? "Within budget" : "Over budget"]`;
  });
  const cheapest = costs.reduceRight((rest, cost, index) => {
    const name = literal(scenario.plans[index]?.name ?? "");
    const others = costs.filter((_, other) => other !== index);
    return `(${others.map((other) => `${cost} <= ${other}`).join(" && ")} ? ${name} : ${rest})`;
  }, '"No plan is within budget"');
  const minimum = `Math.min(${costs.join(", ")})`;
  const hostSelection = options.selection === "host";
  const buttons = scenario.plans.map((plan, index) => {
    const handler = hostSelection
      ? `action("select_plan", {planId: ${literal(plan.id)}, seats: seats, units: units, budgetCents: ${budget}})`
      : `set("selected", ${literal(plan.id)})`;
    return `<Button disabled={${costs[index]} > ${budget}} onClick={${handler}}>{${literal(`Select ${plan.name}`)}}</Button>`;
  });
  return [
    ...(hostSelection ? [] : ['<State selected="" />']),
    `<State seats={${scenario.defaults.seats}} />`,
    `<State units={${scenario.defaults.units}} />`,
    `<State budget={${scenario.defaults.budgetCents / 100}} />`,
    "<Stack>",
    `<Text variant="title">{${literal(scenario.title)}}</Text>`,
    `<NumberInput label="Seats" min={0} max={${MAX_QUANTITY}} value={seats} onInput={set("seats", clamp(round(event.value || 0), 0, ${MAX_QUANTITY}))} />`,
    `<NumberInput label="Monthly units" min={0} max={${MAX_QUANTITY}} value={units} onInput={set("units", clamp(round(event.value || 0), 0, ${MAX_QUANTITY}))} />`,
    `<NumberInput label="Budget (${scenario.currency})" min={0} step={0.01} max={${MAX_BUDGET_CENTS / 100}} value={budget} onInput={set("budget", clamp(round(event.value || 0, 2), 0, ${MAX_BUDGET_CENTS / 100}))} />`,
    `<Table columns={["Plan", "Base", "Seats", "Usage", "Total", "Budget"]} rows={[${rows.join(",")}]} />`,
    `<Callout title="Recommendation" tone="info"><Text>{${minimum} <= ${budget} ? ${cheapest} : "No plan is within budget"}</Text></Callout>`,
    '<Text variant="caption">Monthly costs include base, seats and usage above the included allowance.</Text>',
    ...buttons,
    ...(hostSelection
      ? []
      : ['<Show when={selected !== ""}><Text>{ "Selected plan: " + selected }</Text></Show>']),
    "</Stack>",
  ].join("\n");
}

/** Fictional data for examples and reproducible evaluations. */
export const EXAMPLE_DECISION: DecisionCase = {
  title: "SaaS plan comparison",
  currency: "CNY",
  defaults: { seats: 12, units: 1200, budgetCents: 500_000 },
  plans: [
    {
      id: "starter",
      name: "Starter",
      baseCents: 80_000,
      seatCents: 12_000,
      includedUnits: 500,
      unitCents: 30,
    },
    {
      id: "team",
      name: "Team",
      baseCents: 160_000,
      seatCents: 8_000,
      includedUnits: 1500,
      unitCents: 20,
    },
    {
      id: "scale",
      name: "Scale",
      baseCents: 300_000,
      seatCents: 4_000,
      includedUnits: 5000,
      unitCents: 10,
    },
  ],
};

/** Host action contract for surfaces created with selection: "host". */
export const SELECT_PLAN_ACTION = {
  name: "select_plan",
  description: "Propose the selected plan and the current comparison inputs to the host.",
  risk: "read" as const,
  argsSchema: {
    type: "object" as const,
    properties: {
      planId: { type: "string" as const },
      seats: { type: "number" as const },
      units: { type: "number" as const },
      budgetCents: { type: "number" as const },
    },
    required: ["planId", "seats", "units", "budgetCents"],
    additionalProperties: false,
  },
};
