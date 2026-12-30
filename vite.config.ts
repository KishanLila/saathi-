import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const repo = process.env.GITHUB_REPOSITORY?.split("/")[1] || "saathi-";
const pagesBase =
  process.env.GITHUB_PAGES === "true" ? `/${repo}/` : "./";

export default defineConfig({
  plugins: [react()],
  base: pagesBase,
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
  worker: {
    format: "es",
  },
});
