# No network access: the APK requests no permissions

The app promises that data never leaves the phone, but the APK used to request `INTERNET` (Capacitor adds it by default), so a compromised dependency could send the data anywhere. Now Android itself enforces the promise: the APK requests no permissions at all. The manifest removes `INTERNET` explicitly (`tools:node="remove"`) instead of just leaving it out, because Capacitor and libraries merge it back in. CI builds an unsigned debug APK on every push and pull request and fails if the APK requests any permission (`scripts/check-apk-permissions.mjs`). The WebView loads the app from Capacitor's local `https://localhost` asset loader, which is not network access. Details: spec [#28](https://github.com/jiricmi/car-battery-pricing/issues/28), ticket [#31](https://github.com/jiricmi/car-battery-pricing/issues/31).

## Threat model

- **In scope:**
  - **Data**: Sessions, Payments and Cars never leave the phone, except as a file the user shares explicitly (a Backup or a Statement through the share sheet).
  - **Supply chain**: dependencies from npm, Gradle and GitHub Actions are verified and watched.
  - **Repository**: no secrets get into the repo, and nothing reaches `main` without green CI.
- **Out of scope:** encrypting data on the device; an attacker who has the unlocked phone. The data isn't sensitive, and Android's app sandbox is enough.

## Considered Options

- **Check the manifest file in the repo**: misses permissions that Capacitor, plugins and libraries merge in at build time. Rejected: the check reads what the built APK requests (`aapt2 dump permissions`).
- **Allowlist permissions a library adds**: androidx.core adds `<applicationId>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`. It's a signature permission the app declares for itself, used only by `ContextCompat.registerReceiver` with `RECEIVER_NOT_EXPORTED` below Android 13. A `dexdump` scan of all eight dex files in the debug APK (built with Capacitor 8.7.1; unminified, so it includes the bundled androidx, Kotlin, Cordova and Capacitor classes) found exactly one caller of `ContextCompat.registerReceiver` outside androidx.core itself: the Share plugin, which passes `RECEIVER_EXPORTED` (flag `2`). So the permission is removed like `INTERNET` instead of being allowlisted. The scan sees direct calls only, not calls through reflection. The check has no allowlist.
- **Rely on the Content-Security-Policy alone**: the CSP only covers the WebView, not native code. Rejected as the only layer, kept as the second one.
- **Live charger data** (considered 12/2026, for the Operator and place of a Public Session): querying open charger data from the phone, or finding the nearest charger by GPS. Rejected: no live source covers Czechia (the MPO list of charging stations is a monthly file, Open Charge Map is thin and stale, the Czech AFIR access point publishes no charging data yet), the app needs neither live prices nor occupancy since the amount comes from the receipt, and GPS would need the location permission. Any charger data the app uses is bundled at build time. Revisit when the AFIR access point publishes data and a need appears that bundled data can't meet. Details: [#71](https://github.com/jiricmi/car-battery-pricing/issues/71), research [#70](https://github.com/jiricmi/car-battery-pricing/issues/70).

## Consequences

- Second layer: the built web app carries a strict Content-Security-Policy (`default-src 'self'`, no external origins), which CI also checks (`scripts/check-csp.mjs`, ticket [#30](https://github.com/jiricmi/car-battery-pricing/issues/30)). Even inside the WebView, no script or request can reach an external origin. It's set in the production build only (`vite.config.ts`): the dev server needs inline styles.
- The CSP allows no inline script or style, and Capacitor still works: it injects its bridge with `addDocumentStartJavaScript`, or on an old WebView as an inline `<script>` right after `<head>`, before the CSP meta tag takes effect. SystemBars sets `--safe-area-inset-*` from native code through `style.setProperty`, which `style-src` doesn't block.
- The CI `android` job runs `aapt2` from the Android SDK build-tools preinstalled on the GitHub-hosted runner, which isn't pinned by checksum. Accepted: it only reads the APK we built, and pinning a whole SDK isn't worth it for one check.
- A Capacitor update or a new plugin that adds a permission fails CI. Don't "fix" it by adding `INTERNET` back. Remove the permission in `AndroidManifest.xml`, or record here why the app needs it.
- If a library ever calls `ContextCompat.registerReceiver` with `RECEIVER_NOT_EXPORTED`, it crashes below Android 13 without the removed permission. Check new plugins for this.
- No feature may need the network. Sharing and restoring a Backup go through the share sheet and the system file picker, which run in other apps.
