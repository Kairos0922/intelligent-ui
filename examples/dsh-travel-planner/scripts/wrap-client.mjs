import { readFile, writeFile, rm } from "node:fs/promises";
const bundle = await readFile("lib/client.bundle.cjs", "utf8");
await writeFile(
  "lib/client.js",
  `window.__ModuleLoader__.load({
  id: "@intelligent-ui/dsh-travel-planner",
  factory: (require) => {
    var module = { exports: {} }; var exports = module.exports;
${bundle}
    return module.exports;
  }
});
`,
);
await rm("lib/client.bundle.cjs");
