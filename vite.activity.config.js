import { defineConfig } from "vite";
export default defineConfig({
  root: "activity",
  // Activity static assets use Discord's explicit /assets proxy-path mapping.
  base: "./",
  build: {
    outDir: "../activity-dist",
    emptyOutDir: true,
    sourcemap: false,
  },
});
