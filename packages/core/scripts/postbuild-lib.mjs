import { mkdir, writeFile } from "node:fs/promises";

/* The runtime import of theme.css tells Vite to emit surface.css. Consumers
   load `@intelligent-ui/core/styles.css` explicitly. This declaration stub
   keeps the emitted index.d.ts free of an unresolved CSS import. */
await mkdir("dist-lib/types", { recursive: true });
await writeFile(
  "dist-lib/types/theme.css.d.ts",
  "/* declaration stub for the stylesheet side-effect import */\nexport {};\n",
);
