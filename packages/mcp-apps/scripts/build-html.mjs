import { readFile, writeFile } from "node:fs/promises";

const script = (await readFile("dist/view.js", "utf8")).replaceAll("</script", "<\\/script");
const css = await readFile("dist/surface.css", "utf8");
await writeFile(
  "dist/view.html",
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Intelligent UI</title><style>${css}</style></head>
<body><main id="surface"></main><p id="status" role="status">Waiting for the surface…</p>
<script type="module">${script}</script></body></html>`,
);
