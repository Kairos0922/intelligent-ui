# Decision toolkit

This private workspace provides a deterministic monthly plan comparison and an IUI-2 surface for changing inputs. The example data is fictional.

## Run the playground

From the repository root run

```sh
npm run demo:playground
```

Open the printed local URL. Adjust seats, monthly units and budget, or edit the JSON case. The Markdown panel shows a static baseline for the same inputs.

## Calculation

A case contains two to five plans, a currency and default inputs. All amounts use integer minor units. CNY, USD and EUR are supported with two decimal places.

- Seat cost is seats multiplied by the per-seat rate.
- Usage cost is the amount above the included allowance multiplied by the unit rate.
- Monthly total is the base fee plus seat and usage costs.
- The lowest total within budget is recommended. Equal totals retain the input order. When no plan fits, there is no recommendation.

The toolkit validates input ranges and computes results locally. A selection is a proposal to the host and does not purchase or persist anything.

## API

After running `npm run build` from the root, use the workspace export.

```ts
import {
  calculateDecision,
  createDecisionSurface,
  EXAMPLE_DECISION,
  renderDecisionMarkdown,
} from "@intelligent-ui/decision-kit";

const result = calculateDecision(EXAMPLE_DECISION);
const source = createDecisionSurface(EXAMPLE_DECISION, { selection: "host" });
const markdown = renderDecisionMarkdown(EXAMPLE_DECISION);
```

The default selection mode keeps the selection in local state. Host mode emits the declared `select_plan` action with the plan ID and current inputs. Supply `SELECT_PLAN_ACTION` in the host capabilities and handle the intent in the host. The cost model is intentionally limited to monthly base, seat and usage charges.
