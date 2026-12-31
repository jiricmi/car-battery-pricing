import type { AppController } from "./controller.ts";
import type { IconName } from "./icon.ts";
import type { Tab } from "./navigation.ts";

/** What every screen gets to move around the app. */
export type Navigator = {
  /** Opens a full-screen page (detail, editor) on top; the tab bar hides. */
  push(page: Page): void;
  /** One level up, same as the Android back button. */
  back(): void;
  selectTab(tab: Tab): void;
  /** Re-renders the current screen, e.g. after the app state changed. */
  refresh(): void;
};

export type ScreenContext = {
  nav: Navigator;
  /** The document and the one way to change it (`app.apply(command, input)`). */
  app: AppController;
};

/** The root screen of a tab, shown with the tab bar. */
export type TabScreen = {
  tab: Tab;
  /** Label in the tab bar (Czech). */
  label: string;
  icon: IconName;
  render(ctx: ScreenContext): HTMLElement;
};

/**
 * A full-screen page pushed onto the navigation stack (month detail,
 * Session editor). Shown without the tab bar; it renders its
 * own header with a back arrow, see `pageHeader`.
 */
export type Page = {
  render(ctx: ScreenContext): HTMLElement;
};
