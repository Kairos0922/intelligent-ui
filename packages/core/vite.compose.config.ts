import { defineConfig } from "vite";

/**
 * Standalone build for the host composition entry.
 *
 * The entry stays out of the runtime and agent builds so hosts that do not
 * compose landing answers do not pay for it. `emptyOutDir` stays false so the
 * main library build keeps its outputs.
 */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "dist-lib",
    emptyOutDir: false,
    external: ["qrcode-generator"],
    target: "es2022",
    sourcemap: false,
    minify: "esbuild",
    lib: {
      entry: "src/sdk/compose.ts",
      formats: ["es"],
      fileName: () => "compose.js",
    },
  },
});
