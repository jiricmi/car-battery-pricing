import { describe, expect, it } from "vitest";
import { round2 } from "./index.ts";

describe("rounding kWh and prices to 2 decimals", () => {
  it("rounds 60 % of 77 kWh plus 12 % losses (51,744 kWh) to 51,74 kWh", () => {
    expect(round2(0.6 * 77 * 1.12)).toBe(51.74);
  });

  it("is not fooled by float error: 1,005 rounds to 1,01", () => {
    expect(round2(1.005)).toBe(1.01);
  });
});
