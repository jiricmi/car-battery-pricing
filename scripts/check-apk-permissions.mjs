// Fails if the built APK requests any Android permission (ADR 0003, ticket #31).
// Reads what the APK actually requests after manifest merging, so it also
// catches permissions added by Capacitor, plugins or libraries.
// Usage: node scripts/check-apk-permissions.mjs [path/to/app.apk]
// aapt2 comes from $AAPT2, or the newest Android SDK build-tools in $ANDROID_HOME.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const apk = process.argv[2] ?? "android/app/build/outputs/apk/debug/app-debug.apk";

function fail(message) {
  console.error(message);
  process.exit(1);
}

function findAapt2() {
  if (process.env.AAPT2) return process.env.AAPT2;
  const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  if (!sdk) fail("Cannot find aapt2: set ANDROID_HOME (or AAPT2 to the aapt2 binary).");
  const buildTools = join(sdk, "build-tools");
  const versions = existsSync(buildTools)
    ? readdirSync(buildTools)
        .filter((version) => existsSync(join(buildTools, version, "aapt2")))
        .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
    : [];
  if (versions.length === 0) fail(`Cannot find aapt2 under ${buildTools}.`);
  return join(buildTools, versions[0], "aapt2");
}

if (!existsSync(apk)) fail(`${apk} not found. Build it first (see README).`);

const aapt2 = findAapt2();
let dump;
try {
  dump = execFileSync(aapt2, ["dump", "permissions", apk], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
} catch (error) {
  fail(`Running ${aapt2} on ${apk} failed: ${error.stderr?.trim() || error.message}`);
}
const requested = [...dump.matchAll(/^uses-permission(?:-sdk-23)?: name='([^']+)'/gm)].map(
  (match) => match[1],
);

if (requested.length > 0) {
  fail(
    `${apk} requests Android permissions, but the app must request none (ADR 0003):\n` +
      requested.map((name) => `  ${name}`).join("\n") +
      '\nRemove each in android/app/src/main/AndroidManifest.xml with tools:node="remove".',
  );
}
