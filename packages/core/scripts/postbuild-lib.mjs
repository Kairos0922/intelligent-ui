import { readFile, writeFile } from "node:fs/promises";

// Vite extracts the stylesheet. Consumers load the exported CSS explicitly.
const entry = "dist-lib/types/index.d.ts";
const declarations = await readFile(entry, "utf8");
const cssImport = 'import "./theme.css";\n';
if (!declarations.startsWith(cssImport))
  throw new Error("Missing stylesheet import in declarations");
await writeFile(entry, declarations.slice(cssImport.length));
await writeFile("dist-lib/surface.css.d.ts", "export {};\n");
