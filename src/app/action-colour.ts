import type { SessionKind } from "../core/index.ts";

/**
 * The colour of actions, the active tab included: green, or blue while a
 * screen works with a Public Session. The shell puts it back to green
 * before every render, so a screen only calls this with its kind.
 */
export function setActionColour(kind: SessionKind): void {
  document.documentElement.dataset.action = kind;
}
