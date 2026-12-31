import { defineConfig, type Plugin } from "vite";

// Nothing in the WebView may load from or talk to an external origin
// (spec #28). Checked on the build by scripts/check-csp.mjs.
// base-uri and form-action don't fall back to default-src.
// Capacitor's SystemBars sets --safe-area-inset-* through native
// evaluateJavascript and style.setProperty, which CSP doesn't block.
const CONTENT_SECURITY_POLICY = "default-src 'self'; base-uri 'self'; form-action 'self'";

// Build only: the dev server injects <style> elements and an HMR client.
function contentSecurityPolicy(): Plugin {
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY },
        injectTo: "head-prepend",
      },
    ],
  };
}

export default defineConfig({
  // Relative asset paths: the Capacitor WebView serves dist/ from its own origin.
  base: "./",
  plugins: [contentSecurityPolicy()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // Vite would turn small assets into data: URLs, which the CSP blocks.
    assetsInlineLimit: 0,
  },
});
