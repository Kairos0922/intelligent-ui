import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePass } from "../packages/core/dist-lib/agent.js";

const NOW = 1700000000000;
const FUTURE = "2999-01-01T00:00:00.000Z";
const PAST = "2000-01-01T00:00:00.000Z";
const INTEGRITIES = ["verified", "unverified", "invalid", "revoked"];
const FRESHNESSES = ["live", "stale", "expired", "unknown"];

function expectedWithFutureValidity(integrity, freshness) {
  if (integrity === "revoked") {
    return { canShowCode: false, level: "danger", reasons: ["integrity=revoked"] };
  }
  if (integrity === "invalid") {
    return { canShowCode: false, level: "danger", reasons: ["integrity=invalid"] };
  }
  if (freshness === "expired") {
    return { canShowCode: false, level: "danger", reasons: ["freshness=expired"] };
  }
  const reasons = [];
  if (integrity === "unverified") reasons.push("integrity=unverified");
  if (freshness === "stale") reasons.push("freshness=stale");
  if (freshness === "unknown") reasons.push("freshness=unknown");
  return {
    canShowCode: true,
    level: reasons.length > 0 ? "warning" : "ok",
    reasons,
  };
}

test("pass presentability truth table with future validity", () => {
  for (const integrity of INTEGRITIES) {
    for (const freshness of FRESHNESSES) {
      assert.deepEqual(
        evaluatePass(integrity, freshness, FUTURE, NOW),
        expectedWithFutureValidity(integrity, freshness),
        `${integrity} plus ${freshness}`,
      );
    }
  }
});

test("pass presentability with past validity never shows a code", () => {
  for (const integrity of INTEGRITIES) {
    for (const freshness of FRESHNESSES) {
      const result = evaluatePass(integrity, freshness, PAST, NOW);
      assert.equal(result.canShowCode, false, `${integrity} plus ${freshness}`);
      assert.equal(result.level, "danger", `${integrity} plus ${freshness}`);
    }
  }
});

test("pass presentability reason precedence is stable", () => {
  assert.deepEqual(evaluatePass("verified", "expired", PAST, NOW).reasons, [
    "freshness=expired",
  ]);
  assert.deepEqual(evaluatePass("verified", "stale", PAST, NOW).reasons, [
    "validUntil passed",
  ]);
  assert.deepEqual(evaluatePass("revoked", "stale", PAST, NOW).reasons, [
    "integrity=revoked",
  ]);
});
