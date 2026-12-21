import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";

const coreEntry = fileURLToPath(
  new URL("../core/src/surface/index.ts", import.meta.url),
);

/**
 * Browser half: the DSH client module.
 *
 * The bundle is CommonJS with React external, then wrapped in the
 * `window.__ModuleLoader__.load({ id, factory })` envelope by postbuild.
 * Core and the host binding are bundled so the package is self-contained.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@intelligent-ui/core": coreEntry,
    },
  },
  build: {
    outDir: "lib",
    emptyOutDir: false,
    target: "es2022",
    minify: "esbuild",
    sourcemap: false,
    lib: {
      entry: "src/client.tsx",
      formats: ["cjs"],
      fileName: () => "client.bundle.cjs",
    },
    rollupOptions: {
      external: ["react", "react/jsx-runtime"],
    },
  },
});
