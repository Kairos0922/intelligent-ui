import { readFile, rm, writeFile } from "node:fs/promises";

const script = (await readFile("lib/mcp/view.js", "utf8")).replaceAll("</script", "<\\/script");
await writeFile(
  "lib/mcp/view.html",
  `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>杭州旅行规划</title><style>
body { margin: 0; font: 16px/1.5 system-ui, sans-serif; }
main { padding: 12px; }
</style></head><body>
<main class="a2ui-surface" data-a2ui-trip><a2ui-surface></a2ui-surface></main>
<p id="status" role="status">正在连接旅行界面…</p>
<script type="module">${script}</script>
</body></html>`,
);
await rm("lib/mcp/view.js");
