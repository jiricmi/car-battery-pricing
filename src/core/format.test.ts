import { describe, expect, it } from "vitest";
import { formatDecimal, formatPricePerKwh } from "./index.ts";

describe("Czech number display", () => {
  it.each([
    [4.03, "4,03 Kč/kWh"],
    [4.5, "4,50 Kč/kWh"],
    [5, "5,00 Kč/kWh"],
  ])("shows a Price per kWh of %d as %j", (price, text) => {
    expect(formatPricePerKwh(price)).toBe(text);
  });

  it("shows a number with a decimal comma and fixed decimals, e.g. for prefilling a field", () => {
    expect(formatDecimal(4.03, 2)).toBe("4,03");
    expect(formatDecimal(51.744, 2)).toBe("51,74");
    expect(formatDecimal(209, 0)).toBe("209");
  });
});
