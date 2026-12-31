# Visual language

How the app looks: colours, type, spacing, icons, states, motion and the shared components. What each screen holds and does is in [`spec.md`](spec.md). Why the colours are fixed and the fonts bundled: [ADR 0006](adr/0006-own-colours-and-bundled-fonts.md). Decisions: [Map: visual language of the app](https://github.com/jiricmi/car-battery-pricing/issues/146), spec [#157](https://github.com/jiricmi/car-battery-pricing/issues/157).

In short: a dashboard with a large filled display and bars of lit cells, warm black in dark mode and cream in light mode, square corners, Barlow, **green for Home and blue for Public**.

## Rules

### Colours

| Role | Light | Dark |
|---|---|---|
| Background | `#f3ede0` | `#1b1b1a` |
| Raised surface | `#e6dece` | `#2d2d2b` |
| Line, unlit cell | `#c9bfab` | `#474743` |
| Text, selected fill | `#1c1a16` | `#f4eee1` |
| Text on the selected fill | `#fff8ec` | `#1b1b1a` |
| Muted text, field underline | `#625c50` | `#aaa598` |
| Home; text on it | `#1d6a35`; `#fff8ec` | `#52cf72`; `#04170a` |
| Public; text on it | `#22509e`; `#fff8ec` | `#7db0ff`; `#03122b` |
| Red; text on it | `#a3152f`; `#fff8ec` | `#ff8d8d`; `#2b0408` |
| Warn on background or raised | `#574c00` | `#f7e463` |
| Warn on the Home or Public fill | `#f7e463` | `#6e0020` |
| Warn on the selected fill | `#ffb3c1` | `#a30f35` |

- Light and dark follow the system (`prefers-color-scheme`); there's no manual switch.
- The values are CSS variables in `src/style.css`. Components use the variables, never a colour of their own.
- **Action colour**: green. In Zápis and the Session editor with Veřejně selected it is blue, the active tab included.
- **Selected** (chip, mode, Price band) is inverted: the selected fill with its text.
- **Red** only for errors and deleting. **Warn** only for charged minutes over the free ones, always with text. Other warnings are a panel with an icon, in the text colour.
- Contrast: text at least 4.5, controls and states at least 3, decorative lines no limit. Every text pair above has at least 4.9.
- **Home and Public never by colour alone**: a label always, an icon wherever it fits. In the month's cell bar Home is on the left at full height, Public on the right at about 60 % of the height, aligned to the bottom.

### Type

| Size | Font | Use |
|---|---|---|
| 60 | Barlow Condensed 700 | amount in the display and of the current month, price in Ceníky |
| 34 | Barlow Condensed 700 | month tiles, one-line display, large fields |
| 27 | Barlow Condensed 700 | titles, amounts in rows |
| 21 | Barlow Condensed 700 | buttons, Home / Public switch, subheadings, kWh in the display |
| 18 | Barlow 400 | field values |
| 16 | Barlow 400 / 600 | text |
| 15 | Barlow 400 / 600 | chips, modes |
| 14 | Barlow 400 / 600 | labels, hints, notes |

- Sizes in px at the default system font size. Nothing below 14.
- Tabular figures everywhere. The part of an amount after the comma is half the size, but at least 14.
- The layout holds with the system font enlarged to 130 %. An amount never breaks; when `odhad` doesn't fit next to it, it moves under it.
- Fonts: `@fontsource/barlow` (400, 600) and `@fontsource/barlow-condensed` (700), only the latin and latin-ext WOFF2 files, about 110 KB. The system font is only a fallback.

### Spacing and shape

- Steps 4 / 8 / 12 / 16 / 20 / 28, screen margin 16.
- The one exception to the steps: 3 px between the cells of a cell bar, at any size.
- Radius 0, no shadows, no outlines, except the `odhad` frame and focus.
- Lines: 1 px between rows, 2 px under fields, 5 px between sections.
- Touch targets at least 48 × 48 px, text links and `Použít` included; the primary button is 56 high (48 with the keyboard open).

### Icons

Lucide (`lucide-static`, only the used ones), outline, 24 / 20 / 16 px, as inline SVG in the text colour. Always with text, except back (`aria-label="Zpět"`).

| Where | Icon |
|---|---|
| Tabs Zápis, Ceníky, Měsíce, Nastavení | `zap`, `tag`, `calendar-days`, `settings-2` |
| Home, Public | `house`, `ev-charger` |
| Receipt | `scan-text` |
| Back, row that opens a page | `arrow-left`, `chevron-right` |
| Error or warning; error toast; toast | `triangle-alert`; `circle-alert`; `check` |
| Receipt notes: from the Receipt, from history, missing or unclear, differs from the typed value | `check`, `history`, `circle-dashed`, `triangle-alert` |

Buttons such as `Uložit` and `Smazat nabíjení` have none.

### States

| State | Look |
|---|---|
| Pressed | the surface darkens or lightens at once, no ripple |
| Focused | a 2 px frame in the text colour; a field: underline in the action colour; an invalid field: the frame, and the underline stays red |
| Selected | inverted; Home / Public switch: the kind's colour; tab: the action colour |
| Disabled | raised surface, muted text, the reason always written nearby |
| Invalid | red label and underline, only once the field has a value |

### Motion

Only as feedback: colours 150 ms, cells 200 ms, toast 150 ms, the running bar while a Receipt is read. No transitions between screens, no counting amounts, no haptics. The one exception is the charging intro ([spec §5.6](spec.md#56-launcher-icon-and-start)). With animations turned off in the system (`prefers-reduced-motion`) nothing moves.

## Components

- **Display**: a block filled with the kind's colour. Amount (60), a line under it (21), a cell bar. `–,– Kč` and the reason in place of the line while there's no valid result.
- **One-line display**: amount and kWh in one row, without the switch and the bar. Used while the keyboard is open.
- **Cell bar**: 30 cells (14 in a month tile). It shows one of:
  - Home in pct mode: battery before (dimmed) → after (lit), with both percentages under it
  - Public with a Duration and a Price band with a minute fee: free minutes used, minutes over in warn, `30 min zdarma` / `4 min navíc` under it
  - a month: the Home / Public split by Kč
  - otherwise there's no bar

  While a Receipt is read, a light runs through 30 cells; with animations off they stay unlit.
- **Home / Public switch**: two halves with icon and label, joined to the display; the selected half opens into it.
- **Mode switch, chips, Price band cards**: raised surface, inverted when selected.
- **Field**: label above, value, 2 px underline; hint, note or error text below. Large variant (34) for the values that make the result.
- **Buttons**: primary filled with the action colour, full width; secondary on the raised surface; two-step delete in red text, filled red once armed; text link in the action colour.
- **Row** with a thin line under it; one that opens a page has a chevron, except a Session in the month detail: there's no room for it next to the cost. **Section** with a 27 px title and a thick line above it. No cards around content.
- **Panel**: a raised block for first run, the Receipt block, Restore, the pick flow and warnings.
- **Bottom dock**: actions pinned to the bottom of full-screen pages.
- **Error banner**: red, full width, on top of the screen. **Error line**: red text with an icon.
- **Toast**: inverted (error: red), full width with the screen margin, above the tab bar or the dock, with an icon.
- **Tag** (`platí teď`, `upraveno`, `novější`…): small, raised; `platí teď` filled green. **`odhad`**: framed in the current text colour.
- **Rate block** (Ceníky): one for each Price band, filled with the Public colour: its name (27), the price (60) with the unit (21), a price change (14), until when standing is free (27) with the terms next to it, or under it when they don't fit.
- **Tab bar**: 4 equal columns, icon above the label.

## Build constraints

- The strict CSP stays ([ADR 0003](adr/0003-no-network-access-apk-requests-no-permissions.md)): no `style="…"` in SVG or HTML, and no `data:` URLs. `build.assetsInlineLimit: 0` in `vite.config.ts`, as Vite otherwise turns files under 4 KiB into `data:` URLs, which the CSP blocks.
- The font and icon packages are in `dependencies`, not `devDependencies`: `npm run notices` covers only those.
