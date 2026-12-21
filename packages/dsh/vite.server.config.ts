import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";

const coreEntry = fileURLToPath(
  new URL("../core/src/surface/index.ts", import.meta.url),
);

/**
 * Node half: the Cordis plugin that registers `render_surface`.
 *
 * DSH supplies `@deepseek-ai/*` at runtime. Core is bundled so the package
 * installs into a clean profile without a registry copy of core.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@intelligent-ui/core": coreEntry,
    },
  },
  esbuild: {
    minifyIdentifiers: false,
    minifySyntax: true,
    minifyWhitespace: true,
  },
  build: {
    outDir: "lib",
    emptyOutDir: true,
    target: "es2022",
    minify: "esbuild",
    sourcemap: false,
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
      fileName: () => "index.js",
    },
    rollupOptions: {
      external: (id) => id.startsWith("@deepseek-ai/"),
    },
  },
});
