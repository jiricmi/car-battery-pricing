import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, test } from "vitest";

const SCRIPT = join(import.meta.dirname, "check-csp.mjs");
const INDEX = `<!doctype html><html><head>
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; base-uri 'self'; form-action 'self'">
<script type="module" src="./assets/index.js"></script>
<link rel="stylesheet" href="./assets/index.css">
</head><body></body></html>`;

const builds = [];
afterEach(() => {
  for (const dir of builds.splice(0)) rmSync(dir, { recursive: true });
});

/** Runs the check on a build with the given files besides a valid index.html. */
function check(files) {
  const dir = mkdtempSync(join(tmpdir(), "check-csp-"));
  builds.push(dir);
  for (const [name, content] of Object.entries({ "index.html": INDEX, ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  const { status, stderr } = spawnSync(process.execPath, [SCRIPT, join(dir, "index.html")], { encoding: "utf8" });
  return { status, stderr };
}

test("a build whose assets are separate files passes", () => {
  const result = check({
    "assets/index.css": "@font-face{font-family:B;src:url(./b.woff2)format(\"woff2\")}",
    // An object key, a division and a scheme test aren't data: URLs.
    "assets/index.js": 'const a={data:e/n,x:1};f({data:"image/png,x"});u.startsWith("data:");',
  });
  expect(result).toEqual({ status: 0, stderr: "" });
});

test.each([
  ["a font in CSS", "assets/index.css", "@font-face{src:url(data:font/woff2;base64,d09GMg==)format(\"woff2\")}"],
  ["a quoted SVG in CSS", "assets/index.css", ".a{mask:url(\"data:image/svg+xml,%3csvg/%3e\")}"],
  ["an image in JS", "assets/index.js", "const a=`data:image/png;base64,iVBORw0KGgo=`;"],
  ["an asset in a nested chunk", "assets/lazy/page.js", "const a='data:image/svg+xml,%3csvg/%3e';"],
])("a build with a data: URL fails: %s", (_name, file, content) => {
  const { status, stderr } = check({ [file]: content });
  expect(status).toBe(1);
  expect(stderr).toContain(file);
  expect(stderr).toContain("data:");
});
