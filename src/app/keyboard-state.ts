// Whether the on-screen keyboard is open, worked out from the size of the
// page: on Android it shrinks the WebView and there's no event of its own.
// Focus alone doesn't tell, the back button closes the keyboard and leaves it.

/** In CSS px. */
export type Viewport = { width: number; height: number; screenHeight: number };

export type KeyboardState = {
  open: boolean;
  width: number;
  height: number;
  /** The page's height without the keyboard. */
  fullHeight: number;
};

/** A keyboard takes at least this much; a strip of suggestions over a hardware one is lower. */
const MIN_KEYBOARD = 120;

export function keyboardAtStart({ width, height }: Viewport): KeyboardState {
  return { open: false, width, height, fullHeight: height };
}

/** After a resize or a change of focus. `editing`: a field one types in has the focus. */
export function nextKeyboard(
  before: KeyboardState,
  { width, height, screenHeight, editing }: Viewport & { editing: boolean },
): KeyboardState {
  const fullHeight = nextFullHeight();
  const covered = fullHeight - height >= MIN_KEYBOARD;
  // Losing the focus doesn't close it yet: it may go to another field, and
  // nothing should move under the finger that tapped a button.
  return { open: covered && (before.open || editing), width, height, fullHeight };

  function nextFullHeight(): number {
    // Not known after a rotation with the keyboard open: at most the screen.
    if (width !== before.width && before.open && editing) {
      return Math.max(height, Math.min(height + MIN_KEYBOARD, screenHeight));
    }
    // Without a field to type in, it's the window that was resized, or the keyboard closed.
    if (width !== before.width || (!editing && height !== before.height)) return height;
    return Math.max(before.fullHeight, height);
  }
}
