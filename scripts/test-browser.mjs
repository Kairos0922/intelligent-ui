import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const candidates = [
  process.env.CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);
const chrome = candidates.find((path) => existsSync(path));
if (!chrome) throw new Error("Set CHROME_BIN to a Chrome or Chromium executable.");

const directory = await mkdtemp(join(tmpdir(), "iui-browser-"));
try {
  const html = await readFile(new URL("../tests/browser.html", import.meta.url), "utf8");
  const core = await readFile(new URL("../packages/core/dist-lib/index.js", import.meta.url));
  const moduleUrl = `data:text/javascript;base64,${core.toString("base64")}`;
  const page = join(directory, "test.html");
  await writeFile(page, html.replace('"/core.js"', JSON.stringify(moduleUrl)));
  const output = await new Promise((resolve, reject) => {
    const child = spawn(chrome, [
      "--headless",
      "--disable-gpu",
      "--no-first-run",
      `--user-data-dir=${join(directory, "profile")}`,
      "--dump-dom",
      "--virtual-time-budget=5000",
      pathToFileURL(page).href,
    ]);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code, signal) =>
      code === 0
        ? resolve(stdout)
        : reject(new Error(`Browser exited ${code ?? signal}: ${stderr}`)),
    );
  });
  if (!output.includes('data-result="pass"')) {
    throw new Error(
      `Browser verification failed:\n${output.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1] ?? output}`,
    );
  }
  console.log("Browser verification passed");
} finally {
  await rm(directory, { recursive: true, force: true });
}
