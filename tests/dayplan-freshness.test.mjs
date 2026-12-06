import { test } from "node:test";
import assert from "node:assert/strict";
import { dayPlanTaskFreshnessBadge } from "../packages/core/dist-lib/agent.js";

test("stale host freshness marks the day plan task", () => {
  assert.deepEqual(dayPlanTaskFreshnessBadge("stale"), {
    stale: true,
    label: "Changed",
  });
});

test("live, unknown, and missing freshness do not mark the task", () => {
  for (const freshness of ["live", "unknown", undefined]) {
    assert.deepEqual(dayPlanTaskFreshnessBadge(freshness), {
      stale: false,
      label: null,
    });
  }
});
