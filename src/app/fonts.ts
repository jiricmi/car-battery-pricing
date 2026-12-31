// Barlow, bundled (spec #157). Only latin and latin-ext; latin comes last,
// as it wins for characters both have.
import "@fontsource/barlow/latin-ext-400.css";
import "@fontsource/barlow/latin-ext-600.css";
import "@fontsource/barlow-condensed/latin-ext-700.css";
import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";

const FONTS = ['400 16px "Barlow"', '600 16px "Barlow"', '700 27px "Barlow Condensed"'];

/** Resolves once all are loaded, so the first screen doesn't flash in the system font. A font that fails is left to the fallback. */
export async function loadFonts(): Promise<void> {
  await Promise.allSettled(FONTS.map((font) => document.fonts.load(font, "aě")));
}
