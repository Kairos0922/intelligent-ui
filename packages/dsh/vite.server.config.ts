import { defineConfig } from "vite";

/**
 * Node half: the cordis plugin that registers `render_iui`.
 *
 * DSH supplies the host packages; keep `@deepseek-ai/*` external. Bundle the
 * IUI packages so one tarball installs into a clean profile without a registry
 * copy of core or adapter.
 *
 * Identifier minification stays off (P9-34): the Typert gateway derives
 * wire parameter names from the bundled method signature, so renamed
 * parameters would be rejected as arguments-invalid at call time.
 */
export default defineConfig({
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
