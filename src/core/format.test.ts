import { describe, expect, it } from "vitest";
import { formatCost, formatCzk, formatDecimal, formatKwh, formatPricePerKwh } from "./index.ts";

describe("Czech number display", () => {
  it.each([
    [4.03, "4,03 Kč/kWh"],
    [4.5, "4,50 Kč/kWh"],
    [5, "5,00 Kč/kWh"],
  ])("shows a Price per kWh of %d as %j", (price, text) => {
    expect(formatPricePerKwh(price)).toBe(text);
  });

  it("shows kWh with 2 decimals: 51,74 kWh, 18,40 kWh", () => {
    expect(formatKwh(51.74)).toBe("51,74 kWh");
    expect(formatKwh(18.4)).toBe("18,40 kWh");
  });

  it("shows a Session cost with 2 decimals, half away from zero: 208,5122 → 208,51 Kč", () => {
    expect(formatCost(208.5122)).toBe("208,51 Kč");
    expect(formatCost(15 * 4.1)).toBe("61,50 Kč");
    expect(formatCost(10.005)).toBe("10,01 Kč");
  });

  it("shows whole CZK amounts (Month total) without decimals: 209 Kč", () => {
    expect(formatCzk(209)).toBe("209 Kč");
    expect(formatCzk(0)).toBe("0 Kč");
  });

  it("shows a number with a decimal comma and fixed decimals, e.g. for prefilling a field", () => {
    expect(formatDecimal(4.03, 2)).toBe("4,03");
    expect(formatDecimal(51.744, 2)).toBe("51,74");
    expect(formatDecimal(209, 0)).toBe("209");
  });
});
