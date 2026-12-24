import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function until(check, message, timeout = 45000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = await check();
    if (result) return result;
    await pause(100);
  }
  throw new Error(message);
}

export async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const finished = new Promise((resolve) => child.once("exit", resolve));
  child.kill("SIGTERM");
  await Promise.race([finished, pause(3000)]);
  if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
}

export async function openBrowser(home) {
  const chrome = [
    process.env.CHROME_BIN,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ]
    .filter(Boolean)
    .find((path) => existsSync(path));
  if (!chrome) throw new Error("Set CHROME_BIN to a Chrome or Chromium executable.");
  const browser = spawn(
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
    { stdio: "ignore" },
  );
  let socket;
  try {
    const port = await until(async () => {
      try {
        return (await readFile(join(home, "browser/DevToolsActivePort"), "utf8")).split("\n")[0];
      } catch {
        if (browser.exitCode !== null) throw new Error("Chrome exited before starting.");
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
    const exceptions = [];
    socket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.method === "Runtime.exceptionThrown") {
        exceptions.push(
          message.params.exceptionDetails.exception?.description ?? "Browser exception",
        );
      }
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
    await send("Page.enable");
    await send("Runtime.enable");
    return {
      send,
      evaluate,
      exceptions,
      async close() {
        socket.close();
        await stop(browser);
      },
    };
  } catch (error) {
    socket?.close();
    await stop(browser);
    throw error;
  }
}
