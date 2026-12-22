import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  buildSurfacePrompt,
  chooseRepresentation,
  compileSurface,
  componentSpec,
  primitiveSpecs,
  renderInline,
  SurfaceRuntime,
  SurfaceCompiler,
  validateSurfaceIR,
} from "../packages/core/dist-lib/index.js";
import { TerminalRenderer } from "../examples/terminal-renderer.mjs";

const source = `<State count={0} />
<State name="Ada" />
<Stack>
  <Metric label="Count" value={count} />
  <TextInput label="Name" value={name} onInput={set("name", event.value)} />
  <Button onClick={set("count", count + 1)}>Add</Button>
  <Button onClick={action("report", { count: count })}>Report</Button>
</Stack>`;

function elements(nodes) {
  return nodes.flatMap((node) =>
    node.kind === "element" ? [node, ...elements(node.children)] : [],
  );
}

test("complete source compiles to a serializable, valid IR", () => {
  const result = compileSurface(source, { final: true });
  assert.deepEqual(result.diagnostics, []);
  assert.equal(result.pending, false);
  assert.equal(validateSurfaceIR(JSON.parse(JSON.stringify(result.ir))).ok, true);
  assert.equal(validateSurfaceIR({ ...result.ir, version: "unknown" }).ok, false);
});

test("a renderer can use normalized events without DOM objects", () => {
  const renderer = new TerminalRenderer();
  const intents = [];
  const runtime = new SurfaceRuntime({
    renderer,
    host: {
      capabilities: { actions: [{ name: "report", risk: "read" }] },
      onAction: (intent) => {
        intents.push(intent);
      },
    },
  });
  assert.deepEqual(runtime.setSource(source), []);
  assert.equal(runtime.getState().name, "Ada");
  assert.equal(renderer.activate(1, "Grace"), true);
  assert.equal(renderer.activate(2), true);
  assert.equal(renderer.activate(3), true);
  assert.deepEqual(runtime.getState(), { count: 1, name: "Grace" });
  assert.deepEqual(intents, [{ name: "report", args: { count: 1 } }]);
  assert.equal(renderer.activate(99), false);
  runtime.destroy();
  assert.deepEqual(renderer.controls, []);
});

test("stream revisions preserve user state and handlers use the latest view", () => {
  let view;
  const runtime = new SurfaceRuntime({
    renderer: {
      render: (next) => {
        view = next;
      },
    },
  });
  runtime.push(`<State count={0} /><Button onClick={set("count", count + 1)}>Add</Button>`);
  const button = () => elements(view.children).find((node) => node.tag === "button");
  button().events.click({ type: "click", preventDefault() {} });
  runtime.push(`<Text variant="body">Count {count}</Text>`);
  runtime.finish();
  assert.equal(runtime.getState().count, 1);
  button().events.click({ type: "click", preventDefault() {} });
  assert.equal(runtime.getState().count, 2);
  runtime.destroy();
});

test("numeric and selection controls use text values consistently", () => {
  let view;
  const runtime = new SurfaceRuntime({
    renderer: {
      render: (next) => {
        view = next;
      },
    },
  });
  runtime.setSource(`<State amount={2} /><State choice="a" />
<NumberInput label="Amount" value={amount} onInput={set("amount", event.value)} />
<Select label="Choice" value={choice} options={["a", "b"]} onChange={set("choice", event.value)} />`);
  const control = (tag) => elements(view.children).find((node) => node.tag === tag);
  control("input").events.input({ type: "input", value: "3.5", preventDefault() {} });
  control("select").events.change({ type: "change", value: "b", preventDefault() {} });
  assert.deepEqual(runtime.getState(), { amount: 3.5, choice: "b" });
  control("input").events.input({ type: "input", value: "", preventDefault() {} });
  assert.equal(runtime.getState().amount, null);
  runtime.destroy();
});

test("host extensions dispatch only declared events and otherwise fall back", () => {
  let view;
  const renderer = {
    supportsExtension: (name) => name === "ChoiceCard",
    render: (next) => {
      view = next;
    },
  };
  const runtime = new SurfaceRuntime({
    renderer,
    host: { capabilities: { extensions: [{ name: "ChoiceCard", allowedEvents: ["onSelect"] }] } },
  });
  runtime.setSource(`<State choice="none" />
<ChoiceCard onSelect={set("choice", event.value)} onOther={set("choice", "other")} />`);
  const card = view.children.find((node) => node.kind === "extension");
  assert.ok(card);
  assert.equal(card.events.onOther, undefined);
  assert.ok(runtime.diagnostics.some((item) => item.code === "invalid-event"));
  card.events.onSelect("first");
  assert.equal(runtime.getState().choice, "first");
  runtime.setSource(`<UnknownCard fallback="Unavailable" />`);
  assert.ok(!view.children.some((node) => node.kind === "extension"));
  assert.ok(runtime.diagnostics.some((item) => item.code === "extension-missing"));
  runtime.destroy();
});

test("link activation can cancel a renderer's default", () => {
  const opened = [];
  const link = renderInline("[Example](https://example.com)", {
    openLink: (url) => opened.push(url),
  })[0];
  let prevented = false;
  link.events.click({
    type: "click",
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
  assert.deepEqual(opened, ["https://example.com"]);
});

test("terminal renderer activates host-handled links inside prose", () => {
  const renderer = new TerminalRenderer();
  const opened = [];
  const runtime = new SurfaceRuntime({
    renderer,
    host: { capabilities: { links: { open: (url) => opened.push(url) } } },
  });
  runtime.setSource("Read [Example](https://example.com) for details.");
  assert.equal(renderer.activate(1), true);
  assert.deepEqual(opened, ["https://example.com"]);
  runtime.destroy();
});

test("terminal agent accepts a scripted interaction", () => {
  const example = fileURLToPath(new URL("../examples/terminal-agent.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [example], {
    input: "1\n2\nq\n",
    encoding: "utf8",
    timeout: 5000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Host received report: \{"count":1\}/);
});

test("representation and prompts reflect host capabilities", () => {
  assert.equal(chooseRepresentation({}).representation, "markdown");
  assert.equal(chooseRepresentation({ interactive: true }).representation, "core");
  assert.equal(
    chooseRepresentation({ needsExtension: "Map", structured: true }).representation,
    "core",
  );
  assert.equal(
    chooseRepresentation({
      needsExtension: "Map",
      host: { capabilities: { extensions: [{ name: "Map" }] } },
    }).representation,
    "extension",
  );
  const prompt = buildSurfacePrompt({ actions: [{ name: "report", risk: "read" }] });
  assert.match(prompt, /report/);
  assert.match(prompt, /Sandbox \(L3\): not enabled/);
});

test("primitive metadata cannot be changed by consumers", () => {
  const stack = componentSpec("Stack");
  assert.ok(stack);
  assert.equal(Object.isFrozen(primitiveSpecs()), true);
  assert.equal(Object.isFrozen(stack), true);
  assert.equal(Object.isFrozen(stack.props), true);
  assert.equal(Object.isFrozen(stack.props.gap), true);
  assert.equal(Object.isFrozen(stack.props.gap.values), true);
  assert.throws(() => {
    stack.props.gap = { type: "number" };
  }, TypeError);
  assert.equal(componentSpec("Stack").props.gap.type, "enum");
});

test("incremental scanning handles every split of tags, expressions, and code fences", () => {
  const text = `Intro with \`literal <Button>\`.

\`\`\`text
<Metric label="Example" value={1} />
\`\`\`

<State count={0} />
<Stack><Text>Count {count}</Text><Button onClick={set("count", count + 1)}>Add</Button></Stack>`;
  const expected = compileSurface(text, { final: true });
  assert.deepEqual(expected.diagnostics, []);
  for (let split = 0; split <= text.length; split += 1) {
    const compiler = new SurfaceCompiler();
    const prefix = compiler.push(text.slice(0, split));
    assert.equal(validateSurfaceIR(prefix.ir).ok, true, `prefix at ${split}`);
    compiler.push(text.slice(split));
    assert.deepEqual(compiler.finish(), expected, `split at ${split}`);
  }
});
