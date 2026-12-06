import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateProactive } from "../packages/core/dist-lib/agent.js";

const trigger = {
  id: "flight-mail",
  scope: { sources: ["gmail"], queryAny: ["flight delay", "refund"] },
  quietHours: { start: "22:00", end: "07:00" },
};

test("P9-16 in-scope catch reports, report-only", () => {
  const result = evaluateProactive(trigger, {
    id: "c1", source: "gmail", subject: "Your flight delay compensation",
    at: new Date("2026-12-06T10:00:00"), urgency: "normal",
  });
  assert.equal(result.decision, "report");
  assert.equal(result.action, "report_only");
});

test("P9-16 out-of-scope source and query are suppressed", () => {
  const bySource = evaluateProactive(trigger, {
    id: "c2", source: "calendar", subject: "flight delay moved",
    at: new Date("2026-12-06T10:00:00"), urgency: "normal",
  });
  assert.equal(bySource.decision, "suppress");
  assert.deepEqual(bySource.reasons, ["out_of_scope_source"]);

  const byQuery = evaluateProactive(trigger, {
    id: "c3", source: "gmail", subject: "Weekly newsletter",
    at: new Date("2026-12-06T10:00:00"), urgency: "normal",
  });
  assert.equal(byQuery.decision, "suppress");
  assert.deepEqual(byQuery.reasons, ["out_of_scope_query"]);
});

test("P9-16 quiet hours defer low urgency but high urgency still reports", () => {
  const night = new Date("2026-12-06T23:30:00");
  const low = evaluateProactive(trigger, {
    id: "c4", source: "gmail", subject: "refund update", at: night, urgency: "low",
  });
  assert.equal(low.decision, "defer");
  assert.deepEqual(low.reasons, ["quiet_hours"]);

  const high = evaluateProactive(trigger, {
    id: "c5", source: "gmail", subject: "refund expired today", at: night, urgency: "high",
  });
  assert.equal(high.decision, "report");
});
