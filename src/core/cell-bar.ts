// Which cells of a cell bar are filled (docs/visual-language.md, Components).

/** What a filled cell stands for: battery before / after or free minutes used, minutes over, a month's Home / Public share. */
export type CellLook = "dimmed" | "lit" | "over" | "home" | "public";

/** Filled from the end of the previous segment up to `to`, a share of the whole bar (0 to 1). */
export type BarSegment = { to: number; look: CellLook };

/** A text under the bar; `at`: where, from 0 (left end) to 1 (right end). */
export type BarLabel = { text: string; at: number; over?: boolean };

/** The look of each cell, `null` = unlit. A segment that isn't empty gets at least one cell. */
export function barCells(count: number, segments: readonly BarSegment[]): (CellLook | null)[] {
  const filled = segments.filter(({ to }, index) => to > (segments[index - 1]?.to ?? 0));
  const ends: number[] = [];
  for (const { to } of filled) ends.push(Math.max(Math.round(to * count), (ends.at(-1) ?? 0) + 1));
  for (let i = ends.length - 1, limit = count; i >= 0; i--) {
    ends[i] = Math.min(ends[i]!, limit);
    limit = ends[i]! - 1;
  }
  return Array.from({ length: count }, (_, cell) => filled[ends.findIndex((end) => cell < end)]?.look ?? null);
}
