import { test } from "node:test";
import assert from "node:assert/strict";
import { compileExpressLines, expressToOps } from "../packages/core/dist-lib/agent.js";

const TABLE_SRC = `surface("s1")
root=Column([h,tbl,note])
h=Heading("Amsterdam to Paris compared")
tbl=Table(["","Train","Car","Plane"],[["Time","3h20","6h","1h20"],["Total","4h","6h30","3h30"],["Cost","79","120","149"],["Comfort","High","Medium","Low"],["CO2","Low","High","High"]])
note=Text("Train is the best value for two travellers.")`;

const CALC_SRC = `$/monthly=200
$/years=20
surface("s2")
root=Column([h,amt,yrs,res])
h=Heading("Savings calculator")
amt=Slider($/monthly,_, "Monthly (EUR)")
yrs=Slider($/years,_, "Years")
res=Text("EUR 82,207")`;

test("P9-04 research samples stay at or under NDJSON baselines", () => {
  assert.ok(TABLE_SRC.length <= 351, `table source ${TABLE_SRC.length} > 351`);
  assert.ok(CALC_SRC.length <= 294, `calc source ${CALC_SRC.length} > 294`);
});

test("P9-04 compile resolves data paths and components", () => {
  const program = compileExpressLines(CALC_SRC);
  assert.deepEqual(program.issues, []);
  assert.equal(program.dataModel.monthly, 200);
  const slider = program.components.find((c) => c.id === "amt");
  assert.equal(slider.component, "Slider");
  assert.equal(slider.args[0], 200);
});

test("P9-04 lowers table sample to a table op", () => {
  const { ops, issues } = expressToOps(TABLE_SRC);
  assert.deepEqual(issues, []);
  const table = ops.find((o) => o.t === "table");
  assert.deepEqual(table.head, ["", "Train", "Car", "Plane"]);
  assert.equal(table.rows.length, 5);
  assert.equal(ops.at(-1).t, "done");
});

test("P9-04 bad lines become issues, not throws", () => {
  const program = compileExpressLines("this is not valid\nx=Text(42)");
  assert.ok(program.issues.length >= 1);
  assert.equal(program.components.length, 1);
});
