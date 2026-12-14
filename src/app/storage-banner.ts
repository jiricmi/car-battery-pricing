import type { StorageStatus } from "./controller.ts";
import { h } from "./dom.ts";

/**
 * Error banner shown on every screen while the stored data can't be read.
 * Recovery (restore from a Backup or start empty) is added by the restore
 * ticket; until then nothing is written to storage.
 */
export function storageBanner(status: StorageStatus): HTMLElement | null {
  if (status.kind === "ok") return null;
  return h(
    "div",
    { class: "banner banner--error", role: "alert" },
    h("strong", {}, status.message),
    " Data v telefonu zůstávají beze změny a nic se neukládá.",
  );
}
