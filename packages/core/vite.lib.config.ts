import { defineConfig } from "vite";

/**
 * Library build for the IUI-2 surface protocol and reference runtime.
 * Emits dist-lib/index.js, dist-lib/surface.css, and declarations under
 * dist-lib/types.
 */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "dist-lib",
    emptyOutDir: true,
    target: "es2022",
    sourcemap: false,
    minify: "esbuild",
    lib: {
      entry: "src/surface/index.ts",
      formats: ["es"],
      fileName: () => "index.js",
      cssFileName: "surface",
    },
  },
});
