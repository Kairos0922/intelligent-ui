import { mountSurface, recommendRepresentation } from "@intelligent-ui/core";
import "@intelligent-ui/core/styles.css";
import {
  createDecisionSurface,
  EXAMPLE_DECISION,
  renderDecisionMarkdown,
  type DecisionCase,
  type DecisionInputs,
  validateDecisionCase,
} from "@intelligent-ui/decision-kit";
import "./style.css";

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element ${id}`);
  return found as T;
}

const surface = element("surface");
const baseline = element("baseline");
const scenarioEditor = element<HTMLTextAreaElement>("scenario");
const sourceEditor = element<HTMLTextAreaElement>("source");
const message = element("message");
const actionStatus = element("action-status");
let scenario: DecisionCase = structuredClone(EXAMPLE_DECISION);
let generated = true;

const runtime = mountSurface({
  container: surface,
  host: {
    capabilities: { actions: [{ name: "select_plan", risk: "read" }] },
    onAction(intent) {
      actionStatus.textContent = `Selection sent to host: ${JSON.stringify(intent.args)}`;
    },
  },
});

function updateBaseline() {
  if (!generated) {
    baseline.textContent =
      "The source was edited manually. Apply a case to restore the matching fallback.";
    return;
  }
  const state = runtime.getState();
  const inputs: DecisionInputs = {
    seats: Number(state.seats),
    units: Number(state.units),
    budgetCents: Math.round(Number(state.budget) * 100),
  };
  try {
    baseline.textContent = renderDecisionMarkdown(scenario, inputs);
  } catch (error) {
    baseline.textContent = error instanceof Error ? error.message : "Invalid inputs.";
  }
}

function applyCase() {
  validateDecisionCase(scenario);
  generated = true;
  const source = createDecisionSurface(scenario, { selection: "host" });
  sourceEditor.value = source;
  const diagnostics = runtime.reset(source).diagnostics;
  message.textContent = diagnostics.length
    ? diagnostics.map((item) => item.message).join("; ")
    : "Case loaded.";
  actionStatus.textContent = "";
  updateBaseline();
}

surface.addEventListener("input", () => queueMicrotask(updateBaseline));
element("apply-case").addEventListener("click", () => {
  try {
    const next = JSON.parse(scenarioEditor.value) as DecisionCase;
    validateDecisionCase(next);
    scenario = next;
    applyCase();
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Invalid case.";
  }
});
element("run-source").addEventListener("click", () => {
  generated = false;
  const diagnostics = runtime.reset(sourceEditor.value).diagnostics;
  message.textContent = diagnostics.length
    ? diagnostics.map((item) => item.message).join("; ")
    : "Source loaded.";
  actionStatus.textContent = "";
  updateBaseline();
});
const recommendation = recommendRepresentation({ task: "calculate", interactionUseful: true });
element("policy").textContent = `${recommendation.representation} — ${recommendation.reason}`;
scenarioEditor.value = JSON.stringify(scenario, null, 2);
applyCase();
window.addEventListener("pagehide", () => runtime.destroy(), { once: true });
