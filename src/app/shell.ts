import "./tab-bar.css";
import { setActionColour } from "./action-colour.ts";
import { bottomBar } from "./bottom-bar.ts";
import type { AppController } from "./controller.ts";
import { h } from "./dom.ts";
import { icon } from "./icon.ts";
import { releaseAbandonedPick } from "./pick-backup-folder.ts";
import {
  back,
  currentRoute,
  initialNavigation,
  isTabBarVisible,
  push,
  selectTab,
  type Navigation,
  type Tab,
} from "./navigation.ts";
import type { Navigator, Page, ScreenContext, TabScreen } from "./screen.ts";
import { storageBanner } from "./storage-banner.ts";

export type ShellOptions = {
  root: HTMLElement;
  /** Tab roots in tab-bar order. */
  tabs: readonly TabScreen[];
  /** Called when back is pressed on Zápis. */
  onExit(): void;
  /** Screens read the document from it; every change re-renders. */
  app: AppController;
};

/**
 * Mounts the app shell: the current screen plus the bottom tab bar, which
 * hides while a full-screen page is pushed. Returns the navigator so the
 * Android back button can be wired to `nav.back()`.
 */
export function startShell({ root, tabs, onExit, app }: ShellOptions): Navigator {
  let state: Navigation<Page> = initialNavigation();

  const banner = h("div", { class: "banner-slot" });
  const content = h("main", { class: "content" });
  const tabBar = bottomBar(h("nav", { class: "tab-bar", "aria-label": "Hlavní navigace" }));
  root.replaceChildren(banner, content, tabBar);

  const tabButtons = new Map<Tab, HTMLButtonElement>();
  for (const screen of tabs) {
    const button = h("button", { class: "tab-bar__tab", type: "button" }, icon(screen.icon), screen.label);
    button.addEventListener("click", () => nav.selectTab(screen.tab));
    tabButtons.set(screen.tab, button);
    tabBar.append(button);
  }

  const nav: Navigator = {
    push(page) {
      go(push(state, page));
    },
    back() {
      const next = back(state);
      if (next === "exit") onExit();
      else go(next);
    },
    selectTab(tab) {
      go(selectTab(state, tab));
    },
    refresh: render,
  };
  const ctx: ScreenContext = { nav, app };
  app.subscribe(render);

  function go(next: Navigation<Page>): void {
    state = next;
    render();
    window.scrollTo(0, 0);
  }

  function render(): void {
    const page = currentRoute(state);
    const screen = page ?? tabs.find((candidate) => candidate.tab === state.tab);
    banner.replaceChildren(storageBanner(app) ?? "");
    // The screen may switch it to Public.
    setActionColour("home");
    content.replaceChildren(screen ? screen.render(ctx) : "");
    // A pick flow's choice panel dropped by this render gives up its grant.
    void releaseAbandonedPick();

    tabBar.hidden = !isTabBarVisible(state);
    root.classList.toggle("has-tab-bar", isTabBarVisible(state));
    for (const [tab, button] of tabButtons) {
      if (tab === state.tab) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
  }

  render();
  return nav;
}
