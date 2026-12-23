// Builds the signed APK from main and uploads it as a DRAFT GitHub Release.
// Runs only on the laptop: the release keystore never goes to CI (ADR 0005).
// Usage: npm run release -- path/to/notes.md
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findBuildTool } from "./android-sdk.mjs";

const REPO = "jiricmi/car-battery-pricing";
const CI_JOBS = ["web", "android"];
const BUILD_GRADLE = "android/app/build.gradle";
const APK = "android/app/build/outputs/apk/release/app-release.apk";
// SHA-256 of our release certificate (public, also in the README). An APK
// signed with any other key couldn't be installed over the existing app.
const CERTIFICATE_SHA256 = "40c2af2f55e5c47be6e8b5d63c85e487db5fa0bce9dfe3ec6d6b3b55d97625e0";

function fail(message) {
  console.error(`\nRelease stopped: ${message}`);
  process.exit(1);
}

/** Runs a command and returns its output. */
function read(command, ...args) {
  return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
}

/** Runs a command, showing its output. */
function run(command, ...args) {
  console.log(`\n> ${[command, ...args].join(" ")}`);
  execFileSync(command, args, { stdio: "inherit" });
}

function parseVersion(gradle) {
  const code = gradle.match(/^\s*versionCode\s+(\d+)\s*$/m)?.[1];
  const name = gradle.match(/^\s*versionName\s+"([^"]+)"\s*$/m)?.[1];
  if (!code || !name) fail(`cannot read versionCode and versionName from ${BUILD_GRADLE}.`);
  return { code: Number(code), name };
}

function checkCleanTree() {
  // .claude/ is local agent state, not a build input.
  const changes = read("git", "status", "--porcelain", "--", ".", ":!.claude");
  if (changes) fail(`the working tree is not clean:\n${changes}`);
}

const notesFile = process.argv[2];
if (!notesFile) fail("no release notes. Usage: npm run release -- path/to/notes.md");
if (!existsSync(notesFile)) fail(`${notesFile} not found.`);
const notes = readFileSync(notesFile, "utf8").trim();
if (!notes) fail(`${notesFile} is empty.`);
const apksigner = findBuildTool("apksigner");
const aapt2 = findBuildTool("aapt2");

// 1. What is being released: a clean main that is on GitHub and passed CI.
if (read("git", "branch", "--show-current") !== "main") fail("not on main.");
checkCleanTree();
run("git", "fetch", "--tags", "origin", "main");
const commit = read("git", "rev-parse", "HEAD");
if (commit !== read("git", "rev-parse", "origin/main")) fail("main differs from origin/main.");

const { check_runs: checks } = JSON.parse(
  read("gh", "api", `repos/${REPO}/commits/${commit}/check-runs?per_page=100`),
);
for (const job of CI_JOBS) {
  const runs = checks.filter(({ name }) => name === job);
  if (runs.length === 0 || runs.some(({ conclusion }) => conclusion !== "success")) {
    fail(`CI job "${job}" has not passed for ${commit}.`);
  }
}

// 2. The version: unused, and newer than everything released.
const version = parseVersion(readFileSync(BUILD_GRADLE, "utf8"));
const tag = `v${version.name}`;
const releases = JSON.parse(
  read("gh", "release", "list", "--repo", REPO, "--limit", "1000", "--json", "tagName,isDraft"),
);
const existing = releases.find(({ tagName }) => tagName === tag);
if (existing?.isDraft) fail(`a draft for ${tag} already exists. Delete it on GitHub first.`);
const tags = read("git", "tag", "--list", "v*").split("\n").filter(Boolean);
if (existing || tags.includes(tag)) fail(`${tag} is already released. Raise the version in ${BUILD_GRADLE}.`);
for (const released of tags) {
  const { code } = parseVersion(read("git", "show", `${released}:${BUILD_GRADLE}`));
  if (version.code <= code) fail(`versionCode ${version.code} is not higher than ${code} in ${released}.`);
}

// 3. Build and check.
run("npm", "ci");
run("npm", "test");
run("npm", "run", "android:release");
run("npm", "run", "check:csp");
run("npm", "run", "check:apk-permissions", "--", APK);
run("npm", "run", "notices", "--", "--check");

const certificates = [
  ...read(apksigner, "verify", "--print-certs", APK).matchAll(/certificate SHA-256 digest: ([0-9a-f]{64})/g),
].map((match) => match[1]);
if (certificates.length === 0 || certificates.some((digest) => digest !== CERTIFICATE_SHA256)) {
  fail(`${APK} is not signed with the release certificate (found: ${certificates.join(", ") || "none"}).`);
}
const badging = read(aapt2, "dump", "badging", APK);
if (!badging.includes(`versionCode='${version.code}' versionName='${version.name}'`)) {
  fail(`${APK} is not version ${version.name} (${version.code}).`);
}
if (read("git", "rev-parse", "HEAD") !== commit) fail("HEAD changed during the build.");
checkCleanTree();

// 4. Upload as a draft. GitHub creates the tag when the draft is published.
const dir = mkdtempSync(join(tmpdir(), "nabito-release-"));
const apkName = `nabito-${version.name}.apk`;
const apk = join(dir, apkName);
copyFileSync(APK, apk);
const sha256 = createHash("sha256").update(readFileSync(apk)).digest("hex");
const body = join(dir, "notes.md");
writeFileSync(body, `${notes}\n\nSHA-256 of \`${apkName}\`: \`${sha256}\`\n`);
run(
  "gh", "release", "create", tag, apk, "THIRD_PARTY_NOTICES.txt",
  "--repo", REPO, "--draft", "--target", commit,
  "--title", `Nabito ${version.name}`, "--notes-file", body,
);

console.log(`
Draft ${tag} is ready. Before publishing it on GitHub, try this APK on the phone:
  adb install -r ${APK}`);
