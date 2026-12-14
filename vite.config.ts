import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset paths: the Capacitor WebView serves dist/ from its own origin.
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
