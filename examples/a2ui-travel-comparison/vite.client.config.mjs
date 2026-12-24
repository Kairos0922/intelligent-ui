import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "lib",
    emptyOutDir: false,
    target: "es2022",
    lib: { entry: "src/client.tsx", formats: ["cjs"], fileName: () => "client.bundle.cjs" },
    rollupOptions: { external: ["react", "react/jsx-runtime", "react-dom", "react-dom/client"] },
  },
});
