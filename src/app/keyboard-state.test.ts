import { expect, test } from "vitest";
import { keyboardAtStart, nextKeyboard, type Viewport } from "./keyboard-state.ts";

// A 360 × 740 phone with a 300 px keyboard.
const portrait = { width: 360, height: 740, screenHeight: 740 };
const landscape = { width: 740, height: 360, screenHeight: 360 };

/** Whether the keyboard counts as open after each step. */
function opens(start: Viewport, ...steps: (Viewport & { editing: boolean })[]): boolean[] {
  let state = keyboardAtStart(start);
  return steps.map((step) => (state = nextKeyboard(state, step)).open);
}

test("opens once the WebView shrinks under a focused field, not on the focus itself", () => {
  expect(opens(portrait, { ...portrait, editing: true }, { ...portrait, height: 440, editing: true })).toEqual([false, true]);
});

test("closed with the back button: the field keeps focus", () => {
  expect(
    opens(
      portrait,
      { ...portrait, height: 440, editing: true },
      { ...portrait, editing: true },
      { ...portrait, height: 440, editing: true },
    ),
  ).toEqual([true, false, true]);
});

test("stays open when the focus leaves, until the WebView grows back", () => {
  expect(
    opens(
      portrait,
      { ...portrait, height: 440, editing: true },
      { ...portrait, height: 440, editing: false },
      { ...portrait, height: 440, editing: true },
      { ...portrait, height: 440, editing: false },
      { ...portrait, editing: false },
    ),
  ).toEqual([true, true, true, true, false]);
});

test("another keyboard height is still open, a strip of suggestions isn't a keyboard", () => {
  expect(
    opens(
      portrait,
      { ...portrait, height: 440, editing: true },
      { ...portrait, height: 490, editing: true },
      { ...portrait, height: 690, editing: true },
    ),
  ).toEqual([true, true, false]);
});

test("a smaller window without a focused field isn't a keyboard, later focus included", () => {
  const split = { ...portrait, height: 350 };
  expect(
    opens(portrait, { ...split, editing: false }, { ...split, editing: true }, { ...split, height: 180, editing: true }),
  ).toEqual([false, false, true]);
});

test("rotated with the keyboard open: closed at the full height of the screen, open under it", () => {
  expect(
    opens(
      portrait,
      { ...portrait, height: 440, editing: true },
      { ...landscape, editing: true },
      { ...landscape, height: 160, editing: true },
      { ...landscape, editing: true },
    ),
  ).toEqual([true, false, true, false]);
});

test("rotated straight to a shrunk WebView, below bars the page doesn't reach under", () => {
  expect(
    opens(
      portrait,
      { ...portrait, height: 440, editing: true },
      { ...landscape, height: 160, editing: true },
      { ...landscape, height: 312, editing: true },
    ),
  ).toEqual([true, true, false]);
});

test("rotated with the keyboard closed: the new height is the full one", () => {
  expect(opens(portrait, { ...landscape, editing: true }, { ...landscape, height: 160, editing: true })).toEqual([false, true]);
});
