// Fails if the domain core imports anything outside src/core (Capacitor,
// adapters, screens, npm packages). Tests may import "vitest".
// The DOM is kept out separately by tsconfig.core.json (no "DOM" lib).
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const CORE = resolve("src/core");
const importPattern = /\bfrom\s*["']([^"']+)["']|\bimport\s*\(?\s*["']([^"']+)["']/g;

const problems = [];
for (const entry of readdirSync(CORE, { recursive: true })) {
  const file = join(CORE, String(entry));
  if (!file.endsWith(".ts")) continue;
  for (const match of readFileSync(file, "utf8").matchAll(importPattern)) {
    const spec = match[1] ?? match[2];
    if (spec === "vitest") continue;
    const insideCore =
      spec.startsWith(".") && !relative(CORE, resolve(dirname(file), spec)).startsWith("..");
    if (!insideCore) problems.push(`${relative(".", file)}: imports "${spec}"`);
  }
}

if (problems.length > 0) {
  console.error("The domain core must only import from src/core:\n" + problems.join("\n"));
  process.exit(1);
}
