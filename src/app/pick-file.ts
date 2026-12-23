import { h } from "./dom.ts";

/**
 * Opens the system file picker, filtered by `accept` when given (MIME
 * types). Resolves `null` when the picker is closed without a file (where
 * the WebView reports it). Each call has its own input, so picking the same
 * file again works.
 */
export function pickFile(accept?: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = h("input", { type: "file", accept, hidden: true });
    const done = (file: File | null): void => {
      input.remove();
      resolve(file);
    };
    input.addEventListener("change", () => done(input.files?.[0] ?? null), { once: true });
    input.addEventListener("cancel", () => done(null), { once: true });
    document.body.append(input);
    input.click();
  });
}
