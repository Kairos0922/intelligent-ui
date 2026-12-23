import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DEFAULT_OPTIONS, planTrip } from "../lib/planner.js";
import { presentTrip } from "../lib/surface.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const example = fileURLToPath(new URL("../", import.meta.url));
const macDsh = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh";
const dsh = process.env.DSH_BIN || (existsSync(macDsh) ? macDsh : "dsh");
const chrome = [
  process.env.CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
]
  .filter(Boolean)
  .find((path) => existsSync(path));
if (!chrome) throw new Error("Set CHROME_BIN to a Chrome or Chromium executable.");
const screenshotIndex = process.argv.indexOf("--screenshot");
const screenshot = screenshotIndex < 0 ? undefined : process.argv[screenshotIndex + 1];
if (screenshotIndex >= 0 && !screenshot) throw new Error("--screenshot requires a path.");

const home = await mkdtemp(join(tmpdir(), "iui-dsh-travel-"));
const env = { ...process.env, DSH_HOME: home, IUI_TRAVEL_TRACE: join(home, "trace.txt") };
delete env.DEEPSEEK_API_KEY;
delete env.OPENAI_API_KEY;
delete env.ANTHROPIC_API_KEY;
let server;
let browser;
let socket;
let serverLog = "";
let browserLog = "";
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check, message, timeout = 45000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = await check();
    if (result) return result;
    await pause(150);
  }
  throw new Error(message);
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const finished = new Promise((resolve) => child.once("exit", resolve));
  child.kill("SIGTERM");
  await Promise.race([finished, pause(3000)]);
  if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
}

try {
  const installed = spawnSync(
    dsh,
    ["plugin", "--profile", "web", "add", "--offline", `link:${example}`],
    { cwd: home, env, encoding: "utf8", timeout: 90000 },
  );
  if (installed.status !== 0) {
    throw new Error(
      `DSH plugin installation failed: ${installed.error?.message ?? installed.stderr ?? ""}`,
    );
  }
  const fixture = pathToFileURL(join(example, "test/fixture-model.mjs")).href;
  const patch = join(home, "fixture.yml");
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
  const addServerLog = (chunk) => {
    serverLog = (serverLog + chunk.toString()).slice(-30000);
  };
  server.stdout.on("data", addServerLog);
  server.stderr.on("data", addServerLog);
  server.on("error", (error) => {
    serverLog += error.message;
  });
  const url = await until(() => {
    if (server.exitCode !== null) throw new Error("DSH exited before starting the Web UI.");
    return serverLog.match(/dsh web:\s*(https?:\/\/[^\s]+)/)?.[1];
  }, "DSH Web did not start.");
  browser = spawn(
    chrome,
    [
      "--headless=new",
      "--no-first-run",
      "--no-default-browser-check",
      "--window-size=1600,1200",
      "--remote-debugging-port=0",
      `--user-data-dir=${join(home, "browser")}`,
      "about:blank",
    ],
    { cwd: home, stdio: ["ignore", "ignore", "pipe"] },
  );
  browser.stderr.on("data", (chunk) => {
    browserLog = (browserLog + chunk.toString()).slice(-5000);
  });
  browser.on("error", (error) => {
    browserLog += error.message;
  });
  const port = await until(async () => {
    try {
      return (await readFile(join(home, "browser/DevToolsActivePort"), "utf8")).split("\n")[0];
    } catch {
      return null;
    }
  }, "Chrome did not start.");
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const tab = tabs.find((item) => item.type === "page");
  if (!tab?.webSocketDebuggerUrl) throw new Error("Chrome page unavailable.");
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let sequence = 0;
  const pending = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    clearTimeout(request.timer);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  };
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timed out on ${method}`));
      }, 15000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const result = await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) {
      throw new Error(
        result.exceptionDetails.exception?.description ?? result.exceptionDetails.text,
      );
    }
    return result.result?.value;
  }
  async function submit() {
    await until(
      () => evaluate(`!!document.querySelector("[data-composer-input]")`),
      "Composer unavailable.",
    );
    await pause(500);
    await evaluate(`document.querySelector("[data-composer-input]").focus()`);
    await send("Input.insertText", { text: "请规划杭州三日旅行，均衡偏好。" });
    await until(
      () => evaluate(`!!document.querySelector('button[aria-label="发送消息"]:not(:disabled)')`),
      "Send button unavailable.",
    );
    await evaluate(`document.querySelector('button[aria-label="发送消息"]').click()`);
  }
  async function expand() {
    await until(async () => {
      await evaluate(`[...document.querySelectorAll('button[data-turn-process][aria-expanded="false"],button[data-process-activity="tools"][aria-expanded="false"]')]
          .filter(b=>!b.closest('[hidden]') && b.getBoundingClientRect().height > 0)
          .forEach(b=>b.click())`);
      return evaluate(`(() => {const view=[...document.querySelectorAll(".iui-dsh-tool")].at(-1);
          return !!view && !view.closest("[hidden]") && view.getBoundingClientRect().height > 0})()`);
    }, "Travel view did not expand.");
  }
  async function select(index, value) {
    await evaluate(`(() => {const s=[...document.querySelectorAll(".iui-dsh-tool")].at(-1).querySelectorAll("select")[${index}];
      if(!s) throw Error("Select missing"); s.value=${JSON.stringify(value)};
      s.dispatchEvent(new Event("change",{bubbles:true}));})()`);
  }
  const viewText = () =>
    evaluate(`[...document.querySelectorAll(".iui-dsh-tool")].at(-1)?.innerText || ""`);
  async function showFullDetailsForScreenshot() {
    await evaluate(`document.querySelector('button[aria-label="账号菜单"]').click()`);
    await until(
      () =>
        evaluate(
          `!![...document.querySelectorAll('[role="menuitem"]')].find(b=>b.innerText.startsWith("设置"))`,
        ),
      "DSH settings menu unavailable.",
    );
    await evaluate(
      `[...document.querySelectorAll('[role="menuitem"]')].find(b=>b.innerText.startsWith("设置")).click()`,
    );
    await until(
      () =>
        evaluate(
          `!![...document.querySelectorAll("button")].find(b=>b.innerText.trim()==="详细" && b.getBoundingClientRect().height>0)`,
        ),
      "DSH work details setting unavailable.",
    );
    await evaluate(
      `[...document.querySelectorAll("button")].find(b=>b.innerText.trim()==="详细" && b.getBoundingClientRect().height>0).click()`,
    );
    await until(
      () =>
        evaluate(
          `!![...document.querySelectorAll('[role="menuitem"]')].find(b=>b.innerText.trim()==="完全展开")`,
        ),
      "DSH expanded details option unavailable.",
    );
    await evaluate(
      `[...document.querySelectorAll('[role="menuitem"]')].find(b=>b.innerText.trim()==="完全展开").click()`,
    );
    await pause(500);
    await evaluate(
      `[...document.querySelectorAll("button")].find(b=>b.innerText.trim()==="关闭" && b.getBoundingClientRect().height>0).click()`,
    );
    await pause(500);
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1600,
      height: 1900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await expand();
  }
  async function capture(destination) {
    await evaluate(
      `[...document.querySelectorAll(".iui-dsh-tool")].at(-1).scrollIntoView({block:"start"})`,
    );
    await pause(500);
    const shot = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, Buffer.from(shot.data, "base64"));
  }
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1600,
    height: 1200,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Page.navigate", { url });
  await until(
    () => evaluate(`!!document.querySelector("[data-composer-input]")`),
    "DSH page did not load.",
  );
  await pause(1500);
  await evaluate(`[...document.querySelectorAll("button")].find(b=>b.innerText==="继续")?.click()`);
  await pause(500);
  await submit();
  await until(
    () => evaluate(`document.querySelectorAll(".iui-dsh-tool select").length >= 4`),
    "Travel tool view did not render.",
  );
  await expand();
  const base = presentTrip(planTrip(DEFAULT_OPTIONS), false);
  assert.ok((await viewText()).includes(base.estimate));
  assert.ok((await viewText()).includes(base.remaining));
  if (screenshot) {
    await showFullDetailsForScreenshot();
    await capture(resolve(root, screenshot));
  }
  await select(0, "completedRain");
  await select(1, "relaxed");
  await select(2, "1000");
  await select(3, "nature");
  const expected = presentTrip(
    planTrip({ focus: "nature", scenario: "completedRain", pace: "relaxed", budgetYuan: 1000 }),
    true,
  );
  await until(async () => {
    const text = await viewText();
    return text.includes(expected.estimate) && text.includes("已完成");
  }, "Replanned total did not update.");
  assert.ok((await viewText()).includes("已完成"));
  if (screenshot) {
    const destination = resolve(root, screenshot);
    const extension = extname(destination);
    await capture(`${destination.slice(0, -extension.length)}-replanned${extension}`);
  }
  await evaluate(`Object.defineProperty(navigator,"clipboard",{configurable:true,value:{
    writeText:async text=>{window.__iuiTravelCopied=text}
  }});`);
  await evaluate(
    `[...document.querySelectorAll(".iui-dsh-tool button")].find(b=>b.innerText==="复制行程").click()`,
  );
  await until(() => evaluate(`!!window.__iuiTravelCopied`), "Copy action did not reach DSH.");
  assert.equal(await evaluate("window.__iuiTravelCopied"), expected.summary);
  await select(0, "reservationClosed");
  await until(
    async () => (await viewText()).includes("固定预约地点已关闭"),
    "Conflict was not displayed.",
  );
  assert.equal(
    await evaluate(
      `[...document.querySelectorAll(".iui-dsh-tool")].at(-1).querySelectorAll("button").length`,
    ),
    0,
  );
  await send("Page.reload");
  await until(
    () => evaluate(`!!document.querySelector(".iui-dsh-tool select")`),
    "Travel view did not replay after reload.",
  );
  await submit();
  await until(async () => {
    try {
      return (await readFile(env.IUI_TRAVEL_TRACE, "utf8")).trim().split("\n").length >= 2;
    } catch {
      return false;
    }
  }, "The second tool call was not made.");
  await until(
    () => evaluate(`document.querySelectorAll(".iui-dsh-tool").length >= 2`),
    "Second travel view did not render.",
  );
  console.log(
    "DSH Web travel verification passed. Local fixture model, replanning, copy, conflict, replay and repeat call.",
  );
} catch (error) {
  const detail = serverLog.replace(/https?:\/\/[^\s]+/g, "<local-url>").slice(-2500);
  console.error(error instanceof Error ? error.message : String(error));
  if (detail) console.error(detail);
  if (browserLog.includes("Error"))
    console.error("Chrome reported startup or runtime diagnostics.");
  process.exitCode = 1;
} finally {
  socket?.close();
  await stop(browser);
  await stop(server);
  await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
