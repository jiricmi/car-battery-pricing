import { expect, it } from "vitest";
import { back, initialNavigation, push, selectTab } from "./navigation.ts";

it("goes back from an Operator's page to Ceníky, then to Zápis, then out of the app", () => {
  const ceniky = selectTab(initialNavigation<string>(), "ceniky");
  expect(back(push(ceniky, "operator"))).toEqual(ceniky);
  expect(back(ceniky)).toEqual({ tab: "zapis", stack: [] });
  expect(back(initialNavigation())).toBe("exit");
});
