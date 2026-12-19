#!/usr/bin/env node
/**
 * Bundle size budget check (task P6-05).
 *
 * Measures gzip sizes of the built artifacts and fails when a
 * file exceeds its recorded budget. Run after `npm run build`.
 * Budgets are set at roughly 115 percent of the 2026-12-06
 * minified baseline. Raise a budget only with a recorded reason.
 *
 * 2026-12-06 (Phase 9): agent budget raised 9216 -> 11264 because the
 * agent entry now includes the AG-UI adapter, A2UI exporter, compact
 * line compiler, grants, and proactive modules. Narrow ./a2ui and
 * ./agui entries (raw about 4 KB each) got their own budgets so hosts
 * can ship adapters without the full agent contract.
 *
 * 2026-12-16 (P9-61): CSS budget raised 11264 -> 12288 and DSH host
 * budget 43008 -> 44032 for the first-class filterBar renderer, catalog
 * entry, localized chrome and DSH plain-text filter route.
 *
 * 2026-12-16 (P9-64): i18n shared chunk budget raised 38912 -> 39936
 * and DSH client budget 92160 -> 93184 for the host art-direction
 * presets and caption tokens shared with the theme engine.
 *
 * 2026-12-17 (P9-65): the separate ./compose entry gets a 4096 gzip
 * budget for the host claim-proof-action helper, so hosts that do not
 * compose landing answers do not pay for it in the core entry.
 *
 * 2026-12-18 (P9-66): DSH client budget raised 93184 -> 94208 for the
 * labeled long-table cards, numeric column alignment, primary answer
 * action pill and heading-with-list section renderer shipped in the host.
 *
 * 2026-12-19 (P10-02): add separate budgets for the IUI-2 program kernel
 * entry and its stylesheet so legacy hosts that do not import ./program
 * pay no size cost. Measured baseline: program.js 19006 gzip and
 * program.css 2999 gzip.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";

const targets = [
  { path: "packages/core/dist-lib/index.js", budget: 33792 },
  { path: "packages/core/dist-lib/agent.js", budget: 11264 },
  { path: "packages/core/dist-lib/compose.js", budget: 4096 },
  { path: "packages/core/dist-lib/a2ui.js", budget: 4096 },
  { path: "packages/core/dist-lib/agui.js", budget: 4096 },
  { path: "packages/core/dist-lib/program.js", budget: 22528 },
  { path: "packages/core/dist-lib/program.css", budget: 4096 },
  { path: "packages/core/dist-lib/intelligent-ui.css", budget: 12288 },
  { path: "packages/adapter/dist/index.js", budget: 2048 },
  { path: "packages/react/dist/index.js", budget: 2048 },
  { path: "packages/ai-sdk/dist/index.js", budget: 2048 },
  { path: "packages/mcp-apps/dist/server.js", budget: 2048 },
  { path: "packages/mcp-apps/dist/app.html", budget: 148480 },
  { path: "packages/dsh/lib/index.js", budget: 44032 },
  { path: "packages/dsh/lib/client.js", budget: 94208 },
];

const i18nDir = "packages/core/dist-lib";
const i18nFiles = existsSync(i18nDir)
  ? readdirSync(i18nDir).filter((name) => name.startsWith("i18n-") && name.endsWith(".js"))
  : [];
for (const name of i18nFiles) {
  targets.push({ path: `${i18nDir}/${name}`, budget: 39936 });
}

let failures = 0;
for (const target of targets) {
  if (!existsSync(target.path)) {
    console.error(`MISSING ${target.path}`);
    failures += 1;
    continue;
  }
  const raw = readFileSync(target.path);
  const gz = gzipSync(raw, { level: 9 }).length;
  const ok = gz <= target.budget;
  if (!ok) failures += 1;
  console.log(
    `${ok ? "ok " : "OVER"} ${target.path} raw=${raw.length} gzip=${gz} budget=${target.budget}`,
  );
}

if (failures > 0) {
  process.stderr.write(`\ncheck-bundle-size found ${failures} problem(s).\n`);
  process.exit(1);
}
process.stdout.write("\ncheck-bundle-size passed all budgets.\n");
