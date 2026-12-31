// Pure navigation state: the selected tab plus a stack of full-screen
// screens (month detail, editors) pushed on top of it. No DOM here: the
// shell renders it and is verified by hand (docs/spec.md §10).

export type Tab = "zapis" | "ceniky" | "mesice" | "nastaveni";

export const HOME_TAB: Tab = "zapis";

/** `R` describes a pushed screen; later tickets define their own routes. */
export type Navigation<R = unknown> = {
  readonly tab: Tab;
  readonly stack: readonly R[];
};

export function initialNavigation<R = unknown>(): Navigation<R> {
  return { tab: HOME_TAB, stack: [] };
}

/** Switching tabs always lands on the tab's root screen. */
export function selectTab<R>(_nav: Navigation<R>, tab: Tab): Navigation<R> {
  return { tab, stack: [] };
}

export function push<R>(nav: Navigation<R>, route: R): Navigation<R> {
  return { tab: nav.tab, stack: [...nav.stack, route] };
}

/**
 * Android back: a pushed screen → one level up (its unsaved changes are
 * discarded by the caller simply not saving them); another tab → Zápis;
 * Zápis → exit the app.
 */
export function back<R>(nav: Navigation<R>): Navigation<R> | "exit" {
  if (nav.stack.length > 0) return { tab: nav.tab, stack: nav.stack.slice(0, -1) };
  if (nav.tab !== HOME_TAB) return { tab: HOME_TAB, stack: [] };
  return "exit";
}

export function isTabBarVisible(nav: Navigation<unknown>): boolean {
  return nav.stack.length === 0;
}

/** The screen currently shown on top, or `undefined` for the tab's root. */
export function currentRoute<R>(nav: Navigation<R>): R | undefined {
  return nav.stack[nav.stack.length - 1];
}
