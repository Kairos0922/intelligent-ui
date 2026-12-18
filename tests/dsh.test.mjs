import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../packages/dsh/lib/index.js";
import {
  DSH_ALLOWED_RISKS,
  DSH_MANIFEST,
  applyDayPlanPatch,
  applyOfflineQueue,
  createDshDayPlanHost,
  createMemoryDayPlanStorage,
  dshFilterPrompt,
  dshForwardBlockEvent,
  installPassLifecycleCleanup,
  isSignedOutAccountState,
} from "../packages/dsh/lib/index.js";

function register() {
  let tool;
  let prompt = "";
  const ctx = {
    effect() {
      return () => {};
    },
    systemPrompt: {
      getSectionOrder() {
        return 0;
      },
      section(section) {
        prompt = section.text;
      },
    },
    tools: {
      register(value) {
        tool = value;
      },
    },
  };
  apply(ctx);
  assert.ok(tool, "render_iui is registered");
  return { tool, prompt };
}

function answerOps(overrides = {}) {
  return [
    {
      t: "answer",
      schemaVersion: "1.0",
      locale: "en-US",
      timeZone: "UTC",
      slots: {
        conclusion: { kind: "op", id: "conclusion" },
        primaryArtifact: { kind: "comp", id: "c1" },
        ...(overrides.actions?.length
          ? { primaryAction: { kind: "action", id: overrides.actions[0].id } }
          : {}),
      },
      ...(overrides.actions ? { actions: overrides.actions } : {}),
      provenance: {
        authority: "claimed",
        source: { id: "dsh-session", kind: "host" },
        retrievedAt: "2026-11-10T00:00:00Z",
        verification: {
          sourceIdentity: "unverified",
          integrity: "unverified",
          schema: "valid",
          crossSource: "not_checked",
        },
      },
    },
    { t: "p", lvl: 0, id: "conclusion" },
    { t: "md", v: "The comparison is ready." },
    {
      t: "comp",
      id: "c1",
      type: "tabs",
      props: {
        items: ["Cost", "Speed"],
        panels: { Cost: "Low", Speed: "High" },
      },
    },
    { t: "done" },
  ];
}

test("DSH declares only read or reversible actions and confirms reversible ones", () => {
  assert.ok(DSH_MANIFEST.actions.length > 0);
  for (const action of DSH_MANIFEST.actions) {
    assert.ok(DSH_ALLOWED_RISKS.has(action.risk), `${action.name} risk is allowed`);
    assert.notEqual(action.risk, "irreversible");
    if (action.risk === "reversible") {
      assert.equal(action.requiresConfirmation, true, `${action.name} asks for confirmation`);
    }
  }
  assert.equal(DSH_MANIFEST.capabilities.canWriteCalendar, false);
  assert.equal(DSH_MANIFEST.capabilities.canOpenWallet, false);
  assert.equal(DSH_MANIFEST.capabilities.canVerifyPass, true);
  assert.equal(
    DSH_MANIFEST.actions.some((action) => action.name === "add_to_calendar"),
    false,
  );
  assert.equal(
    DSH_MANIFEST.actions.some((action) => action.name === "save_note"),
    true,
  );
  for (const name of ["show_code", "refresh", "request_verification", "open_issuer_link"]) {
    assert.equal(
      DSH_MANIFEST.actions.some((action) => action.name === name),
      true,
      `${name} is declared`,
    );
  }
  for (const name of ["show_task", "complete_task", "open_calendar", "set_reminder", "request_notification", "host_conflict_report"]) {
    assert.equal(
      DSH_MANIFEST.actions.some((action) => action.name === name),
      true,
      `${name} is declared`,
    );
  }
});

test("DSH Day plan host applies user-over-model conflicts", () => {
  const host = createDshDayPlanHost();
  host.setTasks([{ id: "t1", title: "Buy milk", status: "done", completedAt: "2026-11-20T10:00:00Z" }]);

  const modelReset = applyDayPlanPatch(
    { id: "t1", title: "Buy milk", status: "done", completedAt: "2026-11-20T10:00:00Z" },
    { id: "t1", title: "Buy milk", status: "pending" },
    "model",
  );
  assert.equal(modelReset.status, "done", "model cannot resurrect user-completed tasks");

  const userReopen = applyDayPlanPatch(modelReset, { id: "t1", title: "Buy milk", status: "pending" }, "user");
  assert.equal(userReopen.status, "pending", "user override wins");

  const hostComplete = applyDayPlanPatch({ id: "t1", title: "Buy milk", status: "pending" }, { id: "t1", title: "Buy milk", status: "done" }, "user");
  assert.equal(hostComplete.status, "done");
  host.setTasks([hostComplete]);
  host.completeTask("t1");
  const tasks = host.getTasks();
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].status, "done");
});

test("DSH Day plan host executes reminder updates and conflict reports", () => {
  const storage = createMemoryDayPlanStorage([{ id: "t1", title: "Buy milk", status: "pending" }]);
  const host = createDshDayPlanHost({ storage });
  host.openTask("t1");
  host.setReminder("t1", "2026-11-21T09:00:00Z");
  assert.equal(storage.getTasks().find((task) => task.id === "t1")?.reminderAt, "2026-11-21T09:00:00Z");
  host.requestNotification("t1");
  host.reportConflict("t1", "conflict with user state");
});

test("DSH Day plan host persists through DayPlanStorage and applies offline queue", () => {
  const storage = createMemoryDayPlanStorage([{ id: "t1", title: "Buy milk", status: "done", completedAt: "2026-11-20T10:00:00Z" }]);
  const host = createDshDayPlanHost({ storage });
  assert.equal(host.getTasks()[0].status, "done");
  host.completeTask("t1");
  assert.equal(storage.getTasks()[0].status, "done");

  const merged = applyOfflineQueue(
    storage.getTasks(),
    [
      { id: "t2", title: "Write report", status: "pending", deadlineAt: "2026-11-21T10:00:00Z", sequence: 2 },
      { id: "t1", status: "pending", sequence: 1 },
      { id: "t3", title: "Read email", status: "pending", sequence: 0 },
    ],
  );
  assert.deepEqual(merged.map((task) => task.id), ["t1", "t3", "t2"]);
  assert.equal(merged.find((task) => task.id === "t1")?.status, "done", "host done wins over offline pending");
  assert.equal(merged.find((task) => task.id === "t2")?.title, "Write report");
  assert.equal(merged.find((task) => task.id === "t3")?.title, "Read email");
});

test("DSH clears pass state when the account signs out or a session is disposed", () => {
  const listeners = new Map();
  const ctx = {
    effect(callback) {
      callback();
    },
    on(name, listener, options) {
      listeners.set(name, { listener, options });
      return () => {};
    },
  };
  let clears = 0;
  installPassLifecycleCleanup(ctx, async () => {
    clears++;
  });

  assert.equal(listeners.get("account-ui/change")?.options?.global, true);
  assert.equal(listeners.get("session/disposed")?.options?.global, true);
  assert.equal(isSignedOutAccountState({ view: { status: "signed-out" } }), true);
  assert.equal(isSignedOutAccountState({ view: { status: "credential-stored" } }), false);
  assert.equal(isSignedOutAccountState(null), false);
  assert.equal(isSignedOutAccountState({}), false);

  listeners.get("account-ui/change").listener({ view: { status: "credential-stored" } }, false);
  assert.equal(clears, 0, "signed-in updates leave pass state alone");
  listeners.get("account-ui/change").listener({ view: { status: "signed-out" } }, true);
  assert.equal(clears, 1, "account sign-out wipes pass state");
  listeners.get("session/disposed").listener({});
  assert.equal(clears, 2, "session disposal also wipes pass state");
});

test("DSH registers render_iui with the shared manifest and envelope rules", () => {
  const { tool, prompt } = register();
  assert.equal(tool.name, "render_iui");
  assert.match(tool.description, /Answer Envelope|answer envelope/);
  assert.match(prompt, /DSH host rules/);
  assert.match(prompt, /\[iui-action\]/);
  assert.match(prompt, /save_note/);
  assert.match(prompt, /answer envelope/i);
  assert.match(prompt, /complete replacement/i);
  assert.match(prompt, /never send patch or delta/i);
});

test("DSH execute validates the Answer Envelope and declared actions", async () => {
  const { tool } = register();
  const value = await tool.execute({
    ops: answerOps({
      actions: [
        {
          id: "a1",
          name: "save_note",
          args: { title: "Comparison", body: "Cost is low and speed is high." },
        },
      ],
    }),
  });

  assert.equal(value.legacy, false);
  assert.equal(value.issues.length, 0);
  assert.equal(value.envelope.actions[0].name, "save_note");
  assert.equal(value.ops.length, 5);
  assert.equal(value.ops[3].type, "tabs");
  assert.deepEqual(tool.output.presentationMeta({}, value).envelope, value.envelope);
  assert.match(tool.output.render({}, value)[0].text, /answer envelope/);
});

test("DSH execute rejects undeclared and irreversible actions", async () => {
  const { tool } = register();
  const value = await tool.execute({
    ops: answerOps({
      actions: [
        {
          id: "a1",
          name: "delete_everything",
          args: {},
        },
      ],
    }),
  });

  assert.ok(value.issues.length > 0, "the undeclared action is reported");
  assert.equal(
    value.envelope?.actions?.some((action) => action.name === "delete_everything") ?? false,
    false,
    "the undeclared action is not kept",
  );
});

test("DSH execute keeps legacy answers renderable and marks them legacy", async () => {
  const { tool } = register();
  const value = await tool.execute({
    ops: [
      { t: "p", lvl: 0 },
      { t: "md", v: "A plain legacy answer." },
      { t: "done" },
    ],
  });

  assert.equal(value.legacy, true);
  assert.equal(value.envelope, null);
  assert.equal(value.ops.length, 3);
  assert.match(tool.output.render({}, value)[0].text, /legacy mode/);
});

test("DSH tells the model to resend a complete interface after an empty or invalid update", () => {
  const { tool } = register();
  const text = tool.output.render(
    {},
    {
      ops: [],
      issues: [{ path: "$", message: "invalid delta op" }],
      envelope: null,
      legacy: false,
    },
  )[0].text;
  assert.match(text, /No interface was rendered/);
  assert.match(text, /Resend the complete interface/);
  assert.match(text, /do not send patch or delta ops/);
});

test("P9-67 partial validation keeps the interface and never asks for a second render call", async () => {
  const { tool, prompt } = register();
  assert.match(prompt, /include every required `args` field/);
  assert.match(prompt, /copy_text.*text/);
  const value = await tool.execute({
    ops: answerOps({
      actions: [{ id: "a1", name: "copy_text", confirmHint: "Copy summary" }],
    }),
  });
  assert.ok(value.issues.some((issue) => issue.code === "invalid_args"));
  assert.equal(value.envelope.actions, undefined);
  assert.equal(value.ops.find((op) => op.t === "answer").actions, undefined);
  const text = tool.output.render({}, value)[0].text;
  assert.match(text, /Rendered 5 valid op/);
  assert.match(text, /visible to the user/);
  assert.match(text, /Do not call render_iui again in this turn/);
  assert.doesNotMatch(text, /resend/i);
});

test("desktop fix: local view events stay local, manifest actions forward", () => {
  assert.equal(dshForwardBlockEvent("select"), false);
  assert.equal(dshForwardBlockEvent("step"), false);
  assert.equal(dshForwardBlockEvent("view"), false);
  assert.equal(dshForwardBlockEvent("filter"), false);
  assert.equal(dshForwardBlockEvent("filter", "map"), false);
  assert.equal(dshForwardBlockEvent("filter", "filterBar"), true);
  assert.equal(dshForwardBlockEvent("complete_task"), true);
  assert.equal(dshForwardBlockEvent("refresh"), true);
  assert.equal(dshForwardBlockEvent("save_note"), true);
});

test("filterBar search becomes plain user text without an action envelope", () => {
  assert.equal(
    dshFilterPrompt({
      query: "West Lake",
      filters: { area: "Lakeside", budget: "Under €240" },
    }),
    "Search: West Lake · area: Lakeside · budget: Under €240",
  );
  assert.equal(dshFilterPrompt({ query: "", filters: {} }), "Search: all results");
  assert.equal(dshFilterPrompt(undefined), "Search: all results");
});

test("P9-32 default-deny: submit and unknown events never forward", () => {
  assert.equal(dshForwardBlockEvent("submit"), false);
  assert.equal(dshForwardBlockEvent("change"), false);
  assert.equal(dshForwardBlockEvent("copy"), false);
  assert.equal(dshForwardBlockEvent("flip"), false);
  assert.equal(dshForwardBlockEvent("unknown_event"), false);
  for (const action of DSH_MANIFEST.actions) {
    assert.equal(dshForwardBlockEvent(action.name), true, `${action.name} forwards`);
  }
});

test("P9-32 prompt rules and client source carry no envelope-to-session path", async () => {
  const { prompt } = register();
  assert.match(prompt, /arrive as normal user text/);
  assert.match(prompt, /filter bar searches arrive as normal user text/);
  assert.match(prompt, /executed by the host locally/);
  assert.match(prompt, /iui-action/);
  assert.doesNotMatch(prompt, /context reminders/);
  const { readFileSync } = await import("node:fs");
  const clientSource = readFileSync(
    new URL("../packages/dsh/src/client.tsx", import.meta.url),
    "utf8",
  );
  assert.equal(clientSource.includes("injectAction"), true);
  assert.equal(clientSource.includes("<system-reminder>"), false);
});

test("P9-31 duplicate render call is flagged and prompt states envelope shapes", async () => {
  const { tool, prompt } = register();
  assert.match(prompt, /slots.*OBJECT/);
  assert.match(prompt, /issuer, host, user, model, derived/);
  assert.match(prompt, /full UTC instant/);
  const ops = answerOps();
  ops[2].v = "Duplicate probe unique 2026-12-07.";
  const first = await tool.execute({ ops });
  assert.notEqual(first.duplicate, true);
  const second = await tool.execute({ ops });
  assert.equal(second.duplicate, true);
  assert.match(tool.output.render({}, second)[0].text, /already visible to the user/);
  assert.match(tool.output.render({}, second)[0].text, /Do not call render_iui again/);
});

test("P9-32 form prompt always carries every selected value", async () => {
  const { formCtaPrompt } = await import("../packages/core/dist-lib/agent.js");
  assert.equal(
    formCtaPrompt("确认组合", "我选好了，请重新排", ["湖滨精品 ¥600", "印象西湖"]),
    "我选好了，请重新排 (湖滨精品 ¥600 · 印象西湖)",
  );
  assert.equal(formCtaPrompt("确认组合", "选了{0}和{1}", ["A", "B"]), "选了A和B");
  assert.equal(formCtaPrompt("确认组合", undefined, ["A", "B"]), "确认组合: A · B");
  assert.equal(formCtaPrompt("确认组合", "选了{0}", ["A", "B"]), "选了A (B)");
});

test("P9-35 host image contract: optional img fields and no-fabrication rules", async () => {
  const { prompt } = register();
  assert.match(prompt, /Never invent image URLs/);
  assert.match(prompt, /web search tool is available/);
  const { BLOCK_CATALOG } = await import("../packages/core/dist-lib/agent.js");
  const timeline = BLOCK_CATALOG.find((b) => b.type === "timeline");
  const dayList = BLOCK_CATALOG.find((b) => b.type === "dayList");
  assert.ok(timeline?.props?.properties?.items?.items?.properties?.img, "timeline items carry img");
  assert.equal(timeline.props.properties.items.items.required.includes("img"), false);
  assert.equal(dayList.props.properties.items.items.required.includes("img"), false);
});

test("P9-40 resolveTheme maps host overrides onto semantic tokens", async () => {
  const { resolveTheme } = await import("../packages/core/dist-lib/agent.js");
  assert.equal(resolveTheme()["--iui-density-scale"], "1");
  assert.equal(resolveTheme()["--iui-option-min-height"], "48px");
  const resolved = resolveTheme({
    mode: "auto",
    density: "compact",
    colors: { accent: "#2f66b8", actionPrimary: "#17181b", textPrimary: "#232428" },
    typography: { fontFamily: "system-ui, sans-serif", baseFontSize: "14px", lineHeight: 1.6 },
    shape: { radiusCard: "12px", radiusControl: "8px" },
  });
  assert.equal(resolved["--iui-accent"], "#2f66b8");
  assert.equal(resolved["--iui-focus"], "#2f66b8");
  assert.equal(resolved["--iui-button-primary-bg"], "#17181b");
  assert.equal(resolved["--iui-solid"], "#17181b");
  assert.equal(resolved["--iui-text"], "#232428");
  assert.equal(resolved["--iui-font"], "system-ui, sans-serif");
  assert.equal(resolved["--iui-line-height"], "1.6");
  assert.equal(resolved["--iui-radius-lg"], "12px");
  assert.equal(resolved["--iui-radius-md"], "8px");
  assert.equal(resolved["--iui-density-scale"], "0.92");
});


test("P9-41 GDS createTheme validates, resolves auto mode and density presets", async () => {
  const { createTheme, DENSITY_PRESETS, validateTheme } = await import(
    "../packages/core/dist-lib/agent.js"
  );
  assert.equal(DENSITY_PRESETS.compact.optionMinHeight, "40px");
  assert.equal(DENSITY_PRESETS.comfortable.optionMinHeight, "48px");
  assert.equal(DENSITY_PRESETS.spacious.buttonHeight, "48px");
  const dark = createTheme({ mode: "auto", density: "compact" }, { dark: true });
  assert.equal(dark.mode, "dark");
  assert.equal(dark.density, "compact");
  assert.equal(dark.cssVariables["--iui-option-min-height"], "40px");
  assert.deepEqual(dark.warnings, []);
  const light = createTheme({ mode: "auto" });
  assert.equal(light.mode, "light");
  const { resolveTheme } = await import("../packages/core/dist-lib/agent.js");
  const resolved = resolveTheme({
    density: "spacious",
    colors: { accent: "not-a-color", surfaceSelected: "#eef1f5", success: "#2e7d46" },
    typography: { baseFontSize: "64px", lineHeight: 9 },
    shape: { radiusCard: "12px" },
    borders: { subtle: "#111111", shadow: "medium" },
  });
  assert.equal(resolved["--iui-accent"], undefined, "invalid accent falls back");
  assert.equal(resolved["--iui-font-size"], undefined, "oversized base font falls back");
  assert.equal(resolved["--iui-line-height"], undefined, "invalid line height falls back");
  assert.equal(resolved["--iui-option-selected-bg"], "#eef1f5");
  assert.equal(resolved["--iui-success"], "#2e7d46");
  assert.equal(resolved["--iui-border-soft"], "#111111");
  assert.equal(resolved["--iui-radius-lg"], "12px");
  assert.equal(resolved["--iui-option-min-height"], "56px");
  const problems = validateTheme({
    density: "cozy",
    colors: { accent: "not-a-color" },
    typography: { baseFontSize: "64px" },
    borders: { shadow: "huge" },
  });
  assert.equal(problems.length, 4);
  assert.match(problems[0], /density/);
  assert.match(problems[1], /colors\.accent/);
  assert.match(problems[2], /baseFontSize/);
  assert.match(problems[3], /borders\.shadow/);
});

test("P9-42 layout group resolves and validates", async () => {
  const { resolveTheme, validateTheme, DENSITY_PRESETS } = await import(
    "../packages/core/dist-lib/agent.js"
  );
  assert.equal(DENSITY_PRESETS.comfortable.pagePaddingInline, "20px");
  assert.equal(DENSITY_PRESETS.comfortable.sectionGap, "32px");
  assert.equal(DENSITY_PRESETS.compact.pagePaddingInline, "16px");
  const resolved = resolveTheme({
    layout: { pagePaddingInline: "24px", gridGap: "20px", timelineColumnWidth: "120px" },
  });
  assert.equal(resolved["--iui-page-padding-inline"], "24px");
  assert.equal(resolved["--iui-grid-gap"], "20px");
  assert.equal(resolved["--iui-timeline-column-width"], "120px");
  assert.equal(resolved["--iui-content-gap"], "16px", "density preset supplies content gap");
  const problems = validateTheme({ layout: { gridGap: "wide" } });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /layout\.gridGap/);
});

test("P9-64 art-direction presets drive host palette and figure caption hierarchy", async () => {
  const { ART_DIRECTION_PRESETS, createTheme, resolveTheme, validateTheme } = await import(
    "../packages/core/dist-lib/agent.js"
  );
  assert.deepEqual(Object.keys(ART_DIRECTION_PRESETS), ["quietSignal", "gallery", "technical"]);
  for (const [name, preset] of Object.entries(ART_DIRECTION_PRESETS)) {
    assert.equal(preset.light.artDirection, undefined);
    assert.equal(preset.dark.artDirection, undefined);
    assert.deepEqual(validateTheme({ ...preset.light, artDirection: name }), []);
    assert.deepEqual(validateTheme({ ...preset.dark, artDirection: name, mode: "dark" }), []);
    const resolved = createTheme({ artDirection: name, mode: "dark" }, { dark: true });
    assert.equal(resolved.mode, "dark");
    assert.equal(resolved.artDirection, name);
    assert.deepEqual(resolved.warnings, []);
  }
  const gallery = createTheme({ artDirection: "gallery" });
  assert.equal(gallery.cssVariables["--iui-surface"], "#fffdf8");
  assert.equal(gallery.cssVariables["--iui-button-primary-bg"], "#6f5636");
  assert.equal(gallery.cssVariables["--iui-link"], "#6f5636");
  assert.equal(gallery.cssVariables["--iui-caption-size"], "12px");
  assert.equal(gallery.cssVariables["--iui-caption-tracking"], "0.08em");
  assert.equal(gallery.cssVariables["--iui-caption-transform"], "uppercase");
  assert.equal(gallery.cssVariables["--iui-radius-lg"], "4px");
  const galleryDark = createTheme({ artDirection: "gallery", mode: "auto", density: "compact" }, { dark: true });
  assert.equal(galleryDark.mode, "dark");
  assert.equal(galleryDark.cssVariables["--iui-surface"], "#211e1a");
  assert.equal(galleryDark.cssVariables["--iui-button-primary-text"], "#1b1814");
  assert.equal(galleryDark.cssVariables["--iui-option-min-height"], "40px");
  const overridden = createTheme({
    artDirection: "gallery",
    colors: { actionPrimary: "#123456", link: "#654321" },
    typography: { captionSize: "14px", captionTracking: "0.02em", captionTransform: "none" },
  });
  assert.equal(overridden.cssVariables["--iui-button-primary-bg"], "#123456");
  assert.equal(overridden.cssVariables["--iui-link"], "#654321");
  assert.equal(overridden.cssVariables["--iui-caption-size"], "14px");
  assert.equal(overridden.cssVariables["--iui-caption-tracking"], "0.02em");
  assert.equal(overridden.cssVariables["--iui-caption-transform"], "none");
  assert.equal(overridden.cssVariables["--iui-radius-lg"], "4px");
  const directDark = resolveTheme({ artDirection: "technical", mode: "dark" });
  assert.equal(directDark["--iui-surface"], "#181b21");
  assert.equal(resolveTheme({ artDirection: "quietSignal" })["--iui-surface"], undefined);
  const problems = validateTheme({
    artDirection: "retro",
    typography: { captionSize: "20px", captionTracking: "wide", captionTransform: "smallcaps" },
  });
  assert.equal(problems.length, 4);
  assert.match(problems[0], /captionSize/);
  assert.match(problems[1], /captionTracking/);
  assert.match(problems[2], /captionTransform/);
  assert.match(problems[3], /artDirection/);
});

test("P9-43 timeline pattern guidance reaches the prompt", async () => {
  const { prompt } = register();
  assert.match(prompt, /one event per item/);
  assert.match(prompt, /phase in the date label/);
  assert.match(prompt, /sequence goes to `timeline`/);
});

test("P9-50 information order guidance reaches prompts", async () => {
  const { prompt } = register();
  assert.match(prompt, /Required order for travel answers/);
  assert.match(prompt, /Never put the form after the timeline/);
  assert.match(prompt, /Do not open with a full-width image/);
});

test("P9-66 verdict, table and list composition guidance reaches prompts", async () => {
  const { prompt } = register();
  assert.match(prompt, /Lead with the verdict/);
  assert.match(prompt, /Tables are for short comparisons/);
  assert.match(prompt, /use `properties`/);
  assert.match(prompt, /Keep list items contiguous/);
  assert.match(prompt, /heading ops take no lists/);
});

