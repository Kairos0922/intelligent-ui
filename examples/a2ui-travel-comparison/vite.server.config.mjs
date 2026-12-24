import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "lib",
    emptyOutDir: true,
    target: "es2022",
    lib: { entry: { index: "src/index.ts", wire: "src/wire.ts" }, formats: ["es"] },
    rollupOptions: { external: (id) => id.startsWith("@deepseek-ai/") },
  },
});
