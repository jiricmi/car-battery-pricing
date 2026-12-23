// Finds tools in the Android SDK build-tools (aapt2, apksigner).
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** Path to `name` in the newest build-tools in $ANDROID_HOME that has it. Throws if there is none. */
export function findBuildTool(name) {
  const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  if (!sdk) throw new Error(`Cannot find ${name}: set ANDROID_HOME.`);
  const buildTools = join(sdk, "build-tools");
  const versions = existsSync(buildTools)
    ? readdirSync(buildTools)
        .filter((version) => existsSync(join(buildTools, version, name)))
        .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
    : [];
  if (versions.length === 0) throw new Error(`Cannot find ${name} under ${buildTools}.`);
  return join(buildTools, versions[0], name);
}
