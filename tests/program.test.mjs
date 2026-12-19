import assert from "node:assert/strict";
import test from "node:test";
import {
  checkProgramAction,
  compileProgram,
  evaluateExpressionSource,
  MAX_EXPRESSION_DEPTH,
  MAX_EXPRESSION_LENGTH,
  MAX_PROGRAM_LENGTH,
  parseExpression,
  parseProgram,
  PROGRAM_PROMPT,
  PROGRAM_TAGS,
  PROGRAM_VERSION,
  ProgramCompiler,
  ProgramEvaluationError,
  ProgramExpressionError,
  ProgramState,
  safeProgramUrl,
  validateDocument,
} from "../packages/core/dist-lib/program.js";
import { PROGRAM_SCENES } from "./fixtures/program-scenes.mjs";

const helpers = {
  format: (value, digits) => Number(value).toFixed(Number(digits)),
  round: (value, digits = 0) => {
    const factor = 10 ** Number(digits);
    return Math.round(Number(value) * factor) / factor;
  },
  clamp: (value, min, max) => Math.min(Math.max(Number(value), Number(min)), Number(max)),
};

function codes(diagnostics) {
  return diagnostics.map((item) => item.code);
}

test("all five benchmark scenes compile with no diagnostics", () => {
  assert.equal(PROGRAM_SCENES.length, 5);
  for (const scene of PROGRAM_SCENES) {
    const result = compileProgram(scene.source, { final: true });
    assert.equal(result.pending, false, scene.id);
    assert.deepEqual(result.diagnostics, [], scene.id);
    assert.ok(result.document.children.length > 0, scene.id);
  }
});

test("partial parsing holds an incomplete token and auto-closes open tags", () => {
  const prefix = "<State count={2} />\n<Stack><Text>Count ";
  const partial = parseProgram(prefix, { final: false });
  assert.equal(partial.pending, false);
  assert.deepEqual(partial.diagnostics, []);
  const stack = partial.document.children[0];
  assert.equal(stack?.kind, "element");
  assert.equal(stack.tag, "Stack");
  const text = stack.children[0];
  assert.equal(text?.kind, "element");
  assert.equal(text.tag, "Text");
  assert.equal(text.children[0]?.kind, "text");

  const held = parseProgram(`${prefix}{count +`, { final: false });
  assert.equal(held.pending, true);
  assert.equal(held.document.children[0]?.children[0]?.children[0]?.kind, "text");

  const closed = parseProgram(
    `${prefix}{count * 2}</Text></Stack>`,
    { final: true },
  );
  assert.equal(closed.pending, false);
  assert.deepEqual(closed.diagnostics, []);
  const closedText = closed.document.children[0]?.children[0];
  assert.equal(closedText?.kind, "element");
  assert.equal(closedText.children[1]?.kind, "interpolation");

  const implicit = compileProgram("<Stack><Text>Hello", { final: true });
  assert.deepEqual(implicit.diagnostics, []);
  assert.equal(implicit.pending, false);
});

test("streaming compiler progresses across tag, attribute, and expression splits", () => {
  const compiler = new ProgramCompiler();
  const chunks = [
    "# Heat\n\n<Sta",
    'te count={2} />\n<Stack>',
    "<Text>Value {cou",
    'nt * 2}</Text><Button onClick={set("count", count + 1)}>Ad',
    "d</Button></Stack>",
  ];
  const results = chunks.map((chunk) => compiler.push(chunk));
  assert.equal(results[0]?.pending, true);
  assert.equal(results[0]?.document.children[0]?.kind, "markdown");
  assert.equal(results[1]?.pending, false);
  assert.equal(results[1]?.document.state[0]?.name, "count");
  assert.equal(results[2]?.pending, true);
  assert.equal(results[3]?.pending, false);
  const final = compiler.finish();
  assert.equal(final.pending, false);
  assert.deepEqual(final.diagnostics, []);
  const stack = final.document.children.find((child) => child.kind === "element");
  assert.equal(stack?.kind, "element");
  assert.equal(stack.tag, "Stack");
  assert.ok(stack.children.some((child) => child.kind === "element" && child.tag === "Button"));
});

test("expression evaluator handles arithmetic, helpers, templates, arrays, objects, and members", () => {
  const scope = {
    values: {
      count: 3,
      event: { type: "input", value: 5 },
      item: { price: 12.5, tags: ["a", "b"] },
      missing: null,
    },
    helpers: {
      ...helpers,
      set: (name, value) => ({ name, value }),
    },
  };
  assert.equal(evaluateExpressionSource("count * 2 + 1", scope), 7);
  assert.equal(evaluateExpressionSource("event.value / 2", scope), 2.5);
  assert.equal(evaluateExpressionSource("count > 2 ? `${count} items` : 'none'", scope), "3 items");
  assert.equal(evaluateExpressionSource("item.tags[1]", scope), "b");
  assert.equal(evaluateExpressionSource('item["price"]', scope), 12.5);
  assert.equal(evaluateExpressionSource("item?.missing", scope), undefined);
  assert.equal(evaluateExpressionSource("missing?.name ? missing.name : 'fallback'", scope), "fallback");
  assert.equal(evaluateExpressionSource("Math.max(2, 9, 4)", scope), 9);
  assert.equal(evaluateExpressionSource('"  Hi  ".trim().toUpperCase()', scope), "HI");
  assert.equal(evaluateExpressionSource('"a-b-c".replaceAll("-", " ")', scope), "a b c");
  assert.equal(evaluateExpressionSource("(12.345).toFixed(2)", scope), "12.35");
  assert.equal(evaluateExpressionSource("format(3.14159, 2)", scope), "3.14");
  assert.equal(evaluateExpressionSource("clamp(18, 1, 12)", scope), 12);
  assert.equal(evaluateExpressionSource("round(2.345, 2)", scope), 2.35);
  assert.equal(evaluateExpressionSource("{ a: 1, b: [2, 3] }.b[1]", scope), 3);
  assert.deepEqual(evaluateExpressionSource('set("count", count + 1)', scope), {
    name: "count",
    value: 4,
  });
});

test("expression evaluator rejects unavailable helpers and prototype access", () => {
  const renderScope = { values: { item: { name: "x" } }, helpers };
  assert.throws(
    () => evaluateExpressionSource('set("count", 1)', renderScope),
    ProgramEvaluationError,
  );
  assert.throws(
    () => evaluateExpressionSource('action("copy", {})', renderScope),
    ProgramEvaluationError,
  );
  assert.throws(
    () => evaluateExpressionSource('eval("1 + 1")', renderScope),
    ProgramEvaluationError,
  );
  assert.throws(
    () => evaluateExpressionSource('constructor.constructor("return 1")()', renderScope),
    ProgramEvaluationError,
  );
  assert.throws(
    () => evaluateExpressionSource("item.__proto__", renderScope),
    ProgramEvaluationError,
  );
  assert.throws(
    () => evaluateExpressionSource("item.constructor", renderScope),
    ProgramEvaluationError,
  );
  assert.throws(
    () => parseExpression("{ __proto__: 1 }"),
    ProgramExpressionError,
  );
});

test("expression parser enforces length, depth, and syntax bounds", () => {
  const long = `${"1+".repeat(MAX_EXPRESSION_LENGTH / 2)}1`;
  assert.ok(long.length > MAX_EXPRESSION_LENGTH);
  assert.throws(() => parseExpression(long), ProgramExpressionError);

  const deep = `${"(".repeat(MAX_EXPRESSION_DEPTH + 4)}1${")".repeat(MAX_EXPRESSION_DEPTH + 4)}`;
  assert.throws(() => parseExpression(deep), ProgramExpressionError);

  assert.throws(() => parseExpression("count +"), (error) => {
    assert.ok(error instanceof ProgramExpressionError);
    assert.equal(error.incomplete, true);
    return true;
  });
  assert.throws(() => parseExpression("count @ 2"), ProgramExpressionError);
});

test("URL sanitizer accepts safe shapes and rejects script or SVG data URLs", () => {
  assert.equal(safeProgramUrl("https://example.com/a.png", "image"), "https://example.com/a.png");
  assert.equal(safeProgramUrl("http://example.com/path", "link"), "http://example.com/path");
  assert.equal(safeProgramUrl("mailto:hi@example.com", "link"), "mailto:hi@example.com");
  assert.equal(safeProgramUrl("/images/a.png", "image"), "/images/a.png");
  assert.equal(safeProgramUrl("data:image/png;base64,AAAA", "image"), "data:image/png;base64,AAAA");
  assert.equal(safeProgramUrl("javascript:alert(1)", "link"), null);
  assert.equal(safeProgramUrl("JaVaScRiPt:alert(1)", "link"), null);
  assert.equal(safeProgramUrl("java\nscript:alert(1)", "link"), null);
  assert.equal(safeProgramUrl("data:text/html,<script>alert(1)</script>", "link"), null);
  assert.equal(safeProgramUrl("data:image/svg+xml,<svg/>", "image"), null);
  assert.equal(safeProgramUrl("mailto:hi@example.com", "image"), null);
  assert.equal(safeProgramUrl("blob:https://example.com/x", "link"), null);
  assert.equal(safeProgramUrl(`https://example.com/${"a".repeat(5000)}`, "link"), null);
});

test("validation reports unknown tags, unknown props, missing props, and bad events", () => {
  const cases = [
    ["<Widget />", "unknown-tag"],
    ['<Metric label="Only" />', "missing-prop"],
    ['<Button onClick="run()">Go</Button>', "invalid-event"],
    ['<Box bogus="x">Hi</Box>', "unknown-prop"],
    ["<Markdown><Text>Bad</Text></Markdown>", "invalid-children"],
    ["<State event={1} />", "invalid-prop"],
    ["<State a={1} /><State a={2} />", "invalid-prop"],
    ['<Image src="javascript:alert(1)" alt="x" />', null],
  ];
  for (const [source, expected] of cases) {
    const result = compileProgram(source, { final: true });
    if (expected === null) {
      assert.deepEqual(result.diagnostics, [], source);
    } else {
      assert.ok(codes(result.diagnostics).includes(expected), `${source}: ${JSON.stringify(result.diagnostics)}`);
    }
  }
  assert.ok(
    codes(validateDocument(compileProgram("<Foo />").document)).includes("unknown-tag"),
  );
});

test("raw HTML stays text and never becomes an element node", () => {
  const top = compileProgram('<script>alert(1)</script>\n\n<div onclick="x">hi</div>', {
    final: true,
  });
  assert.ok(top.document.children.every((child) => child.kind === "markdown"));
  assert.ok(top.document.children.some((child) => child.source.includes("<script>")));
  assert.deepEqual(top.diagnostics, []);

  const nested = compileProgram("<Stack><script>alert(1)</script></Stack>", { final: true });
  const stack = nested.document.children[0];
  assert.equal(stack?.kind, "element");
  assert.equal(stack.tag, "Stack");
  assert.ok(stack.children.every((child) => child.kind === "text"));
  assert.ok(stack.children[0]?.value.includes("<script>"));
  assert.deepEqual(nested.diagnostics, []);
});

test("program size limit clips oversized input with a diagnostic", () => {
  const big = `<Stack>${"a".repeat(MAX_PROGRAM_LENGTH)}</Stack>`;
  const result = compileProgram(big, { final: true });
  assert.ok(codes(result.diagnostics).includes("limit"));
});

test("action bridge enforces manifest, risk, schema, and handler presence", () => {
  const capabilities = {
    schemaVersion: "1.0",
    hostId: "test-host",
    capabilities: {
      canNotify: false,
      canPersist: false,
      canOpenWallet: false,
      canVerifyPass: false,
      canWriteCalendar: false,
      canDeepLink: false,
    },
    actions: [
      {
        name: "copy_plan",
        description: "Copy a plan name",
        risk: "read",
        requiresConfirmation: false,
        idempotent: true,
        compensation: "none",
        timeoutMs: 1000,
        argsSchema: {
          type: "object",
          properties: { category: { type: "string" } },
          required: ["category"],
          additionalProperties: false,
        },
      },
      {
        name: "delete_all",
        description: "Delete all records",
        risk: "irreversible",
        requiresConfirmation: true,
        idempotent: false,
        compensation: "none",
        timeoutMs: 1000,
      },
    ],
  };
  const check = (name, args, extra = {}) =>
    checkProgramAction({
      name,
      args,
      capabilities,
      hasHandler: true,
      ...extra,
    });

  assert.deepEqual(check("copy_plan", { category: "work" }), {
    ok: true,
    intent: { name: "copy_plan", args: { category: "work" } },
  });
  assert.match(check("copy_plan", { category: "work" }, { capabilities: null }).diagnostic.message, /no capability manifest/);
  assert.match(check("copy_plan", { category: "work" }, { hasHandler: false }).diagnostic.message, /no action handler/);
  assert.match(check("unknown", {}).diagnostic.message, /not declared/);
  assert.match(check("delete_all", {}).diagnostic.message, /irreversible/);
  const invalid = check("copy_plan", { category: 7 });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostic.code, "action-rejected");
  assert.match(invalid.diagnostic.message, /invalid arguments/);
});

test("state store initializes once, keeps touched values, and returns copies", () => {
  const state = new ProgramState();
  assert.equal(state.isDeclared("count"), false);
  assert.equal(state.claimDeclaration("count"), true);
  assert.equal(state.isDeclared("count"), true);
  state.assignDeclaration("count", 2);
  assert.equal(state.claimDeclaration("count"), false);
  state.set("count", 5);
  assert.equal(state.isTouched("count"), true);
  assert.deepEqual(state.snapshot(), { count: 5 });
  const copy = state.snapshot();
  copy.count = 99;
  assert.equal(state.snapshot().count, 5);

  const touched = new ProgramState();
  touched.set("servings", 8);
  assert.equal(touched.claimDeclaration("servings"), false);
  assert.deepEqual(touched.snapshot(), { servings: 8 });

  const reserved = new ProgramState();
  assert.equal(reserved.claimDeclaration("__proto__"), false);
  assert.equal(reserved.claimDeclaration("constructor"), false);
  assert.deepEqual(reserved.snapshot(), {});
});

test("program prompt names every primitive and the contract version", () => {
  assert.equal(PROGRAM_VERSION, "0.1.0");
  assert.equal(PROGRAM_TAGS.length, 16);
  for (const tag of PROGRAM_TAGS) {
    assert.ok(PROGRAM_PROMPT.includes(`<${tag}`), `prompt must mention <${tag}`);
  }
  assert.ok(PROGRAM_PROMPT.includes("set("));
  assert.ok(PROGRAM_PROMPT.includes("action("));
  assert.ok(PROGRAM_PROMPT.includes("raw HTML"));
});
