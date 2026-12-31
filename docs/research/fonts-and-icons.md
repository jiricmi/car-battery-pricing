# Fonts and icons the app could bundle

Research for [#147](https://github.com/jiricmi/car-battery-pricing/issues/147), map [#146](https://github.com/jiricmi/car-battery-pricing/issues/146). December 2026. Facts and trade-offs only; the choice is made in later tickets.

## Summary

- **Size doesn't decide.** One family cut to Czech, weights 400–700, is 14–26 KB as variable WOFF2. 11 icons are 5–8 KB of SVG. The 1.3 APK is 13.9 MB.
- **All 16 fonts measured have every Czech letter.** Oswald and Rajdhani have no tabular figures, so they are out for amounts.
- **Licences allow bundling.** Fonts are OFL 1.1: ship the copyright notice and licence. IBM Plex and Source also reserve their name, so a subset we make must be renamed.
- **The current CSP already allows bundled fonts and SVG, with one trap.** Vite turns files under 4 KiB into `data:` URLs, which the CSP blocks. `check:csp` doesn't notice.
- **All four icon sets cover the whole list**, including a charger. They differ in filled variants and in style.
- **Notices cover npm `dependencies` only.** Files copied into the repo need a change in `scripts/third-party-notices.mjs`.

## Fonts

### How it was measured

- Source files: [google/fonts at `d50d12f`](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl). Tools: fontTools 4.69.1 (subsetting, axis limits, WOFF2), HarfBuzz (digit widths).
- **Czech**: ASCII, the 30 accented Czech letters, and `§ ° · × – — ‚ „ “ ” ‘ ’ … € −` plus `→ ← ≥ ≤ • ✓ ↺ ○ ＋` where the font has them.
- **Latin**: Czech plus U+00A0–017F, for names the user types or a Receipt contains (ł, ü, ø).
- Weights 400–700 variable, other axes pinned (width 100, optical size 14 where there is one), hinting dropped, `tnum`/`lnum`/`kern`/`locl` kept. Barlow Condensed and Plex Mono are static: the size is Regular + Bold.
- KB = 1000 bytes.

### Candidates

| Font | Suits | Czech | Latin | All axes, Czech | Tabular figures | Same digit width at 400 and 700 |
| --- | --- | --- | --- | --- | --- | --- |
| [Roboto](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/roboto) | Material | 15.7 KB | 24.9 KB | 36.8 KB | default | no |
| [Roboto Flex](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/robotoflex) | Material | 17.3 KB | 27.1 KB | 218.3 KB | default | yes |
| [Google Sans Flex](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/googlesansflex) | Material | 23.3 KB | 36.1 KB | 686.2 KB | `tnum` | no |
| [Inter](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/inter) | Material, dashboard | 21.2 KB | 30.4 KB | 44.7 KB | `tnum` | almost (648 / 646) |
| [Saira](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/saira) | Dashboard | 19.5 KB | 29.8 KB | 64.3 KB | `tnum` | yes |
| [Barlow Condensed](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/barlowcondensed) | Dashboard | 18.9 KB | 29.4 KB | static | `tnum` | no |
| [Space Grotesk](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/spacegrotesk) | Dashboard | 14.0 KB | 22.8 KB | 14.1 KB | `tnum` | yes |
| [IBM Plex Sans](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/ibmplexsans) | Receipt | 16.8 KB | 30.0 KB | 35.1 KB | default | yes |
| [IBM Plex Mono](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/ibmplexmono) | Receipt | 12.4 KB | 20.8 KB | static | monospace | yes |
| [JetBrains Mono](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/jetbrainsmono) | Receipt | 24.9 KB | 31.0 KB | 32.8 KB | monospace | yes |
| [Source Serif 4](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/sourceserif4) | Receipt | 23.0 KB | 37.5 KB | 80.1 KB | default | no |
| [Literata](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/literata) | Receipt | 26.1 KB | 40.1 KB | 80.1 KB | `tnum` | yes |
| [Newsreader](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/newsreader) | Receipt | 26.4 KB | 46.5 KB | 89.8 KB | default | no |

"Suits" is a judgement, not a measurement. Also measured: Source Sans 3 (16.9 KB, tabular by default, name reserved).

**Tabular figures**

- "Default": all digits are equally wide without any setting. "`tnum`": they need `font-variant-numeric: tabular-nums`, which the app already sets on amounts. A subset must keep `tnum`; pass `--layout-features+=tnum` to `pyftsubset`.
- Last column "no": a bold total doesn't line up digit for digit with the regular rows above it, even with tabular figures.
- [Oswald](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/oswald) and [Rajdhani](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/rajdhani), common dashboard picks, have neither: digits stay unequal.

**Symbols**

- Most of the fonts lack some of `← → ✓ ↺ ○ ＋`, which the UI uses today as text. Of the candidates only Inter has all but `＋`, and Plex all but `○ ＋`. Missing ones fall back to the system font, so they are better replaced by icons (`←` in the page header, `✓ ↺ ○` in Receipt hints).

**Width at 360 px**

- Barlow Condensed is the narrowest: `38,40 kWh` at 34 px takes about 120 px in Regular, against 160–190 px for the others in Bold. The monospace fonts are the widest in running text.

### Ready-made files or our own subset

| Way | Size | Trade-off |
| --- | --- | --- |
| [Fontsource](https://fontsource.org/) npm package, latin + latin-ext files, all weights | Roboto 76 KB, Google Sans Flex 75 KB, Saira 60 KB, Inter 132 KB, Source Serif 4 95 KB, Barlow Condensed 35 KB per weight | No tooling, updates through npm, has a `LICENSE` the notices script can read. Third-party repackaging |
| [`@ibm/plex-sans`](https://www.npmjs.com/package/@ibm/plex-sans) and `plex-mono`, Latin1 + Latin2 files | 36 KB and 31 KB per weight | IBM's own split, name stays legal. Its `postinstall` runs [IBM Telemetry](https://github.com/ibm-telemetry/telemetry-js), which sends data from CI unless `IBM_TELEMETRY_DISABLED=true`. The licence is `LICENSE.txt`, which the notices script doesn't find |
| Our own subset, committed to the repo | 14–26 KB, table above | Smallest, exact characters and axes. Needs Python fontTools once, a manual update, and a change in the notices script |

The Fontsource and IBM files listed were checked too: all Czech letters are there, and `tnum` is kept where the font has it.

### Compared with the system font

| | System font (today) | Bundled font |
| --- | --- | --- |
| Size, licence, notices | nothing | 14–130 KB, OFL notice |
| Look | Depends on the phone. Android requires `sans-serif` to be Roboto 2.x **or** that the user can switch to it ([CDD 3.8.6, C-1-3](https://source.android.com/docs/compatibility/17/android-17-cdd)), so a vendor may ship another font or let the user pick one | Same on every phone |
| Tabular figures | Roboto: yes. A vendor's font: unknown | Known |
| Czech | Latin Extended A–D required by the CDD | Verified |
| User's own system font | Respected | Overridden |
| First paint | Immediate | Loaded from the APK; [`font-display`](https://developer.mozilla.org/en-US/docs/Web/CSS/@font-face/font-display) decides between a short blank and a swap |

- Chromium's `system-ui` on Android is the platform's default typeface, i.e. `sans-serif` ([source](https://chromium.googlesource.com/chromium/src/+/main/third_party/blink/renderer/platform/fonts/android/font_cache_android.cc)).
- A mix is possible: system font for text, a bundled font only for large figures. A subset with digits, units and punctuation alone can fall under 4 KiB, see the CSP trap below.
- Variable fonts need WebView 62 ([MDN data](https://github.com/mdn/browser-compat-data/blob/main/css/properties/font-variation-settings.json)).

### Licence: OFL 1.1

All the candidates are under the [SIL Open Font License 1.1](https://openfontlicense.org/):

- Bundling with software is allowed, also in an app that is sold. The font can't be sold on its own.
- Each copy must contain the copyright notice and the licence, as a text file or in the font's own metadata, "as long as those fields can be easily viewed by the user" (condition 2). A credit in the app is good practice, not a duty ([FAQ 1.20](https://openfontlicense.org/ofl-faq/)).
- The app's own code stays MIT; the font stays under the OFL (condition 5).
- **Reserved names** (condition 3): subsetting and most format conversions are a modification, and a modified font may not use a reserved name ([FAQ 2.2, 2.6](https://openfontlicense.org/ofl-faq/)).
  - [IBM Plex](https://github.com/google/fonts/blob/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/ibmplexsans/OFL.txt) reserves "Plex", [Source Sans 3](https://github.com/google/fonts/blob/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/sourcesans3/OFL.txt) reserves "Source". Our own subset needs another name; IBM's files used unchanged don't.
  - Source Serif 4 is contradictory: the [Google Fonts copy](https://github.com/google/fonts/blob/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/sourceserif4/OFL.txt) reserves nothing, [Adobe's repo](https://github.com/adobe-fonts/source-serif/blob/release/LICENSE.md) reserves "Source". Renaming is the safe way.
  - The other candidates reserve nothing.

## Icons

Versions checked: `lucide-static` 1.97.0, `@tabler/icons` 3.65.0, `@phosphor-icons/core` 2.1.1, `@material-symbols/svg-400` 0.51.0.

| | [Material Symbols](https://github.com/google/material-design-icons) | [Lucide](https://github.com/lucide-icons/lucide) | [Tabler](https://github.com/tabler/tabler-icons) | [Phosphor](https://github.com/phosphor-icons/core) |
| --- | --- | --- | --- | --- |
| Licence | Apache-2.0 | ISC, some icons MIT (Feather) | MIT | MIT |
| Obliges us to | Include the licence, mark modified files | Include both notices | Include the notice | Include the notice |
| Style | Material, filled shapes; outlined, rounded, sharp | 2 px strokes, rounded | 2 px strokes, rounded | Filled shapes; 6 weights |
| Filled variant for the selected tab | all icons below | none | most; `battery-charging` missing | all icons below |
| Line weight | separate files per weight | `stroke-width` in CSS | `stroke-width` in CSS | separate files per weight |
| 11 icons below, raw / gzip | 8.1 / 2.6 KB | 5.4 / 1.0 KB | 5.5 / 0.9 KB | 6.2 / 1.9 KB |

Coverage, by file name:

| Need | Material Symbols | Lucide | Tabler | Phosphor |
| --- | --- | --- | --- | --- |
| Tab Zápis | `edit_note` | `square-pen` | `edit` | `note-pencil` |
| Tab Měsíce | `calendar_month` | `calendar-days` | `calendar` | `calendar` |
| Tab Nastavení | `settings` | `settings` | `settings` | `gear` |
| Home | `home` | `house`, `house-plug` | `home`, `home-bolt` | `house` |
| Public charger | `ev_station` | `ev-charger` | `charging-pile` | `charging-station` |
| Receipt | `receipt_long` | `receipt-text` (`receipt` has a $ sign) | `receipt` | `receipt` |
| Battery | `battery_charging_full` | `battery-charging` | `battery-charging` | `battery-charging` |
| Folder | `folder` | `folder` | `folder` | `folder` |
| Back | `arrow_back` | `arrow-left` | `arrow-left` | `arrow-left` |
| Edit | `edit` | `pencil` | `pencil` | `pencil-simple` |
| Delete | `delete` | `trash-2` | `trash` | `trash` |

- All four also have plus, check, share, camera, bolt and car. The 11-icon sizes above use Lucide's `receipt`.
- `@material-symbols/svg-400` is a [third-party package](https://github.com/marella/material-symbols), not Google's. Google's own SVGs can be copied from its repo.
- **SVG or an icon font**: Google's ready-made variable font is 3.5–5.4 MB of WOFF2 per style ([files](https://github.com/google/material-design-icons/tree/master/variablefont)) and would need subsetting. For about 20 icons, SVG is smaller and simpler.
- **Staying without a set**: today's `←` is a text character, so its look depends on the font. Drawing our own icons means no licence, but the drawing work.

## What the CSP allows

The policy is `default-src 'self'; base-uri 'self'; form-action 'self'` (`vite.config.ts`). Fonts and images fall back to `default-src`, and `data:` has to be listed explicitly ([CSP3](https://www.w3.org/TR/CSP3/)). Tested on this repo's production build (Vite 8.4.4, desktop Chromium 159):

| Way | Result |
| --- | --- |
| WOFF2 of 4 KiB or more from `@font-face` | works |
| WOFF2 under 4 KiB | **blocked**: Vite inlines it as `data:` |
| SVG file in `<img>`, default import | **blocked** when under 4 KiB, i.e. practically every icon |
| The same with `?no-inline`, or `build.assetsInlineLimit: 0` | works (fonts too) |
| SVG text through `?raw` and `innerHTML`, `stroke="currentColor"` | works, takes the text colour |
| Sprite file, `<use href="sprite.svg#id">` | works, takes the text colour |
| `style="…"` inside an SVG | **blocked**; attributes such as `fill` and `stroke` work |

- Vite's limit is documented: [`assetsInlineLimit`](https://vite.dev/config/build-options#build-assetsinlinelimit), 4096 bytes by default, and [`?no-inline`](https://vite.dev/guide/assets).
- CSS `mask` with a small SVG is also turned into `data:` (seen in the built CSS), so it needs the same treatment.
- The trap shows only in a production build. The dev server has no CSP, and `npm run check:csp` passed on the broken build, because it reads the policy, not the assets.
- Three ways out: set `assetsInlineLimit: 0`; use `?no-inline` per file; or add `font-src`/`img-src 'self' data:`. `check-csp.mjs` accepts the last one, but it loosens the policy. The first is one line and keeps the policy strict.
- Setting `element.style.x` from code is allowed, `setAttribute("style", …)` isn't ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/style-src)).
- The helper `h()` in `src/app/dom.ts` uses `createElement`, which can't create SVG elements. Icons need `createElementNS`, or `innerHTML` with our own bundled text.
- Nothing here needs the network or a permission (ADR 0003).

## Third-party notices

`scripts/third-party-notices.mjs` lists the packages in `dependencies` of `package.json` and reads the file `LICENSE` from each.

| Source | Covered? |
| --- | --- |
| Fontsource, `lucide-static`, `@tabler/icons`, `@phosphor-icons/core`, `@material-symbols/svg-400` in `dependencies` | Yes, after `npm run notices` |
| The same in `devDependencies` | **No**, left out silently |
| `@ibm/plex-*` | Script fails: the file is `LICENSE.txt` |
| Fonts or SVGs copied into the repo | **No**: the script needs a new section for vendored files, with their licence texts committed |

- `npm run release` checks that the notices are up to date, but it can't tell that a copied file is missing from them.
- The notices are a separate file on the GitHub Release, not inside the APK, and the app has no link to them. The OFL wants the notice in "each copy". Keeping the licence in the font's metadata (`pyftsubset` does by default) or bundling the notices in the app would be the cautious reading.

## Unverified

- Nothing was tried on a phone: rendering, loading time and any flash of the fallback font in the Android WebView. The CSP results come from desktop Chromium.
- Which font the user's phone shows as the system font, and whether it has tabular figures.
- Quality of the Czech accents: glyphs are present and looked fine in one rendered sample, but nobody with typographic knowledge judged them.
- Effect on APK size: only the files were measured, no APK was built.
- Licence points are a reading of the licence texts, not legal advice.
