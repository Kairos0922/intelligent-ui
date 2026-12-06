// Hidden probe for ablation task T2. Grading copies this file into
// the agent tree under tests/ and runs it. Never copy it into a tree
// before the agent run finishes.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dataAnalysisManifest,
  personalAgentManifest,
  travelManifest,
  validateCapabilityManifest,
} from "../packages/core/dist-lib/agent.js";

function checked(manifest) {
  const result = validateCapabilityManifest(manifest);
  assert.equal(result.issues.length, 0, JSON.stringify(result.issues));
  assert.ok(result.manifest);
  return result.manifest;
}

test("personal preset validates with full personal capabilities", () => {
  const manifest = checked(personalAgentManifest());
  assert.equal(manifest.capabilities.canPersist, true);
  assert.equal(manifest.capabilities.canNotify, true);
  assert.equal(manifest.capabilities.canWriteCalendar, true);
  assert.equal(manifest.capabilities.canVerifyPass, true);
});

test("data preset validates with persist and deep link only", () => {
  const manifest = checked(dataAnalysisManifest());
  assert.equal(manifest.capabilities.canPersist, true);
  assert.equal(manifest.capabilities.canDeepLink, true);
  assert.equal(manifest.capabilities.canNotify, false);
  assert.equal(manifest.capabilities.canWriteCalendar, false);
  assert.equal(manifest.capabilities.canVerifyPass, false);
  assert.ok(manifest.actions.some((action) => action.name === "export_report"));
});

test("travel preset validates with bench travel actions", () => {
  const manifest = checked(travelManifest());
  assert.equal(manifest.capabilities.canPersist, true);
  const names = manifest.actions.map((action) => action.name);
  assert.ok(names.includes("check_availability"));
  assert.ok(names.includes("add_to_calendar"));
});

test("preset calls return independent objects", () => {
  const first = personalAgentManifest();
  first.capabilities.canPersist = false;
  const second = personalAgentManifest();
  assert.equal(second.capabilities.canPersist, true);
});
