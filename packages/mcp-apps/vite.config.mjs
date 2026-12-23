import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    lib: {
      entry: "src/view.ts",
      formats: ["es"],
      fileName: () => "view.js",
      cssFileName: "surface",
    },
  },
});
