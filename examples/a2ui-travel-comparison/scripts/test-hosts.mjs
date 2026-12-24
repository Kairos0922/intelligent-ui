import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { preview } from "vite";
import { DEFAULT_OPTIONS, planTrip } from "../../dsh-travel-planner/lib/planner.js";
import { presentTrip } from "../../dsh-travel-planner/lib/surface.js";
import { openBrowser, pause, stop, until } from "./browser-driver.mjs";

const example = fileURLToPath(new URL("../", import.meta.url));
const macDsh = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh";
const dsh = process.env.DSH_BIN || (existsSync(macDsh) ? macDsh : "dsh");
const home = await mkdtemp(join(tmpdir(), "iui-a2ui-hosts-"));
const env = { ...process.env, DSH_HOME: home, IUI_TRAVEL_TRACE: join(home, "trace.txt") };
delete env.DEEPSEEK_API_KEY;
delete env.OPENAI_API_KEY;
delete env.ANTHROPIC_API_KEY;
let web, server, browser;
let serverLog = "";

// Walk the rendered tree, including the SDK components' shadow roots.
const domHelpers = `(() => {
  const root = [...document.querySelectorAll("[data-a2ui-trip]")].at(-1);
  const buttons = [];
  const text = [];
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) { text.push(node.textContent); return; }
    if (node.nodeType === Node.ELEMENT_NODE && ["STYLE","SCRIPT"].includes(node.tagName)) return;
    if (node.nodeType === Node.ELEMENT_NODE && node.tagName === "BUTTON") buttons.push(node);
    for (const child of (node.shadowRoot || node).childNodes) visit(child);
  }
  if (root && !root.closest("[hidden]") && root.getBoundingClientRect().height > 0) visit(root);
  return { buttons, text: text.join(" ").replace(/\\s+/g, " ") };
})()`;

try {
  web = await preview({
    configFile: false,
    root: example,
    logLevel: "error",
    preview: { host: "127.0.0.1", port: 0, strictPort: true },
  });
  const address = web.httpServer.address();
  assert.ok(address && typeof address === "object");
  browser = await openBrowser(home);
  const { evaluate, send } = browser;
  async function state() {
    return evaluate(`(() => { const s = ${domHelpers};
      return {text:s.text, buttons:s.buttons.map(b=>b.textContent.trim()).filter(Boolean)}; })()`);
  }
  async function click(label) {
    const clicked = await evaluate(`(() => { const s = ${domHelpers};
      const b = s.buttons.find(b=>b.textContent.trim()===${JSON.stringify(label)});
      if (!b) return false; b.click(); return true; })()`);
    assert.ok(clicked, `Button unavailable: ${label}`);
  }
  async function ready() {
    return until(
      async () => (await state()).buttons.includes("重新规划"),
      "Travel controls did not render.",
    );
  }
  async function exercise(host) {
    const initial = presentTrip(planTrip(DEFAULT_OPTIONS), false);
    assert.ok((await state()).text.includes(initial.estimate));
    for (const label of ["第一天已完成，第二天下雨", "轻松", "¥1000", "自然风景"])
      await click(label);
    const expected = presentTrip(
      planTrip({
        scenario: "completedRain",
        pace: "relaxed",
        budgetYuan: 1000,
        focus: "nature",
      }),
      true,
    );
    const elapsed = await evaluate(`(async () => {
      const start = performance.now();
      const s = ${domHelpers};
      s.buttons.find(b=>b.textContent.trim()==="重新规划").click();
      for (let i=0;i<300;i++) {
        const current = ${domHelpers};
        if (current.text.includes(${JSON.stringify(expected.estimate)}) && current.text.includes("已完成"))
          return performance.now()-start;
        await new Promise(requestAnimationFrame);
      }
      return -1;
    })()`);
    assert.ok(elapsed >= 0, `${host} failed to replan. ${JSON.stringify(await state())}`);
    await evaluate(`Object.defineProperty(navigator,"clipboard",{configurable:true,value:{
      writeText:async text=>{window.__tripCopied=text}
    }});`);
    await click("复制行程");
    await until(() => evaluate("!!window.__tripCopied"), "Copy action did not complete.");
    assert.equal(await evaluate("window.__tripCopied"), expected.summary);
    await click("固定预约地点关闭");
    await click("重新规划");
    await until(
      async () => (await state()).text.includes("固定预约地点已关闭"),
      "Conflict did not render.",
    );
    assert.ok(!(await state()).buttons.includes("复制行程"));
    return { host, replanToVisibleMs: Math.round(elapsed) };
  }

  let started = performance.now();
  await send("Page.navigate", { url: `http://127.0.0.1:${address.port}/` });
  await ready();
  const litReady = Math.round(performance.now() - started);
  const lit = await exercise("Lit standalone");

  for (const plugin of [
    example,
    fileURLToPath(new URL("../../dsh-travel-planner/", import.meta.url)),
  ]) {
    const installed = spawnSync(
      dsh,
      ["plugin", "--profile", "web", "add", "--offline", `link:${plugin}`],
      { cwd: home, env, encoding: "utf8", timeout: 90000 },
    );
    if (installed.status !== 0)
      throw new Error(
        `DSH plugin installation failed: ${installed.error?.message ?? installed.stderr}`,
      );
  }
  const patch = join(home, "fixture.yml");
  const fixture = pathToFileURL(join(example, "test/fixture-model.mjs")).href;
  await writeFile(
    patch,
    `- id: agent-default-model
  config:
    provider: iui-travel-fixture
    model: fixture
- id: session-title-llm
  disabled: true
- insert:
    - id: iui-travel-fixture-model
      name: ${JSON.stringify(fixture)}
`,
  );
  server = spawn(dsh, ["--profile", "web", "--patch", patch, "--no-open", "--port", "0"], {
    cwd: home,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const addLog = (chunk) => {
    serverLog = (serverLog + chunk.toString()).slice(-30000);
  };
  server.stdout.on("data", addLog);
  server.stderr.on("data", addLog);
  const url = await until(() => {
    if (server.exitCode !== null) throw new Error("DSH exited before starting.");
    return serverLog.match(/dsh web:\s*(https?:\/\/[^\s]+)/)?.[1];
  }, "DSH Web did not start.");
  await send("Page.navigate", { url });
  await until(
    () => evaluate('!!document.querySelector("[data-composer-input]")'),
    "DSH composer did not load.",
  );
  await pause(1500);
  await evaluate(`[...document.querySelectorAll("button")].find(b=>b.innerText==="继续")?.click()`);
  await pause(500);
  await evaluate('document.querySelector("[data-composer-input]").focus()');
  await send("Input.insertText", { text: "请规划杭州三日旅行，均衡偏好。" });
  await until(
    () => evaluate(`!!document.querySelector('button[aria-label="发送消息"]:not(:disabled)')`),
    "Send button unavailable.",
  );
  started = performance.now();
  await evaluate(`document.querySelector('button[aria-label="发送消息"]').click()`);
  await until(async () => {
    await evaluate(`[...document.querySelectorAll('button[data-turn-process][aria-expanded="false"],button[data-process-activity="tools"][aria-expanded="false"]')]
      .filter(b=>!b.closest("[hidden]") && b.getBoundingClientRect().height>0).forEach(b=>b.click())`);
    return (await state()).buttons.includes("重新规划");
  }, "DSH travel view did not render.");
  const dshReady = Math.round(performance.now() - started);
  const dshResult = await exercise("DSH Web / React");
  // Compare the existing IUI-2 view in the same DSH session and with the same fixture.
  await until(
    () => evaluate('!!document.querySelector("[data-composer-input]")'),
    "DSH composer unavailable.",
  );
  await evaluate('document.querySelector("[data-composer-input]").focus()');
  await send("Input.insertText", { text: "请用 IUI 规划杭州三日旅行，均衡偏好。" });
  await until(
    () => evaluate(`!!document.querySelector('button[aria-label="发送消息"]:not(:disabled)')`),
    "Send button unavailable.",
  );
  started = performance.now();
  await evaluate(`document.querySelector('button[aria-label="发送消息"]').click()`);
  await until(async () => {
    await evaluate(`[...document.querySelectorAll('button[data-turn-process][aria-expanded="false"],button[data-process-activity="tools"][aria-expanded="false"]')]
      .filter(b=>!b.closest("[hidden]") && b.getBoundingClientRect().height>0).forEach(b=>b.click())`);
    return evaluate(`(() => {const view=[...document.querySelectorAll(".iui-dsh-tool")].at(-1);
      return !!view && !view.closest("[hidden]") && view.getBoundingClientRect().height>0 && !!view.querySelector("select");})()`);
  }, "IUI travel view did not render.");
  const iuiReady = Math.round(performance.now() - started);
  const iuiExpected = presentTrip(
    planTrip({
      scenario: "completedRain",
      pace: "relaxed",
      budgetYuan: 1000,
      focus: "nature",
    }),
    true,
  );
  await until(
    () =>
      evaluate(`[...document.querySelectorAll(".iui-dsh-tool")].at(-1).innerText.includes(
    ${JSON.stringify(presentTrip(planTrip(DEFAULT_OPTIONS), false).estimate)})`),
    "IUI initial result did not render.",
  );
  const iuiElapsed = await evaluate(`(async () => {
    const view = [...document.querySelectorAll(".iui-dsh-tool")].at(-1);
    const selects = view.querySelectorAll("select");
    const values = ["completedRain","relaxed","1000","nature"];
    const start = performance.now();
    selects.forEach((select, i) => {
      select.value = values[i]; select.dispatchEvent(new Event("change", {bubbles:true}));
    });
    for (let i=0;i<300;i++) {
      if (view.innerText.includes(${JSON.stringify(iuiExpected.estimate)}) && view.innerText.includes("已完成"))
        return performance.now()-start;
      await new Promise(requestAnimationFrame);
    }
    return -1;
  })()`);
  assert.ok(iuiElapsed >= 0, "IUI failed to replan.");
  await evaluate(`[...([...document.querySelectorAll(".iui-dsh-tool")].at(-1).querySelectorAll("button"))]
    .find(b=>b.innerText==="复制行程").click()`);
  await until(
    () => evaluate(`window.__tripCopied === ${JSON.stringify(iuiExpected.summary)}`),
    "IUI copy did not complete.",
  );
  await evaluate(`(() => { const select=[...document.querySelectorAll(".iui-dsh-tool")].at(-1).querySelector("select");
    select.value="reservationClosed"; select.dispatchEvent(new Event("change",{bubbles:true})); })()`);
  await until(
    () =>
      evaluate(
        `[...document.querySelectorAll(".iui-dsh-tool")].at(-1).innerText.includes("固定预约地点已关闭")`,
      ),
    "IUI conflict did not render.",
  );
  await send("Page.reload");
  await until(async () => {
    await evaluate(`[...document.querySelectorAll('button[data-turn-process][aria-expanded="false"],button[data-process-activity="tools"][aria-expanded="false"]')]
      .filter(b=>!b.closest("[hidden]") && b.getBoundingClientRect().height>0).forEach(b=>b.click())`);
    const current = await state();
    return (
      current.buttons.includes("重新规划") &&
      current.text.includes(presentTrip(planTrip(DEFAULT_OPTIONS), false).estimate)
    );
  }, "A2UI view did not replay after reload.");
  const trace = await readFile(env.IUI_TRAVEL_TRACE, "utf8");
  assert.deepEqual(trace.trim().split("\n"), ["plan_trip_a2ui", "plan_trip"]);
  assert.deepEqual(browser.exceptions, []);
  console.log(
    JSON.stringify(
      {
        verification:
          "DSH A2UI, Lit A2UI, and DSH IUI passed selection, replan, copy, and conflict checks. DSH A2UI replay passed.",
        timingNote:
          "Single local run. Lit ready starts at navigation. DSH ready starts at send and includes fixture, host, and expansion. A2UI requires an apply click; IUI updates on selection. DSH IUI ran second.",
        lit: { ...lit, readyMs: litReady },
        dshA2ui: { ...dshResult, readyMs: dshReady },
        dshIui: { readyMs: iuiReady, selectionsToVisibleMs: Math.round(iuiElapsed) },
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  if (serverLog) console.error(serverLog.replace(/https?:\/\/[^\s]+/g, "<local-url>").slice(-2000));
  if (browser?.exceptions.length) console.error(browser.exceptions.slice(-3));
  process.exitCode = 1;
} finally {
  await browser?.close();
  await stop(server);
  if (web) await new Promise((resolve) => web.httpServer.close(resolve));
  await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
