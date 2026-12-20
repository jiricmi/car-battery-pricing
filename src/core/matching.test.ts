import { describe, expect, it } from "vitest";
import { matchingKey, sameByMatching } from "./index.ts";

describe("Matching", () => {
  it("treats values equal ignoring case, diacritics and extra whitespace as the same", () => {
    expect(sameByMatching("Humpolec, Shell u D1", "humpolec, shell u d1")).toBe(true);
    expect(sameByMatching("Humpolec, Shell u D1", " Humpolec,  Shell u D1 ")).toBe(true);
    expect(sameByMatching("Hotel U Lípy", "HOTEL U LIPY")).toBe(true);
  });

  it("doesn't match similar values (no fuzzy matching)", () => {
    expect(sameByMatching("Humpolec", "Humpolce")).toBe(false);
    expect(sameByMatching("E.ON", "EON")).toBe(false);
  });

  it("gives the key a search can look for", () => {
    expect(matchingKey(" Žďár nad Sázavou,  ČEZ ")).toBe("zdar nad sazavou, cez");
  });
});
