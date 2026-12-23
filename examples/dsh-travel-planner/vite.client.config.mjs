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
    emptyOutDir: false,
    target: "es2022",
    lib: { entry: "src/client.tsx", formats: ["cjs"], fileName: () => "client.bundle.cjs" },
    rollupOptions: { external: ["react", "react/jsx-runtime"] },
  },
});
