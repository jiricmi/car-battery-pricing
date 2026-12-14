import { describe, expect, it } from "vitest";
import { back, initialNavigation, isTabBarVisible, push, selectTab } from "./navigation.ts";

describe("navigation", () => {
  it("opens on Zápis with the tab bar shown", () => {
    const nav = initialNavigation();
    expect(nav.tab).toBe("zapis");
    expect(nav.stack).toEqual([]);
  });

  it("exits the app on back from Zápis", () => {
    expect(back(initialNavigation())).toBe("exit");
  });

  it("goes to Zápis on back from another tab", () => {
    const onAuta = selectTab(initialNavigation(), "auta");
    expect(back(onAuta)).toEqual({ tab: "zapis", stack: [] });
  });

  it("goes one level up from pushed screens, then to Zápis, then exits", () => {
    let nav = selectTab(initialNavigation(), "mesice");
    nav = push(nav, "month-detail");
    nav = push(nav, "session-editor");

    const steps: unknown[] = [];
    let next = back(nav);
    while (next !== "exit") {
      steps.push(next);
      next = back(next);
    }

    expect(steps).toEqual([
      { tab: "mesice", stack: ["month-detail"] },
      { tab: "mesice", stack: [] },
      { tab: "zapis", stack: [] },
    ]);
  });

  it("hides the tab bar while a screen is pushed", () => {
    const onAuta = selectTab(initialNavigation(), "auta");
    expect(isTabBarVisible(onAuta)).toBe(true);
    expect(isTabBarVisible(push(onAuta, "car-editor"))).toBe(false);
  });
});
