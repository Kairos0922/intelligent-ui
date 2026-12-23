/**
 * Synthetic task families. Variants share a family and must stay in the same split.
 * Signals are explicit host annotations, not model predictions.
 */
const families = [
  [
    "explain",
    "markdown",
    { task: "explain" },
    (n) => `Explain why a ${n + 1}-day forecast can change.`,
  ],
  [
    "plan-adjust",
    "core",
    { task: "compare", interactionUseful: true },
    (n) => `Compare plans for ${8 + n * 4} seats and let me adjust usage.`,
    true,
  ],
  [
    "fixed-table",
    "markdown",
    { task: "compare" },
    (n) => `Summarize the fixed features of ${n + 2} plans in a table.`,
  ],
  [
    "cost-trial",
    "core",
    { task: "calculate", interactionUseful: true },
    (n) => `Estimate monthly plan costs and let me change the ${n + 10} seats.`,
    true,
  ],
  [
    "definition",
    "markdown",
    { task: "explain" },
    (n) => `Define the ${n + 1} terms in this glossary briefly.`,
  ],
  [
    "collect",
    "core",
    { task: "collect", inputFields: 3 },
    (n) => `Collect a budget, seat count and ${n + 1} usage estimates.`,
  ],
  [
    "filter",
    "core",
    { task: "explore", interactionUseful: true },
    (n) => `Explore ${n + 3} monthly plan options with adjustable usage.`,
    true,
  ],
  [
    "one-question",
    "markdown",
    { task: "collect", inputFields: 1 },
    (n) => `Ask which of the ${n + 2} regions I prefer.`,
  ],
  [
    "budget-limit",
    "core",
    { task: "calculate", interactionUseful: true },
    (n) => `Show which plans fit a ${n + 2}000 budget as seats change.`,
    true,
  ],
  [
    "explain-process",
    "markdown",
    { task: "explain" },
    (n) => `Explain a ${n + 2}-step review process in plain language.`,
  ],
  [
    "custom-layout",
    "core",
    { task: "compare", customLayout: true },
    (n) => `Lay out ${n + 2} alternatives with separate cost and usage sections.`,
  ],
  [
    "fixed-total",
    "markdown",
    { task: "calculate" },
    (n) => `Calculate the total for ${n + 2} fixed-price items once.`,
  ],
  [
    "usage-allowance",
    "core",
    { task: "calculate", interactionUseful: true },
    (n) => `Compare plans as monthly usage crosses ${n + 1}000 units.`,
    true,
  ],
  [
    "reading-list",
    "markdown",
    { task: "explain" },
    (n) => `Summarize ${n + 2} short reading notes.`,
  ],
  [
    "inspect-detail",
    "core",
    { task: "explore", interactionUseful: true },
    (n) => `Inspect plan costs for ${n + 5} usage levels without asking again.`,
    true,
  ],
  [
    "collect-single",
    "markdown",
    { task: "collect", inputFields: 1 },
    (n) => `Ask for a single preferred billing period from ${n + 2} choices.`,
  ],
  [
    "plan-budget",
    "core",
    { task: "compare", interactionUseful: true },
    (n) => `Compare plans for ${n + 1} teams and let me change the budget.`,
    true,
  ],
  [
    "static-comparison",
    "markdown",
    { task: "compare" },
    (n) => `Compare ${n + 2} given totals once using a simple table.`,
  ],
  [
    "multi-field",
    "core",
    { task: "collect", inputFields: 2 },
    (n) => `Collect seats and usage for group ${n + 1} together.`,
  ],
  [
    "sensitivity",
    "core",
    { task: "calculate", interactionUseful: true },
    (n) => `Explore how changing ${n + 3} seats affects monthly plan costs.`,
    true,
  ],
];

export const TASKS = families.flatMap(([family, expected, signals, prompt, decision], index) =>
  Array.from({ length: 5 }, (_, variant) => ({
    id: `${family}-${variant + 1}`,
    family,
    split: [2, 7, 12, 17].includes(index) ? "holdout" : "development",
    prompt: prompt(variant),
    signals,
    expected,
    decision: decision
      ? {
          seats: 3 + index + variant * 7,
          units: 300 + variant * 1100,
          budgetCents: variant * 180000,
        }
      : null,
  })),
);
