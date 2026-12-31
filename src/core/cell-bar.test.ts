import { describe, expect, it } from "vitest";
import { barCells, type BarSegment } from "./index.ts";

/** One character per cell: "D" dimmed, "L" lit, "O" over, "." unlit. */
function drawn(count: number, segments: BarSegment[]): string {
  return barCells(count, segments).map((look) => (look === null ? "." : look.charAt(0).toUpperCase())).join("");
}

describe("the cells of a bar", () => {
  it("are filled segment by segment, the rest is unlit", () => {
    expect(drawn(10, [{ to: 0.2, look: "dimmed" }, { to: 0.8, look: "lit" }])).toBe("DDLLLLLL..");
    expect(drawn(10, [{ to: 0.6, look: "lit" }, { to: 1, look: "over" }])).toBe("LLLLLLOOOO");
    expect(drawn(5, [])).toBe(".....");
  });

  it("leave out an empty segment", () => {
    expect(drawn(10, [{ to: 0, look: "dimmed" }, { to: 1, look: "lit" }])).toBe("LLLLLLLLLL");
    expect(drawn(10, [{ to: 1, look: "lit" }, { to: 1, look: "over" }])).toBe("LLLLLLLLLL");
  });

  it("show even a tiny segment by one cell", () => {
    expect(drawn(10, [{ to: 0.5, look: "dimmed" }, { to: 0.501, look: "lit" }])).toBe("DDDDDL....");
    expect(drawn(10, [{ to: 0.001, look: "lit" }, { to: 1, look: "over" }])).toBe("LOOOOOOOOO");
    expect(drawn(10, [{ to: 0.999, look: "lit" }, { to: 1, look: "over" }])).toBe("LLLLLLLLLO");
  });
});
