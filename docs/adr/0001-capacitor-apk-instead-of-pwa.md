# Capacitor APK installed via ADB instead of a PWA

> Partly superseded by [ADR 0005](0005-apk-on-github-releases.md): the APK is also published on GitHub Releases, so ADB is no longer the only way to install it. Still no web hosting.

The brief asks for a PWA. But the user doesn't want the app hosted anywhere, not even as a static site (e.g. Pages), and a PWA can't be installed or updated without hosting. The source code is public on GitHub; that doesn't count as hosting. So we wrap the app in an APK with Capacitor and install and update it via ADB (`adb install -r`, over USB or Wi-Fi) from a laptop. Details: research on [#2](https://github.com/jiricmi/car-battery-pricing/issues/2).

## Considered Options

- **PWA on Codeberg/GitHub Pages**: simplest setup, but the app would be hosted on the web. Rejected.
- **`file://`**: no service worker, no install. Rejected.
- **TWA/Bubblewrap**: needs both hosting and an APK toolchain. Rejected.
- **PWA served from the laptop via `adb reverse` to localhost**: unverified (install from localhost), data tied to the port. Rejected.

## Consequences

- The laptop needs an Android toolchain (JDK 21 for Capacitor 8, Android SDK, Gradle, Node), on the order of GBs.
- The APK is signed with our own release keystore, kept outside the repo and backed up. Without it no update can be shipped; uninstalling is then required, which wipes the data.
- Uninstalling the app wipes the data; the only safeguard is a manual JSON export.
- Install only via ADB, because ADB is exempt from Android developer verification (global from 2027). Installing an APK as a file is subject to verification from 2027.
