import { defineConfig } from "vite";

/**
 * Standalone build for the IUI-2 program kernel.
 *
 * Emits dist-lib/program.js and dist-lib/program.css. `emptyOutDir` stays
 * false so the main library and compose builds keep their outputs.
 */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "dist-lib",
    emptyOutDir: false,
    target: "es2022",
    sourcemap: false,
    minify: "esbuild",
    lib: {
      entry: "src/program/index.ts",
      formats: ["es"],
      fileName: () => "program.js",
      cssFileName: "program",
    },
  },
});
