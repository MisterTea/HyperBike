import { defineConfig } from "vite";

export default defineConfig({
  base: "/",
  build: {
    outDir: "dist",
    assetsDir: "app",
    target: "es2022",
    minify: "esbuild",
  },
});
