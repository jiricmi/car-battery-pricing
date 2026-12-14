import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "io.github.jiricmi.carbatterypricing",
  appName: "Nabíjení",
  webDir: "dist",
  plugins: {
    SystemBars: {
      // Edge-to-edge: injects --safe-area-inset-* CSS variables (see src/style.css).
      insetsHandling: "css",
      initialViewportFitValueHint: "cover",
    },
  },
};

export default config;
