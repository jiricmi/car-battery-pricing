import { describe, expect, it } from "vitest";
import { aboutLine } from "./index.ts";

describe("Nastavení footer", () => {
  it("shows the app name, versionName and versionCode", () => {
    expect(aboutLine({ name: "1.1", build: "2" })).toBe("Nabito · verze 1.1 (2)");
  });

  it("says it's a development build when there is no APK", () => {
    expect(aboutLine(null)).toBe("Nabito · vývojová verze");
  });
});
