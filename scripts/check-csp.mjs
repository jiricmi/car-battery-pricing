// Fails if the built web app (dist/index.html, or the file given as the first
// argument) lacks a strict Content-Security-Policy: the meta tag must come
// before any script or stylesheet, set `default-src 'self'`, and allow no
// source beyond 'self', 'none', data: and blob: (so no external origin).
// Run after `npm run build`. See ticket #30.
import { existsSync, readFileSync } from "node:fs";

const FILE = process.argv[2] ?? "dist/index.html";
const ALLOWED_SOURCES = new Set(["'self'", "'none'", "data:", "blob:"]);

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!existsSync(FILE)) fail(`${FILE} not found. Run \`npm run build\` first.`);

const html = readFileSync(FILE, "utf8");
const metaPattern = /<meta\b[^>]*http-equiv\s*=\s*["']Content-Security-Policy["'][^>]*>/gi;
const metas = [...html.matchAll(metaPattern)];

const problems = [];
if (metas.length === 0) {
  problems.push("no <meta http-equiv=\"Content-Security-Policy\"> tag");
} else if (metas.length > 1) {
  problems.push(`${metas.length} CSP meta tags; expected exactly one`);
} else {
  const [meta] = metas;
  const content = /\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i.exec(meta[0]);
  const policy = decodeEntities(content ? (content[1] ?? content[2]) : "");
  const directives = new Map(
    policy
      .split(";")
      .map((part) => part.trim().split(/\s+/).filter(Boolean))
      .filter((tokens) => tokens.length > 0)
      .map(([name, ...sources]) => [name.toLowerCase(), sources]),
  );

  const defaultSrc = directives.get("default-src");
  if (defaultSrc?.join(" ") !== "'self'") {
    problems.push(`default-src must be exactly 'self', found ${defaultSrc ? `"${defaultSrc.join(" ")}"` : "none"}`);
  }
  for (const [name, sources] of directives) {
    for (const source of sources) {
      if (!ALLOWED_SOURCES.has(source.toLowerCase())) {
        problems.push(`${name} allows "${source}" (only ${[...ALLOWED_SOURCES].join(", ")} are allowed)`);
      }
    }
  }

  const firstResource = html.search(/<script\b|<link\b[^>]*rel\s*=\s*["']?(stylesheet|modulepreload)/i);
  if (firstResource !== -1 && firstResource < meta.index) {
    problems.push("the CSP meta tag must come before the first script or stylesheet");
  }
}

// The browser decodes character references in attribute values (&#39; is ').
function decodeEntities(text) {
  const named = { amp: "&", apos: "'", quot: '"', lt: "<", gt: ">" };
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (entity, ref) => {
    if (ref[0] !== "#") return named[ref.toLowerCase()] ?? entity;
    return String.fromCodePoint(ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : Number(ref.slice(1)));
  });
}

if (problems.length > 0) {
  fail(`${FILE} has no strict Content-Security-Policy:\n` + problems.join("\n"));
}
