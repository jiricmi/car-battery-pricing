import { describe, expect, it } from "vitest";
import { parseDecimal } from "./index.ts";

describe("parsing numbers typed into form fields", () => {
  it.each([
    ["4,03", 4.03],
    ["4.03", 4.03],
    [" 4,03 ", 4.03],
    ["77", 77],
    ["0", 0],
    ["1250,5", 1250.5],
    ["-3,5", -3.5],
  ])("reads %j as %d (decimal comma or dot)", (raw, value) => {
    expect(parseDecimal(raw)).toBe(value);
  });

  it.each(["", "   ", "abc", "4,0,3", "4.03 Kč", "1e3", ",", "4,03,"])("rejects %j as invalid", (raw) => {
    expect(parseDecimal(raw)).toBeNull();
  });
});
