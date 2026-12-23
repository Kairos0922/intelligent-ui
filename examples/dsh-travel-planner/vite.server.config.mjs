import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    alias: {
      "@intelligent-ui/core": fileURLToPath(
        new URL("../../packages/core/src/surface/index.ts", import.meta.url),
      ),
    },
  },
  build: {
    outDir: "lib",
    emptyOutDir: true,
    target: "es2022",
    lib: {
      entry: { index: "src/index.ts", planner: "src/planner.ts", surface: "src/surface.ts" },
      formats: ["es"],
    },
    rollupOptions: { external: (id) => id.startsWith("@deepseek-ai/") },
  },
});
