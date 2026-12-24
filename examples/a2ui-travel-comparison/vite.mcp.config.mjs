import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "lib/mcp",
    emptyOutDir: true,
    target: "es2022",
    lib: { entry: "src/mcp-host.ts", formats: ["es"], fileName: () => "view.js" },
  },
});
