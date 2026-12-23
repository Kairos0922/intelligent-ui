import assert from "node:assert/strict";
import test from "node:test";
import { SurfaceRuntime, compileSurface, validateSurfaceIR } from "@intelligent-ui/core";
import {
  BUDGETS,
  DEFAULT_OPTIONS,
  LUNCH_END,
  LUNCH_START,
  MEAL_CENTS_PER_DAY,
  PACES,
  PEOPLE,
  PLACES,
  RESERVATION,
  SCENARIOS,
  TRAVEL_MINUTES,
  planTrip,
} from "../examples/dsh-travel-planner/lib/planner.js";
import { createTripSurface, presentTrip } from "../examples/dsh-travel-planner/lib/surface.js";

function checkPlan(result, options) {
  assert.equal(result.ok, true);
  const seen = new Set();
  let total = 0;
  let tickets = 0;
  let fares = 0;
  let meals = 0;
  for (const day of result.days) {
    assert.ok(day.visits.length >= 1);
    const events = [
      ...day.visits.map((visit) => ({ ...visit, kind: "visit" })),
      ...day.legs.map((leg) => ({ ...leg, kind: "leg" })),
      { start: LUNCH_START, end: LUNCH_END, kind: "lunch" },
    ].sort((a, b) => a.start - b.start);
    let last = day.start;
    for (const event of events) {
      assert.ok(event.start >= last, `overlap on day ${day.day}`);
      assert.ok(event.end <= day.end);
      last = event.end;
    }
    let previous = "酒店";
    for (let i = 0; i < day.visits.length; i += 1) {
      const visit = day.visits[i];
      const place = PLACES.find((item) => item.id === visit.placeId);
      assert.ok(place);
      assert.ok(!seen.has(place.id));
      seen.add(place.id);
      assert.equal(visit.end - visit.start, place.minutes);
      assert.ok(visit.start >= place.open && visit.end <= place.close);
      if (day.day === 2 && ["rain", "completedRain"].includes(options.scenario))
        assert.equal(place.outdoor, false);
      if (options.scenario === "closure") assert.notEqual(place.id, "xixi");
      const leg = day.legs[i];
      assert.equal(leg.from, previous);
      assert.equal(leg.to, place.name);
      assert.ok(leg.end <= visit.start);
      previous = place.name;
    }
    if (day.visits.length) {
      assert.equal(day.legs.at(-1).from, previous);
      assert.equal(day.legs.at(-1).to, "酒店");
    } else assert.equal(day.legs.length, 0);
    const walk = day.visits.reduce(
      (sum, visit) => sum + PLACES.find((p) => p.id === visit.placeId).walkMeters,
      0,
    );
    assert.equal(day.walkMeters, walk);
    if (!(options.scenario === "completedRain" && day.day === 1)) {
      assert.ok(walk <= (options.pace === "relaxed" ? 4500 : 6500));
      assert.ok(day.visits.length <= (options.pace === "relaxed" ? 2 : 3));
    }
    for (const leg of day.legs) {
      const id = (name) => (name === "酒店" ? 0 : PLACES.findIndex((p) => p.name === name) + 1);
      assert.equal(leg.end - leg.start, TRAVEL_MINUTES[id(leg.from)][id(leg.to)]);
      assert.equal(leg.costCents, (leg.end - leg.start) * 120);
    }
    const ticket = day.visits.reduce(
      (sum, v) => sum + PLACES.find((p) => p.id === v.placeId).ticketCents * PEOPLE,
      0,
    );
    const travel = day.legs.reduce((sum, leg) => sum + leg.costCents, 0);
    assert.equal(day.ticketCents, ticket);
    assert.equal(day.travelCents, travel);
    assert.equal(day.mealCents, MEAL_CENTS_PER_DAY);
    assert.equal(day.totalCents, ticket + travel + MEAL_CENTS_PER_DAY);
    tickets += ticket;
    fares += travel;
    meals += MEAL_CENTS_PER_DAY;
    total += day.totalCents;
  }
  const reserved = result.days[1].visits.find((v) => v.placeId === RESERVATION.placeId);
  assert.deepEqual(reserved, {
    placeId: RESERVATION.placeId,
    start: RESERVATION.start,
    end: RESERVATION.end,
  });
  assert.equal(result.ticketCents, tickets);
  assert.equal(result.travelCents, fares);
  assert.equal(result.mealCents, meals);
  assert.equal(result.totalCents, total);
  assert.equal(result.remainingCents, options.budgetYuan * 100 - total);
  assert.ok(result.remainingCents >= 0);
  assert.equal(result.days[2].end, 990);
}

test("all supported scenarios obey time, route, reservation, cost and pace constraints", () => {
  for (const focus of ["balanced", "culture", "nature"]) {
    for (const scenario of SCENARIOS)
      for (const pace of PACES)
        for (const budgetYuan of BUDGETS) {
          const options = { focus, scenario: scenario.value, pace, budgetYuan };
          const result = planTrip(options);
          if (scenario.value === "reservationClosed") {
            assert.equal(result.ok, false);
            assert.match(result.conflicts.join(" "), /固定预约/);
          } else if (result.ok) checkPlan(result, options);
          else {
            assert.ok(result.minimumBudgetCents > budgetYuan * 100);
            assert.match(result.conflicts.join(" "), /预算/);
          }
        }
  }
});

test("replanning keeps completed days and reports infeasible budgets", () => {
  const base = planTrip(DEFAULT_OPTIONS);
  const rainy = planTrip({ ...DEFAULT_OPTIONS, scenario: "rain" });
  const completed = planTrip({ ...DEFAULT_OPTIONS, scenario: "completedRain", pace: "relaxed" });
  assert.ok(base.ok && rainy.ok && completed.ok);
  assert.deepEqual(completed.days[0], base.days[0]);
  for (const focus of ["balanced", "culture", "nature"]) {
    const changed = planTrip({
      ...DEFAULT_OPTIONS,
      scenario: "completedRain",
      pace: "relaxed",
      focus,
      budgetYuan: 1000,
    });
    assert.ok(changed.ok);
    assert.deepEqual(changed.days[0], base.days[0]);
  }
  assert.ok(rainy.changes.length);
  const impossible = planTrip({ ...DEFAULT_OPTIONS, budgetYuan: 0 });
  assert.equal(impossible.ok, false);
  assert.ok(impossible.minimumBudgetCents > 0);
  assert.throws(() => planTrip({ ...DEFAULT_OPTIONS, budgetYuan: -1 }));
});

function walk(nodes, tag) {
  return nodes.flatMap((node) =>
    node.kind === "element"
      ? [...(node.tag === tag ? [node] : []), ...walk(node.children, tag)]
      : [],
  );
}

test("IUI surface switches scenarios and copies the corresponding itinerary", () => {
  for (const focus of ["balanced", "culture", "nature"]) {
    const source = createTripSurface(focus);
    const compiled = compileSurface(source, { final: true });
    assert.deepEqual(compiled.diagnostics, []);
    assert.equal(validateSurfaceIR(compiled.ir).ok, true);
    let view;
    const actions = [];
    const runtime = new SurfaceRuntime({
      renderer: {
        render(next) {
          view = next;
        },
      },
      host: {
        capabilities: { actions: [{ name: "copy_text", risk: "read" }] },
        onAction: (intent) => actions.push(intent),
      },
    });
    assert.deepEqual(runtime.setSource(source), []);
    const selects = walk(view.children, "select");
    assert.equal(selects.length, 4);
    selects[0].events.change({ type: "change", value: "completedRain", preventDefault() {} });
    walk(view.children, "button")[0].events.click({ type: "click", preventDefault() {} });
    const expected = presentTrip(
      planTrip({ ...DEFAULT_OPTIONS, focus, scenario: "completedRain" }),
      true,
    );
    assert.equal(actions[0].args.text, expected.summary);
    selects[3].events.change({ type: "change", value: "nature", preventDefault() {} });
    walk(view.children, "button")[0].events.click({ type: "click", preventDefault() {} });
    const nature = presentTrip(
      planTrip({ ...DEFAULT_OPTIONS, focus: "nature", scenario: "completedRain" }),
      true,
    );
    assert.equal(actions[1].args.text, nature.summary);
    selects[0].events.change({ type: "change", value: "reservationClosed", preventDefault() {} });
    assert.equal(walk(view.children, "button").length, 0);
    runtime.destroy();
  }
});
