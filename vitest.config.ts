import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Tests cover pure modules and scripts only (no DOM, no Capacitor), so plain Node is enough.
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.mjs"],
  },
});
