import { describe, expect, it } from "vitest";
import { round2, roundToCzk } from "./index.ts";

describe("Month total rounding to whole CZK", () => {
  it("rounds a single Session cost of 208,5122 Kč to 209 Kč", () => {
    expect(roundToCzk(208.5122)).toBe(209);
  });

  it("rounds a half away from zero, also for negative amounts", () => {
    expect(roundToCzk(12.5)).toBe(13);
    expect(roundToCzk(-12.5)).toBe(-13);
  });

  it("is not fooled by float error: 15 kWh × 4,10 Kč = 61,50 Kč rounds to 62 Kč", () => {
    expect(roundToCzk(15 * 4.1)).toBe(62);
  });

  it("rounds a difference of −0,40 Kč to plain 0, never −0", () => {
    expect(roundToCzk(-0.4)).toBe(0);
  });
});

describe("rounding kWh and prices to 2 decimals", () => {
  it("rounds 60 % of 77 kWh plus 12 % losses (51,744 kWh) to 51,74 kWh", () => {
    expect(round2(0.6 * 77 * 1.12)).toBe(51.74);
  });

  it("is not fooled by float error: 1,005 rounds to 1,01", () => {
    expect(round2(1.005)).toBe(1.01);
  });
});
