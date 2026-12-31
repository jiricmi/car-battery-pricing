# Spec: charging cost overview, Home vs Public

Offline Android app for logging EV charging **Sessions**, at home (priced at the night-tariff **Price per kWh**) and at public chargers (amount from the **Receipt**, or an **Estimate** from the Operator's **Price list**), and showing what charging cost per month. Single user, one phone, no backend; data never leaves the phone except as a file the user shares or the Backup written to a **Backup folder** the user picked. Who pays whom happens outside the app; the app only shows what charging cost.

Terms in **bold** are defined in [`GLOSSARY.md`](../GLOSSARY.md). Decisions behind this spec: [Map: charging cost tracker](https://github.com/jiricmi/car-battery-pricing/issues/1) (v1) and [Map: charging cost overview, Home vs Public](https://github.com/jiricmi/car-battery-pricing/issues/49) (v2, spec [#57](https://github.com/jiricmi/car-battery-pricing/issues/57)), [Map: Operator and Rated power for Public Sessions](https://github.com/jiricmi/car-battery-pricing/issues/68) (v3, spec [#81](https://github.com/jiricmi/car-battery-pricing/issues/81)), [Map: automatic Backup that survives losing the phone](https://github.com/jiricmi/car-battery-pricing/issues/88) (Backup folder, spec [#100](https://github.com/jiricmi/car-battery-pricing/issues/100)), [Map: prefill a Public Session from a Receipt](https://github.com/jiricmi/car-battery-pricing/issues/107) (Receipt, spec [#118](https://github.com/jiricmi/car-battery-pricing/issues/118)), [Map: work out the amount from the Operator's price list](https://github.com/jiricmi/car-battery-pricing/issues/126) (Price lists, spec [#135](https://github.com/jiricmi/car-battery-pricing/issues/135)), [Map: visual language of the app](https://github.com/jiricmi/car-battery-pricing/issues/146) (redesign, spec [#157](https://github.com/jiricmi/car-battery-pricing/issues/157)) and spec [#134](https://github.com/jiricmi/car-battery-pricing/issues/134) (Ceníky). v2 drops Payments and extra Cars: [ADR 0004](adr/0004-cost-overview-only-v2-drops-payments.md). This spec supersedes the original brief and v1 wherever they differ ([Superseded parts of the brief and v1](#superseded-parts-of-the-brief-and-v1)).

How the app looks (colours, type, icons, states, the shared components named here) is in [`visual-language.md`](visual-language.md).

## 1. Platform and toolchain

- **Capacitor APK** (Capacitor 9), installed and updated from the laptop via ADB (`adb install -r`, USB or Wi-Fi), or from the APK on GitHub Releases, as is. No web hosting. [ADR 0001](adr/0001-capacitor-apk-instead-of-pwa.md), [ADR 0005](adr/0005-apk-on-github-releases.md)
- Signed with our own **release keystore**, kept outside the repo and backed up. Never the debug keystore.
- **TypeScript** (`strict: true`) + **Vite** (`vanilla-ts`, no UI framework, no PWA plugin). `dist/` = Capacitor `webDir`. `npm run build` = `tsc --noEmit && vite build`. [ADR 0002](adr/0002-typescript-vite-instead-of-no-build.md)
- **Dev environment**: `flake.nix` devShell with Node 24, JDK 21 (Capacitor 9 compiles with Java 21), Android SDK (nixpkgs `androidenv`; fallback: manual `cmdline-tools`), `adb`, TS language server. No ESLint; Prettier optional.
- **Tests**: Vitest in plain Node, no DOM and no Capacitor imports in tested modules: the domain core, the navigation (`src/app/navigation.ts`), the keyboard detection (`src/app/keyboard-state.ts`) and the CSP check (`scripts/check-csp.mjs`). UI and Android build verified by hand ([§10](#10-verify-on-device)).
- **CI**: GitHub Actions (`.github/workflows/ci.yml`, hardened per spec [#28](https://github.com/jiricmi/car-battery-pricing/issues/28)): job `web` builds, checks the CSP (`check:csp` also fails on a `data:` URL in the built CSS or JS) and runs Vitest; job `android` builds an unsigned debug APK and checks it requests no permissions ([ADR 0003](adr/0003-no-network-access-apk-requests-no-permissions.md)). The signed release APK is built only locally (signing key stays off CI); `npm run release` uploads it as a draft GitHub Release ([ADR 0005](adr/0005-apk-on-github-releases.md)).
- **Fonts and icons** are bundled: `@fontsource/barlow`, `@fontsource/barlow-condensed`, `lucide-static`, all in `dependencies` so that `npm run notices` covers them. [ADR 0006](adr/0006-own-colours-and-bundled-fonts.md), [`visual-language.md`](visual-language.md)
- Capacitor plugins: `@capacitor/preferences`, `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/app` (back button).
- A small **local Capacitor plugin** (Java, in `android/app/src/main/java/…`) for the Storage Access Framework, used for the **Backup folder** ([§6](#6-backup-and-import)):
  - `pick()`: opens `ACTION_OPEN_DOCUMENT_TREE` and takes a persistable read + write grant. Returns the tree URI, the folder's display name and where it is (`phone` for `com.android.externalstorage.documents`, otherwise the provider app's label, e.g. `Disk Google`; omitted when unknown), or `cancelled`.
  - `check(uri)`: `available` / `unavailable`. Available means the grant is still in `getPersistedUriPermissions()`, the folder exists and supports writes.
  - `read(uri, name)`: the file's text, or `missing`, or an error.
  - `write(uri, name, text)`: creates the file or overwrites it with `"wt"`.
  - `release(uri)`: `releasePersistableUriPermission`.
  - The plugin **adds no permission**; `npm run check:apk-permissions` must stay green ([ADR 0003](adr/0003-no-network-access-apk-requests-no-permissions.md)).
  - `npm run dev` gets a web stand-in for the plugin (a simulated folder) so the flows can be clicked through in the browser. The shape is up to the implementation.
- **ML Kit** text recognition, `com.google.mlkit:text-recognition:16.0.1` (bundled Latin model), reads a **Receipt** on the phone ([§4](#reading-a-receipt)). Google Play services send anonymous usage metrics about it, an accepted exception in [ADR 0003](adr/0003-no-network-access-apk-requests-no-permissions.md).
- The APK is built for **`arm64-v8a` only**, debug and release (ML Kit adds about 12.8 MB).
- A second small **local Capacitor plugin**, `ReceiptOcr` (Java), that only reads:
  - `recognize({ data })`, `data` = the file as base64. Returns the pages with their width and height and the lines of text, each with its bounding box.
  - A file starting with `%PDF-` is rendered with `PdfRenderer` (first 3 pages, 200 DPI, white background); anything else is decoded as an image with its EXIF rotation applied.
  - Errors: `password` (protected PDF), `unreadable` (anything else that can't be opened).
  - ML Kit is initialised on the first call, never at app start. Work runs off the main thread. Temporary files go to the cache and are deleted afterwards, also on an error.
  - The web side picks the file with `<input type="file">`, as when restoring a Backup. All parsing is in `src/core/`.
  - The plugin **adds no permission**; `npm run check:apk-permissions` must stay green.
  - `npm run dev` gets a web stand-in for the plugin that returns sample lines. The shape is up to the implementation.
- `AndroidManifest.xml`: `android:allowBackup="false"`; no permissions: `INTERNET` and `ACCESS_NETWORK_STATE` are removed explicitly, because libraries merge them in. ML Kit's `MlKitInitProvider` is removed too, so ML Kit does nothing at app start ([ADR 0003](adr/0003-no-network-access-apk-requests-no-permissions.md)).

## 2. General UI rules

- Whole UI in Czech. Numbers via `Intl.NumberFormat("cs-CZ")`.
- Number inputs accept a decimal comma or a dot (`inputmode="decimal"`), stored as numbers.
- The look follows [`visual-language.md`](visual-language.md): own fixed colours, green for **Home** and blue for **Public**, never by colour alone. [ADR 0006](adr/0006-own-colours-and-bundled-fonts.md)
- Light/dark mode follows the system (`prefers-color-scheme`), without a manual switch. Usable from 360 px width and with the system font enlarged to 130 %.
- Accessibility: labels, `role="alert"` / `role="status"`, `aria-pressed`, `aria-current`, `aria-describedby`; every control can be reached and seen focused with a keyboard.
- No `confirm()` / `alert()`. Destructive actions use a **two-step button**: first tap changes the text to "Opravdu smazat?", second tap deletes, it reverts after 4 s.
- Feedback via short toasts, above the tab bar or the dock.
- Money display: **everything with 2 decimals** (Session cost, **Month total**, Home / Public sums): `208,51 Kč`. No whole-CZK amounts.
  - kWh: 2 decimals. **Price per kWh** and effective price: 2 decimals (`4,03 Kč/kWh`).
  - A **Public Session** with amount 0 shows its cost as `zdarma`.
  - An **Estimate** shows `≈` before the amount and the mark `odhad` next to it, or under it when it doesn't fit: `≈ 545,60 Kč`. In a month's list of Sessions the mark is next to the date.
  - Price list prices and fees: no decimals when whole, otherwise 2: `14 Kč/kWh`, `0,50 Kč/min`.
- **Rated power** display: `cs-CZ` number without trailing zeros + ` kW`: `150 kW`, `7,4 kW`.

## 3. Data model (schema v4)

One versioned JSON document, used both as primary storage and as the **Backup** format.

```ts
type Doc = {
  format: "car-battery-pricing";
  schemaVersion: 4;
  savedAt: string;                          // ISO timestamp of the write
  settings: {
    price: number | null;                   // Price per kWh, CZK incl. VAT, ≤ 2 dp; null until set
    battery: { cap: number; loss: number }; // Battery: kWh 1–200, Charging losses % 0–50; always set
    plans: Record<string, string>;          // Operator → Plan; missing = the default Plan
    priceLists: PriceList[];                // only those the user edited or added
  };
  sessions: Session[];
};

type Session = {
  id: string;                 // crypto.randomUUID()
  date: string;               // "YYYY-MM-DD", day charging started → its month; not in the future
  kwh: number;                // 2 dp
  note: string;
  created: string;            // ISO timestamp
  updated?: string;           // ISO timestamp of the last edit ("upraveno" marker)
} & (
  | ({ kind: "home"; price: number } & (   // price = snapshot of Price per kWh
      | { mode: "pct"; p1: number; p2: number; cap: number; loss: number } // Battery snapshot
      | { mode: "kwh" }                                                     // kwh entered directly
      | { mode: "meter"; start: number; end: number }
    ))
  | {
      kind: "public";
      amount: number;        // CZK, from the Receipt or worked out, ≥ 0, ≤ 2 dp
      place: string;         // Place in the user's words, trimmed; "" = not filled in
      operator: string;      // Operator name as logged (snapshot), trimmed; "" = not filled in
      power: number | null;  // Rated power in kW, 0 < power ≤ 1000, ≤ 1 dp; null = not filled in
      duration: number | null; // Duration in whole seconds, > 0; null = not filled in
      idle: number | null;   // Idle amount, CZK, > 0, ≤ 2 dp; included in amount
      pricing: {             // snapshot of what amount was worked out from; null = the amount was entered
        priceList: string;   // "PRE START"
        band: string;        // "UFC"
        pricePerKwh: number;
        freeMinutes: number;
        feePerMinute: number;
      } | null;
      estimate: boolean;     // an Estimate, not settled yet; true only with pricing
    }
);

type PriceList = {
  operator: string;          // built-in Operator name
  plan: string;
  monthlyFee: number;        // CZK, shown only
  planNote: string;
  validFrom: string | null;  // "YYYY-MM-DD"; null = the Operator gives no date
  validTo: string | null;    // "YYYY-MM-DD", inclusive; null = until further notice
  source: string | null;     // URL; null for the user's own
  bands: {
    name: string;
    current: "AC" | "DC" | null;
    minKw: number | null;    // both inclusive, ≤ 1 dp; null = no limit
    maxKw: number | null;
    pricePerKwh: number;     // CZK incl. VAT
    freeMinutes: number;
    feePerMinute: number;    // 0 = no minute fee
    night?: { from: string; to: string; pricePerKwh: number; feePerMinute: number }; // shown only
  }[];
};
```

Rules:

- No `cars`, no `carId`, no `payments`. A Public Session has no `price` and no `mode`.
- Only Public Sessions have `place` / `operator` / `power` / `duration` / `idle` / `pricing` / `estimate`; Home Sessions don't.
- `place` and `operator` have no length limit (like `note`). Stored as typed (trimmed); never rewritten later.
- **Snapshots**: a **Home Session** stores `price` (and `cap`/`loss` in pct mode) when logged. Changing the Price per kWh or the **Battery** never changes existing Sessions. A Public Session whose amount was worked out stores `pricing`. Changing a **Price list** or the **Plan** never changes existing Sessions.
- **Operator snapshot**: a Public Session keeps the **Operator** name as it was when logged, the same way for built-in and custom (`Jiný`) Operators. If a later app version renames or drops a built-in entry, older Sessions keep the old name. Group membership (Česko / Zahraničí / Vlastní) and usage counts are derived from the names, never stored.
- Suggestions (Places, custom Operators) are derived from the Sessions only; nothing extra is stored.
- **Bundled Price lists** are a JSON file in the source, not part of the document or the Backup. A Price list is identified by Operator, Plan and `validFrom`; one in `settings.priceLists` with the same identity replaces the bundled one, also after an app update.
- Price per kWh is one per supply, at most 2 decimals.
- Empty storage → `settings: { price: null, battery: { cap: 77, loss: 12 }, plans: {}, priceLists: [] }`, no Sessions.
- No automatic pruning. Old data is only deleted by the user (a single Session).
- **First run** = no Sessions.

## 4. Calculations (domain rules)

Home modes:

- **pct** (main and default mode): `kwh = round2((p2 − p1) / 100 × cap × (1 + loss / 100))`, valid only when `0 ≤ p1 < p2 ≤ 100`.
- **kwh** (Odečet): `kwh` entered directly, valid when `> 0`, rounded to 2 dp.
- **meter** (Elektroměr od–do): `kwh = round2(end − start)`, valid only when `end > start ≥ 0`.

Public:

- kWh required, `> 0`, rounded to 2 dp (like Home kwh mode).
- Amount: `≥ 0`, more than 2 decimals rejected (like the price). Required unless it can be worked out ([below](#working-out-the-amount)).
- **Duration** (optional): `34` (minutes), `1:55` (h:mm) or `0:34:10` (h:mm:ss); empty → `null`; anything else, or zero, is invalid.
- **Idle amount** (optional): `> 0`, at most 2 decimals; empty → `null`.
- No upper bounds (reading a Receipt has its own, [below](#reading-a-receipt)). Czech validation messages in the same style as the Home ones.
- **Rated power** (optional): empty → `null`. When filled: a number (decimal comma or dot), `> 0`, `≤ 1000`, at most 1 decimal. Messages:
  - `Výkon musí být číslo, např. 150.`
  - `Výkon musí být větší než 0 a nejvýš 1000 kW.`
  - `Výkon může mít nejvýš 1 desetinné místo.`
  - An invalid Rated power blocks logging / saving like any other invalid field.
- **Place** and **Operator** (optional): trimmed on save; empty after trimming = `""`.

Public Session details (Place, Operator, Rated power):

- **Matching** (one normalisation, used everywhere values from history are compared): two Places, or two custom Operators, are the same when equal ignoring case, diacritics and extra whitespace (leading, trailing, repeated). `"Humpolec, Shell u D1"`, `"humpolec, shell u d1"` and `"Humpolec,  Shell u D1 "` are one Place. No fuzzy / similarity matching (`"Humpolce"` is a separate Place).
- **Custom Operator equal to a built-in one**: when the `Jiný` text equals a built-in Operator ignoring case, diacritics, whitespace **and punctuation** (`"cez"`, `"Eon"`, `"e.on"`), it is saved as the built-in name (`ČEZ`, `E.ON`).
- **Built-in Operator list** (hand-curated in the code, short names, in this fixed order = CZ network size):
  - **Česko**: ČEZ, PRE, E.ON, innogy, Tesla, Teplárny Brno, Lidl, Shell, Ionity, MOL, ORLEN, Chargee
  - **Zahraničí** (shown with countries in the picker): GreenWay (SK, PL), OMV (AT), EnBW (DE)
  - **Vlastní**: the user's own Operators = distinct (by Matching) `operator` values of Sessions that aren't a built-in name, each shown with the spelling of its most recent Session; empty group not shown. A Session whose Operator was dropped from a later built-in list lands here too.
- **Operator order** within each group: Operators the user has used first, by number of Public Sessions with them (ties: most recent Session first, by date then `created`), then the unused ones in the fixed order (Vlastní has only used ones). Groups are never mixed.
- **Place suggestions**: distinct Places (by Matching) from Public Sessions, most used first (ties: most recent first, by date then `created`). Each shows the spelling of its most recent Session. While typing: only Places whose normalised text contains the normalised typed text. At most 3 shown.
- **Prefill from a Place**: tapping a Place chip fills the Place and prefills Operator and Rated power from the most recent Public Session (date, then `created`) with that Place (by Matching). Only empty fields are prefilled; anything already filled in stays. Typing a Place that matches a known one does **not** prefill by itself. Reading a Receipt does ([below](#reading-a-receipt), From history).
- Place never affects the cost. Operator and Rated power only pick the Price list and Price band of an Estimate. None of them is in the **Statement**.

Costs and sums:

- **Session cost**: Home = `kwh × price`, using the stored (2 dp) `kwh`; Public = `amount`, an Estimate too. Never rounded for computing, only for display.
- **Month total** = exact sum of the month's Session costs, Home and Public together; displayed with 2 dp, never rounded before summing. Home and Public sums likewise.
- **Effective price** of a Public Session = `amount / kwh`: display only (2 dp), never stored; not shown when free.
- Rounding: half away from zero, computed so that binary float error can't flip it (e.g. via integer haléře or an epsilon). `round2` likewise.
- A Home Session needs the Price per kWh set; a Public Session doesn't.
- A Session's `date` can't be in the future (both kinds).

### Working out the amount

When the Receipt shows no amount (PRE bills monthly), the amount of a Public Session is worked out from the Operator's **Price list** as an **Estimate**. Guiding rule: **an entered amount always wins, and when in doubt the Estimate errs high.**

- **Price list used**: of the Operator's current Plan, the version with the latest `validFrom` not after the Session's date (`null` = the earliest), unless its `validTo` has passed. None → no Estimate, the amount has to be entered.
- **Default Plans**: PRE START, E.ON Drive, ČEZ Basic, Shell Recharge.
- **Price band**, preselected:
  1. the only one;
  2. else the one whose kW range holds the Rated power. When several fit, AC / DC from the Receipt decides, else up to 43 kW is AC and above it DC;
  3. no Rated power or no fit → none, the user picks one.
  - A band the user picked stays until the Operator, Rated power or date changes.
- **Amount** = `round2(kwh × pricePerKwh + over × feePerMinute + idle)`, where `over = max(0, ceil(Duration in minutes − freeMinutes))`: every started minute counts. 34:10 with 30 free minutes = 5.
- **Without a Duration** there's no Estimate, unless the band has no minute fee.
- **Night rates** (E.ON, PRE NIGHT) are only shown; the Estimate uses the day rate for kWh and minutes.
- The Plan's monthly fee is never part of a cost.
- **Settling** an Estimate: confirming keeps the amount and `pricing`; the invoiced amount replaces it and sets `pricing` and `idle` to `null`. Both set `estimate: false`; the Duration stays. A confirmed Estimate keeps `pricing` and `idle` until its amount changes or it becomes a Home Session.

Bundled Price lists, CZK incl. VAT, own network. Checked against the Operators' own price lists 12/2026 (research [#127](https://github.com/jiricmi/car-battery-pricing/issues/127)); check them again before a release.

| Operator, Plan (CZK/month) | Valid | Price bands | CZK/kWh | Free min | CZK/min |
|---|---|---|---|---|---|
| PRE START (0) | from 2025-12-01 | AC ≤ 49 / DC ≤ 149 / UFC > 149 kW | 9 / 12 / 14 | 180 / 60 / 30 | 1 / 2 / 2 |
| PRE SILVER (0 with PRE energy, else 150) | from 2025-12-01 | same | 8 / 11 / 13 | 180 / 60 / 30 | 0.50 / 1 / 2 |
| PRE GOLD (150) | from 2025-12-01 | same | 7 / 10 / 12 | 180 / 60 / 30 | 0.50 / 1 / 2 |
| PRE NIGHT (300) | from 2025-12-01 | same | 8 / 11 / 13 | 240 / 60 / 30 | 0.50 (AC 22:00–6:00: 0) / 1 / 2 |
| PRE PLATINUM (300) | from 2025-12-01 | same | 7 / 10 / 11 | 240 / 90 / 60 | 0.50 / 1 / 2 |
| E.ON Drive (0) | from 2026-12-01 | AC ≤ 100 / DC ≤ 100 / 101–200 / 201–400 kW | 9.50 / 9.50 / 13 / 16.90 (20:00–8:00: 8 / 8 / 10 / 12) | 480 / 120 / 60 / 30 | 2 (AC and DC ≤ 100 kW 20:00–8:00: 0) |
| ČEZ Basic (0) | 2026-11-01 to 2026-12-31 | ≤ 49 / ≤ 149 / ≥ 150 kW | 9.90 / 12.90 / 15.90 | 480 / 90 / 45 | 2 |
| ČEZ Standard (100) | same | same | 9.90 / 12.40 / 12.40 | same | 2 |
| ČEZ Premium (300) | same | same | 9.90 / 11.40 / 11.40 | same | 2 |
| ČEZ Basic (0) | from 2027-01-01 | < 49 / < 149 / ≥ 149 kW | 11 / 14 / 17 | 480 / 90 / 45 | 2 |
| ČEZ Standard (100) | same | same | 11 / 13.50 / 13.50 | same | 2 |
| ČEZ Premium (300) | same | same | 11 / 12.50 / 12.50 | same | 2 |
| Shell Recharge (0) | no date given | DC | 15 | – | none stated |

### Reading a Receipt

Fills in a Public Session from a **Receipt** (screenshot, photo or PDF). Guiding rule: **an empty field beats a wrong one.** Nothing is logged until the user checks the values and taps `Zapsat nabíjení`; the Receipt isn't stored. The rules are tuned for PRE, E.ON and FordPass; on other Receipts they run too and leave empty what they don't recognise.

Input: the recognised lines with their boxes, today, and the document's Public Sessions. Output per field: a value and where it came from (Receipt or history), or the reason it's empty.

General:

- Lines are grouped into rows by position. A value's label is its own line, else the nearest text to the left in the row, else the text right above.
- Keywords are compared ignoring case and diacritics; words of 6+ letters allow one wrong letter. (Matching of Places and Operators stays exact.)
- Values with equal evidence that differ leave the field empty.
- **Several Sessions** (two or more rows with both a date and kWh): nothing is filled in.

**kWh**:

- A number followed by `kWh` or `Wh` (÷ 1000), or next to a kWh label. `kW`, prices per kWh, averages and a car's consumption (`18,5 kWh/100 km`) don't count.
- Over 200 kWh, or stray digit groups (`3096 kWh`, `30 96 kWh`): a lost decimal point, ignored. Another value no better labelled doesn't replace it, unless it has the same digits: the field stays empty.
- Look-alike letters inside a decimal number are fixed (`27.6S` → 27,65).

**Amount**:

- Only in Kč / CZK, including misread `K¢`, `Kc`. 0 is a value (free charging).
- `celkem`, `zaplaceno`, `k úhradě`, `účtováno`… add weight; `bez DPH`, `základ`, a VAT-only line, `blokace`, `uvolněno`… take it away. The sum of two other amounts (base + VAT) is the total. Under 2 or over 30 Kč/kWh loses weight.
- Under 1 or over 60 Kč/kWh (0 Kč aside), over 6000 Kč, or an unusual price per kWh other than the one shown: misread, never the amount, and a worse labelled amount doesn't replace it.
- A price per something (`Kč/kWh`, `Kč s DPH/kWh`, `Kč/min`, or a label such as `Cena/kWh`) is never the amount.
- When the Receipt shows a price per kWh, the kWh and amount that fit it win.

**Date**:

- Formats: `d.m.yyyy`, `d.m.yy`, `yyyy-mm-dd`, `yyyy/mm/dd`, `d/m/yyyy`, Czech and English month names in either order (`prosince 21, 2026`).
- Start of charging beats the end, issue and due dates. Of two neighbouring days the earlier one wins. Dates further apart with equal evidence leave it empty. Future dates are ignored.
- A due date or a validity (`splatnost`, `platnost`) never fills the date, not even alone; a lone issue date does.
- A time or a number after a day and month isn't a year (`21.12. 11.45`, `21.12. 19,24 kWh`).

**Operator**, the first that applies, otherwise empty:

1. A known **EVSE ID** prefix: country, operator ID, then `E`, with separators `* • · + × # - . ' "`, a space or nothing, and O/0, I/1, S/5, Z/2, B/8 treated as equal. The rest of the ID is never parsed.
2. A built-in name at the **start** of the station name (`E.ON Kaufland…`). `Humpolec, Shell u D1` sets none.

EVSE operator IDs, bundled next to the built-in Operator list (source, the ŘSD register, in a code comment):

| Operator | IDs |
|---|---|
| ČEZ | `CZ CEZ` |
| PRE | `CZ PRE` |
| E.ON | `CZ UFC`, `CZ EON`, `DE UFC` |
| innogy | `CZ INN` |
| Tesla | `CZ TSL`, `PL TSL` |
| Teplárny Brno | `CZ TBR` |
| Lidl | `CZ LDL` |
| Shell | `CZ TNM`, `SK TNM`, `DE TNM` |
| Ionity | `CZ IOY`, `SK IOY`, `PL IOY`, `DE IOY`, `DE ION` |
| MOL | `CZ MOL` |
| ORLEN | `CZ ORL` |
| Chargee | `CZ 777` |
| GreenWay | `SK GWP`, `SK GWN`, `PL GWP`, `PL GWN`, `PL 7R5`, `CZ GWP` |
| EnBW | `DE EBW` |
| OMV | none known |

**Place**, the first that applies, otherwise empty:

1. a line equal to an earlier Place by Matching;
2. the text next to a station label (`Stanice`, `Místo`, `Lokalita`…);
3. a line starting with a built-in Operator name and more than the brand or a company name;
4. the line just above the EVSE ID.

A name wrapped onto the next line is joined, and a single misread character in front of it (an icon) is dropped. When the result equals an earlier Place by Matching, the earlier spelling is used.

Never a Place: another label (`EVSE ID`, `Číslo nabíječky`), what follows a longer label (`Místo plnění`, `Station ID`), a company, a country alone, a brand with only its own products (`Shell Card`).

**Rated power**: only kW with a connector type, AC / DC or a `Výkon stanice` label (`Typ 2 · AC · 22 kW`). Average (`Ø` too), peak and `Max. výkon` never count, nor any other `výkon` (`Nabíjecí výkon DC 48 kW` may be measured). Different values leave it empty.

**AC or DC**: when the Receipt shows it, used only to pick the Price band; not stored. Only in a line about the charger (alone, with kW, a connector, `Nabíjení`, `Výkon`…), never the car's. Both on the Receipt = neither.

**Duration**:

- The value of a line labelled `Doba` or `Trvání`: `02:36:10`, `01:55:00`, `50 min`. `O` and `0` are treated as equal (`O2:36:10`).
- The label may only have words for the whole Session (`Celková doba nabíjení`, `Duration`); `Průměrná doba`, `Doba zdarma`, `Max. doba` don't count. The value may also be right above its label (FordPass).
- `1 h 02 m` is read too. `38:12` isn't (hours or minutes?), nor anything over 24 hours (a misread digit): the field stays empty.
- Without one, the end minus the start of charging, when both have a date and time.
- Missing, unclear or contradictory → empty. A labelled value more than a minute off the end minus the start is contradictory, and so is any with a start and end that contradict each other (the end first, several differing ones, over 24 hours apart). A date or time that just isn't there doesn't matter.

**From history**: when the Place in the form equals an earlier one by Matching, an Operator and Rated power still empty are filled as after tapping a Place chip (Prefill from a Place, above).

## 5. Screens and navigation

Bottom tab bar: **`Zápis | Ceníky | Měsíce | Nastavení`**. App opens on **Zápis**. The tab bar is hidden on full-screen pages (month detail, Session editor, Operator's page and its Price list editor), which have a back arrow and, for their main actions, a **dock** pinned to the bottom. It is also hidden while the keyboard is open in Zápis ([below](#keyboard-open)).

**Android back button**: editor/detail → one level up, unsaved changes discarded (= Zrušit); another tab → Zápis; on Zápis → exits the app. During the charging intro it only ends the intro ([§5.6](#56-launcher-icon-and-start)).

### 5.1 Zápis

Top to bottom:

1. The title and `Tento měsíc: 105,26 kWh · 1 251,24 Kč` (current month's kWh and Month total only, 2 dp); on the first run the `Máte zálohu?` panel under it.
2. **Pinned**, on top while the form scrolls: the **Doma / Veřejně** switch and the [display](#display).
3. The form of the selected kind.
4. `Zapsat nabíjení` at the end of the form, disabled until the input is valid.

- Forms:
  - **Doma**: mode switch **Procenta baterie** (default) / **Odečet** / **Elektroměr od–do**, the mode's inputs (large), Datum (default today), Poznámka.
    - In pct mode a quiet line at the end: `Baterie 77 kWh, ztráty 12 % · Změnit` ("Změnit" → Nastavení).
  - **Veřejně**: the Receipt block ([Filling in from a Receipt](#filling-in-from-a-receipt)), Datum (default today), three optional inputs (Místo, Provozovatel, Výkon stanice), `Nabito (kWh)` and `Doba` side by side, the Price bands and the Idle amount ([Estimate from a Price list](#estimate-from-a-price-list)), `Zaplaceno (Kč)` with the hint `0 = zdarma`, Poznámka:
    - **`Místo (nepovinné)`**: a text field, placeholder `např. Humpolec, Shell u D1`. Under it up to 3 Place chips, wrapping ([§4](#4-calculations-domain-rules) Place suggestions): with nothing typed the 3 most used, while typing the matching ones. Tapping a chip fills the Place and prefills ([§4](#4-calculations-domain-rules)).
    - **`Provozovatel`**: chips, one tap selects, tapping the selected chip again clears it. A selected chip is scrolled into view.
      - Collapsed: one row scrolling sideways, the first 6 of **Česko** (in [§4](#4-calculations-domain-rules) order) and last a chip **`Další… (N)`**, N = number of hidden options (rest of Česko + Vlastní + Zahraničí + Jiný…).
      - Expanded: groups of wrapping chips, all of **Česko**, then **Vlastní** (only when non-empty), **Zahraničí** (labels with countries, e.g. `GreenWay (SK, PL)`), and **`＋ Jiný…`**, each group with a small title. Group order on screen is Česko → Vlastní → Zahraničí → Jiný….
      - `＋ Jiný…` shows a text field, placeholder `název provozovatele`; its text is the Operator.
      - When the selected Operator isn't among the 6 visible when collapsed (e.g. prefilled EnBW, or a custom one), the list shows expanded.
    - **`Výkon stanice`**: one row of quick-pick chips scrolling sideways, `22 kW`, `50 kW`, `75 kW`, `150 kW`, `350 kW` and `jiný`; `jiný` shows a kW number field (placeholder `např. 150`, decimal keyboard). Tapping a selected chip again clears it. `jiný` with an empty field = not filled in.
- Switching kind keeps date and note; each kind's inputs (Place, Operator, Rated power, Duration and Idle amount included) survive switching back and forth; no kWh prefill between kinds.
- After logging: stay on Zápis, inputs cleared (Place, Operator, Rated power, Duration and Idle amount too; `Další…` collapses; the Receipt notes disappear), date back to today, **kind and Home mode kept** for the app run (a fresh app start opens on Doma + Procenta baterie). No undo; corrections go through Měsíce. Toasts:
  - `Zapsáno doma: 51,74 kWh · 208,51 Kč`
  - `Zapsáno veřejně: 51,74 kWh · 494,95 Kč`; free: `Zapsáno veřejně: 20,00 kWh · zdarma`; an Estimate: `Zapsáno veřejně: 38,40 kWh · ≈ 545,60 Kč (odhad)`
- **First run**: a panel shown while the stored data is readable and there are no Sessions; gone after the first Session or a restore.
  - Title `Máte zálohu?`, text: `Pokud jste aplikaci už používali, vyberte složku se zálohami (např. na Disku Google nebo Dokumenty/Nabijeni). Data se z ní obnoví a zálohy se budou dál ukládat tam.`
  - **`Vybrat složku pro zálohy`** (primary) runs the pick flow ([§6](#6-backup-and-import)); its panel opens inside this one.
  - `Obnovit ze souboru`: file picker → import preview ([§6](#6-backup-and-import)).

#### Display

The live result, filled with the kind's colour: the amount, a line under it and a cell bar ([components](visual-language.md#components)).

- Amount and line:
  - Home: `208,51 Kč`, `51,74 kWh · 4,03 Kč/kWh`
  - Public: `494,95 Kč`, `51,74 kWh · 9,57 Kč/kWh`; free: `zdarma`, `20,00 kWh`
  - an Estimate: `≈ 545,60 Kč` with the mark `odhad`. Operator, Rated power and Duration change the display and the button only through an Estimate; Place never does.
- Invalid or incomplete: `–,– Kč`, and what's wrong or missing in place of the line (the validation messages of [§4](#4-calculations-domain-rules)).
- **Price not set**:
  - Doma: `Nejdřív nastavte cenu za kWh` and a button `Nastavit cenu` to Nastavení; `Zapsat nabíjení` is disabled.
  - Veřejně: no hint, logging works.
- Cell bar:
  - Doma in pct mode: the battery before → after, with both percentages under it.
  - Veřejně with a Duration and a Price band with a minute fee: the free minutes used and the minutes over, `30 min zdarma` / `4 min navíc` under it. It ends with the free minutes, or with the last started minute over; a band without free minutes has only `4 min navíc`. It doesn't wait for the kWh. An entered amount has no bar.
  - Otherwise there's no bar.

#### Keyboard open

In Zápis and in the Session editor:

- The tab bar hides and the pinned display is one line (amount and kWh), without the switch and the bar; what's wrong or missing stays readable in it. In the editor's dock only the error line and `Uložit` stay.
- The focused field is scrolled between the display and the keyboard, never under them.
- All of it returns when the keyboard closes, also with the back button, which leaves the focus in the field.
- Known from the height of the page, not from the focus: the activity is `adjustResize` and Capacitor's `SystemBars` pads the window by the keyboard, so the WebView shrinks (`src/app/keyboard.ts`).

#### Estimate from a Price list

On Veřejně, once the Operator has a Price list valid on the date ([§4](#working-out-the-amount)). Prototype variant C, with Rated power kept in the form.

- **Cards**, one per Price band, under `Pásmo: ceník PRE START, platí od 1. 12. 2025`. One tap selects. Each shows:
  - its name and the resulting amount on one line (`≈ 545,60 Kč`, `–` until known);
  - below, its terms: `14 Kč/kWh · 30 min zdarma, pak 2 Kč/min`; without a minute fee `15 Kč/kWh · poplatek za minuty neuvádí`;
  - over the free minutes also `z toho 4 min navíc = 8,00 Kč`.
- **No Duration yet**: `Zadejte dobu: po 30 min se platí 2 Kč/min.` and a chip `do 30 min (zdarma)` that fills in the free minutes. Neither for a band without a minute fee.
- **What's missing** (Duration, Price band, Price list) is said in the display. Under the cards it shows only while the display says something else, e.g. that the kWh are missing.
- **`＋ Přidat prostoj (Kč)`** opens `Prostoj (Kč, nepovinné)`. Hints: PRE counts standing in its duration already, so only what the invoice adds on top; ČEZ charges 2 Kč/min from the 11th minute after charging ends. Not shown while an amount is entered or without a Price list.
- **`Zaplaceno (Kč)`** may stay empty when there is an Estimate. An amount typed or read from a Receipt wins: no card is selected and the Session isn't an Estimate. Tapping a card clears it.
- **No Price list**: `Ceník Ionity nemám. Zadejte částku.`; none valid on the date: `Pro 1. 10. 2026 ceník ČEZ nemám. Zadejte částku.`

#### Filling in from a Receipt

Only on Veřejně in Zápis, not in the Session editor. Values are read by the rules in [§4](#reading-a-receipt).

- On top of the form, `Vyplnit z dokladu:` and two buttons side by side: **`Snímek nebo fotka`** (`accept="image/*"`) and **`PDF`** (`accept="application/pdf"`).
- **ML Kit note** under them, collapsed: `Text čte Google ML Kit v telefonu`. Expanded: `Text čte Google ML Kit přímo v telefonu, doklad se nikam neodesílá. Služby Google Play při tom Googlu posílají anonymní statistiky použití.`
- **While reading**: `Čtu doklad…`, a running cell bar and `Zrušit` in place of the buttons. Cancelling changes nothing in the form; a result that arrives later is dropped. Switching to Doma doesn't cancel; the values go into the Veřejně inputs.
- **After reading**: `Zkontrolujte hodnoty podle dokladu.` above the buttons, and a note with an icon under each field ([icons](visual-language.md#icons)). The wording of the "not on the Receipt" and "unclear" notes for the other fields is up to the implementation.

  | Case | Text |
  |---|---|
  | From the Receipt (Doba too) | `Z dokladu` |
  | From history | `Podle posledního nabíjení na tomto místě` |
  | The user typed something else | `Na dokladu je 409,47 Kč.` + `Použít` |
  | Not on the Receipt | `Částka na dokladu není.`, and likewise for the other fields |
  | Unclear | `Na dokladu je víc různých hodnot kWh.`, and likewise; `Doba na dokladu není jednoznačná.` |
  | Amount in another currency | `Částka na dokladu není v Kč.` |
  | Station not recognised | `Název stanice se nepodařilo poznat.` |
  | Date in the future | `Datum na dokladu je v budoucnosti.` |
  | kWh, Duration or amount with digits that can't be trusted | `Hodnotu kWh se nepodařilo spolehlivě přečíst.`, `Dobu se…`, `Částku se nepodařilo spolehlivě přečíst.` |

  - A note disappears once the user edits its field, and all of them after logging.
  - kWh goes into the form rounded to 2 dp (`18,9610` → `18,96`). A Rated power that isn't a quick pick selects `jiný` with the value.
- **Typed values are kept**; `Použít` takes the Receipt's. A date still on today, or on the day the form was started, counts as not typed.
- **Editing the Place** to one that doesn't match clears the Operator and Rated power filled in from history and not edited since, with their notes; typing a Place still never prefills.
- **A second Receipt** first clears every value filled in by the previous one and not edited since, including those the new Receipt doesn't have. Typed and edited values stay. AC / DC is always the last Receipt's; editing the Operator or Rated power keeps it, as it may decide the band for a typed one.
- **Failures**: an error line above the buttons (`role="alert"`), which stay. The form isn't changed:

  | Failure | Text |
  |---|---|
  | Nothing recognised (no kWh, amount or date; an Operator or Place alone isn't enough) | `Na obrázku se nepodařilo přečíst žádné údaje o nabíjení. Zkuste ostřejší snímek, nebo je vyplňte ručně.` |
  | Several Sessions | `Na dokladu je víc nabíjení. Zapište je po jednom, třeba ze snímku detailu v aplikaci.` |
  | `password` | `PDF je chráněný heslem. Pořiďte snímek obrazovky otevřeného dokladu a vyberte ten.` |
  | `unreadable` | `Soubor se nepodařilo otevřít. Vyberte obrázek nebo PDF.` |

### 5.2 Měsíce

- On top the **current month**, with a thick line under it:
  - `<Měsíc RRRR> · tento měsíc`, Month total Kč large, total kWh under it.
  - A cell bar with the Home / Public split (proportion by Kč).
  - **Doma** and **Veřejně** side by side, each with its icon, amount and kWh.
  - Tap → month detail.
  - Empty current month: `0,00 Kč`, `0,00 kWh`, unlit cells, `Zatím žádné nabíjení.` instead of the two blocks. When the month ends it moves among the tiles.
- Below, other months with Sessions as tiles in two columns, newest first: month name, Month total, total kWh, cell bar, one line each for Doma and Veřejně with the amount only (no kWh, no icon). A month with only one kind still shows both (`0,00 Kč`). Tap → month detail.
- No statuses, no Payment actions.
- **Month detail** (full screen, back arrow):
  - The same summary as the current month, titled `Celkem`. Estimates count in like any other amount, without a mark.
  - One chronological list of the month's Sessions (date, then `created`), each row with a square in the kind's colour with its icon.
    - Date line: the date and ` · doma` / ` · veřejně`, then the marks `upraveno` (if `updated`) and `odhad`. Cost on the right (`zdarma` for 0, `≈` before an Estimate).
    - The Place (bold) on its own line, when filled in.
    - Detail line:
      - Home pct: `20 → 80 % · 51,74 kWh · 4,03 Kč/kWh`
      - Home meter: `1250,5 → 1268,9 · 18,40 kWh · 4,03 Kč/kWh`
      - Home kwh: `51,74 kWh · 4,03 Kč/kWh`
      - Public: `38,40 kWh · 9,50 Kč/kWh · Shell · 150 kW`; empty parts are left out (no Kč/kWh when free, no Operator / Rated power when not filled in). The Operator shows as stored, without countries. The kind is not repeated here (it is in the date line).
    - Note.
    - Tap → Session editor.
  - `Vyúčtování`: full-width primary button in the dock; shares the **Statement** CSV ([§7](#7-statement-csv)). Hidden when the month has no Sessions.

### 5.3 Session editor (full screen)

- Header: back arrow (= Zrušit, discards changes) and `Nabíjení`. `Uložit` is in the dock.
- **Pinned** as in Zápis: the **Doma / Veřejně** switch and the [display](#display) with the new amount and kWh. Under them the cost before the edit:
  - `předtím 208,51 Kč`; after a kind change `předtím Doma 208,51 Kč`; for an Estimate `předtím ≈ 545,60 Kč`;
  - `beze změny` when the cost stays the same.
- The form of the selected kind as in Zápis (shared, same order of fields), without the Receipt block and the Battery line. With the keyboard open it behaves [as in Zápis](#keyboard-open).
  - Public: the inputs are filled from the Session.
    - A Session's Operator not in the built-in list shows as selected in Vlastní (list expanded). A stored Rated power equal to a quick pick shows that chip; any other shows `jiný` with the value.
    - Suggestions and usage counts include all Sessions (the edited one included, with its stored values).
  - Public, an **Estimate**: a panel under the Price bands, and `Částka z faktury (Kč)` in place of `Zaplaceno (Kč)`
    - The panel has the calculation `38,40 kWh × 14 Kč + 4 min × 2 Kč = 545,60 Kč`, its source (the Price list and Price band) and `Odhad sedí`.
    - `Prostoj (Kč, nepovinné)` follows the panel.
    - `Částka z faktury (Kč)` replaces the Estimate on save.
    - **`Odhad sedí`** confirms the Estimate on `Uložit`. It is a toggle, inverted when on: it clears an amount typed in `Částka z faktury (Kč)`, and is off again once anything the amount comes from changes.
    - Changing the kWh, Duration or Idle amount recalculates from the stored `pricing`. Changing the Operator, Rated power or date takes the Price list valid on that date and selects the band again, as in Zápis; with no fit none is selected and the user taps one. Picking another band takes the Price list valid on the date too.
    - The band cards are the same as in Zápis. When the valid Price list no longer has the terms in `pricing`, the Estimate's band shows them marked `podle zápisu`. The title names the valid Price list, as the other cards carry its terms; without one it is `Pásmo: ceník PRE START, podle zápisu`.
  - Public, a confirmed Estimate looks like an entered amount. It keeps `pricing` and `idle` until the user changes the amount, which sets both to `null`. Changing anything else never recalculates the amount.
- Section `Platilo při zápisu`: price per kWh; in pct mode also capacity and losses. Home only, always visible and editable. Not filled from current Nastavení except by the prefill rules below.
- Prefill rules (the notes are hints under their fields):
  - **Home → Public**: kWh prefilled from the Home calculation with the hint `Převzato z výpočtu Doma, zkontrolujte podle dokladu.`; amount empty (0 allowed) and required unless there is an Estimate, as in Zápis.
  - **Public → Home**: mode Odečet with the Public kWh; price from current Nastavení (and cap/loss from the Battery when switched to pct), with the note `Cena převzata z Nastavení` / `Cena, kapacita a ztráty převzaty z Nastavení`.
  - A Home Session switched to pct without a cap/loss snapshot takes them from the Battery: `Kapacita a ztráty převzaty z Nastavení`. The values stay editable.
  - Switching back within the same edit restores the earlier values.
  - Place, Operator, Rated power, Duration, Idle amount and the Estimate, like the Public amount: **Public → Home** keeps them in the editor draft (switching back within the same edit restores them; saved as Home they are dropped); **Home → Public** starts them empty (no prefill from anywhere).
- Changing only Place / Operator / Rated power / Duration, or confirming an Estimate, is a change: Uložit enabled, `updated` set on save. The display, the dock and the save toast show cost only, so unless an Estimate is recalculated they behave as for any cost-neutral edit.
- `Smazat nabíjení` at the end of the form: two-step.
- **Dock**, live while typing: the effect on each touched month, or the error line while the input is invalid; under it `Uložit`, disabled while the input is invalid.
  - Per month its name, then a line per sum that changes (Doma, Veřejně), always Celkem: `Prosinec 2026`, `Doma 600,00 → 391,49 Kč`, `Veřejně 364,80 → 859,75 Kč`, `Celkem 964,80 → 1 251,24 Kč`.
  - A date move to another month shows both months (old month first).
- After saving: sets `updated`, returns to the month detail, toast `Uloženo · Prosinec 2026: Celkem 964,80 → 1 251,24 Kč` (month move: both months, comma separated).

### 5.4 Auta

Removed in v2 (tab, list, Car editor, delete rules). The Battery lives in Nastavení ([§5.5](#55-nastavení)).

### 5.5 Nastavení

Three sections, **Nabíjení doma**, **Ceníky veřejného nabíjení** and **Záloha**, then the footer.

- **Nabíjení doma**:
  - `Cena za kWh` (Kč, včetně DPH), a large field, with the hint `Kolik platíte za 1 kWh v nízkém tarifu, včetně distribuce, poplatků a DPH. Stálé měsíční platby (jistič) nepočítejte.`
  - A group `Baterie (jen pro zápis v procentech)` with `Kapacita baterie (kWh)` and `Ztráty při nabíjení (%)` side by side.
  - One shared **Uložit**, one note at the bottom: `Změna se týká jen nových nabíjení, zapsaná se nepřepočítají.`
- Validation: price > 0 and ≤ 2 dp, capacity 1–200, losses 0–50, decimal comma accepted. Uložit disabled while invalid, error line above it (a plain hint until something is typed, so the first run doesn't open on an error); every invalid field is marked, not only the one in the error. A valid price is required even when only the Battery changes.
- Toast lists what changed: `Uloženo: cena 4,03 → 4,20 Kč/kWh, ztráty 12 → 10 %`; `Beze změny` when nothing changed.
- **Ceníky veřejného nabíjení**:
  - One row with a chevron per Operator with a Price list: Operator and Plan, prices per kWh, validity, and an upcoming one (`Nový ceník od 1. 1. 2027`). Hint: `Ceníky jsou součástí appky a obnoví se s její novou verzí. Použije se ten, který platil v den nabíjení.`
  - Tap → the **Operator's page** (full screen, back arrow):
    - `Váš tarif`: the Plans as chips, when there are more, each with its monthly fee (`GOLD · 150 Kč/měs.`), then the picked Plan's note and `V Zápisu se počítá s tímto tarifem. Měsíční poplatek se do ceny nabíjení nezapočítává.`
    - The Plan's Price lists, newest first, each a section: its validity as the title, the tag `platí teď` / `bude platit` / `už neplatí`, a row per Price band with its terms, the price on the right. Night rates (`V noci 20:00–08:00: 10 Kč/kWh, 2 Kč/min`) with the note `Odhad počítá s denní sazbou.` The user's are tagged `upraveno` (an edited bundled one) or `vlastní` (an added one).
    - Under each Price list `Upravit`, and `Vrátit původní` or `Smazat` where they apply; `＋ Nový ceník od…` last.
    - **`Upravit`** (full screen): a heading per Price band with three fields side by side (price per kWh, free minutes, fee per minute), `Uložit` in the dock. Note: `Změna neovlivní už zapsaná nabíjení.` Validation: price > 0, fee ≥ 0, both ≤ 2 dp, free minutes a whole number ≥ 0; Uložit disabled while invalid, the error names the band and shows in the dock, every invalid field is marked.
    - **`Vrátit původní`** on `upraveno`; two-step **`Smazat`** on `vlastní`.
    - **`＋ Nový ceník od…`**: a copy of the newest one with a new start, which must be later than the newest one's. The previous one ends the day before (or on its own `validTo` when earlier). Prefilled with tomorrow, or the first day it can start on.
- **Záloha**, top to bottom:
  1. **Status**, as label and value: `Poslední záloha`, `22. 12. 2026 14:05` (`Zatím žádná automatická záloha.` before the first). When the last attempt failed, or the picked folder was found unavailable (also by the check at app start), a **warning panel** shows in its place (below).
  2. **Folder**, as label and value: `Složka pro zálohy`, `<name> (<where>)`.
     - `Dokumenty/Nabijeni (v telefonu)` for the default folder.
     - `<name> (v telefonu)` for a picked folder on the phone, `<name> (<provider label>)` otherwise, e.g. `Nabito zálohy (Disk Google)`. The name alone when the provider is unknown.
  3. **Hint**, the only nudge to opt in:
     - Default folder, or a picked folder on the phone: `Po každé změně se data uloží jen do tohoto telefonu (<folder>). Při ztrátě nebo výměně telefonu by se ztratila; vyberte složku na Disku Google nebo jinde mimo telefon. Vytvořte pro zálohy vlastní podsložku.`
     - Picked folder elsewhere: `Po každé změně se data uloží do této složky. Nahrání mimo telefon zajišťuje aplikace <provider label>.` (without the second sentence when the provider is unknown).
  4. **Actions**, under each other:
     - `Vybrat složku pro zálohy` (primary) on the default folder, `Změnit složku` on a picked one. Both run the pick flow ([§6](#6-backup-and-import)).
     - Then "Sdílet zálohu" and "Obnovit ze zálohy".
     - In the two failing states that need a pick, the pick button sits in the warning panel instead.
  5. The **pick flow's panel** ([§6](#6-backup-and-import)) opens inside the section.
- **Warning panel** (in place of the status, `role="alert"`). `<when>` is the failed attempt's time, `<last>` the last success, or `Zatím žádná záloha se nepovedla.`:

  | State | Text | Button |
  |---|---|---|
  | Default folder, write failed (incl. files from an earlier install) | **Zálohu se nedaří uložit (<when>).** Do složky Dokumenty/Nabijeni nejde zapisovat, nejspíš kvůli souborům z dřívější instalace. Vyberte složku pro zálohy (může to být i Dokumenty/Nabijeni). Data v aplikaci jsou uložená. | `Vybrat složku pro zálohy` |
  | Picked folder, **unavailable** | **Složka pro zálohy není dostupná.** Aplikace už nemá přístup ke složce <name> (<where>). Poslední záloha: <last>. Data v aplikaci jsou uložená. | `Vybrat složku znovu` |
  | Picked folder, **write failed** | **Poslední záloha se nepovedla (<when>).** Zkusí se znovu při další změně. Poslední záloha: <last>. Data v aplikaci jsou uložená. | none |
- **Footer** below the sections (small, muted, centered), two lines:
  - `Nabito · verze 1.1 (2)`: `versionName` and `versionCode` of the installed APK, read at runtime; `Nabito · vývojová verze` in the browser.
  - `Vytvořil jiricmi`.

### 5.6 Launcher icon and start

- **Icon**: one bold N whose diagonal has the kink of a lightning bolt, scaled to 0.86 on the 108 × 108 canvas. Black `#04170a` on green `#52cf72`, the same in light and dark. The themed (monochrome) icon is the same shape.
- **System splash**: only the app's background colour, light or dark, with an empty icon.
- **Charging intro**, 1.95 s, in the app over the already drawn Zápis: two lights trace N, it fills from the bottom with 0 → 100 % under it, then grows into the green display.
- It plays when **all** of these hold, otherwise the app shows at once:
  - a cold start (the page loads; not a switch of screens or a return from the background);
  - it hasn't played yet on this calendar day (local time);
  - the app starts on Zápis / Home;
  - the stored data is readable and it isn't the **first run**;
  - animations aren't turned off in the system (`prefers-reduced-motion`).
- A tap anywhere, or the back button, ends it at once and does nothing else.
- The day it last played is kept in Preferences next to the Backup status, never in the document or a Backup. If it can't be read or written, the app starts without the intro.
- Whether it plays is a pure function in `src/core/`; drawing it isn't.

### 5.7 Ceníky

For a user standing at a charger: what 1 kWh costs here and how long the car can stay for free. Only shows the **Price lists** already in the app; nothing is logged or stored. Editing them and picking the **Plan** stay in Nastavení.

- **Operator** chips, only those with a Price list, in the order of the Operator picker ([§4](#4-calculations-domain-rules)). The first is preselected; the user's pick is kept while the app runs, never stored.
- ČEZ only: `Po dobití odjeďte do 10 min, pak 2 Kč/min, i když minuty zdarma ještě běží.` A text in the code, not part of the Price list.
- A block per **Price band** of the Price list of the current Plan valid today:
  - its name and the price valid now, `9,50 Kč/kWh`;
  - when the price changes during the day: `od 20:00 8 Kč/kWh`, at night `noční sazba, od zítra 8:00 9,50 Kč/kWh`;
  - `Zdarma do 17:00` and `3 h, pak 1 Kč/min`; without a minute fee `Poplatek za minuty neuvádí.`; without free minutes `Od začátku 2 Kč/min.`
- None valid today: `Dnes žádný ceník neplatí.` instead of the blocks.
- An upcoming Price list: `Od 1. 1. 2027 nový ceník: 11 / 14 / 17 Kč/kWh`.
- A row `Tarif START`, `Změnit tarif nebo upravit ceník` opens the Operator's page ([§5.5](#55-nastavení)); back returns to Ceníky.
- It follows the clock: updated when the minute changes, also after a return from the background.

Rules:

- The night rate applies from its start (inclusive) to its end (exclusive). Estimates keep the day rate.
- **Free until** is the first moment a minute would be charged if charging started now: now + the free minutes, or the end of the night when there's no minute fee then. The fee shown is the one valid at that moment.
- Free minutes run at night too. E.ON contradicts itself on that ([#127](https://github.com/jiricmi/car-battery-pricing/issues/127)); this gives the earlier time.
- The next day is `zítra 8:00`, a later one has its date. A length under 2 hours is in minutes (`90 min`), else `3 h`, `7 h 30 min`.

## 6. Backup and import

- **Primary storage**: `@capacitor/preferences`, one key holding the whole `Doc` as JSON. Read whole, write whole on every change, every read/write in `try/catch`. The app works with empty or unreadable storage (unreadable → red error banner on top of every screen, its panels opening inside it, and no automatic overwrite until the user restores or confirms starting empty).
- **Not** WebView `localStorage`/IndexedDB (transient per Capacitor) and not SQLite.
- **Migrations**: on every load (storage and import) run the chain v1 → v2 → … → current.
  - A higher `schemaVersion` than the app knows → rejected: "Záloha je z novější verze aplikace".
  - Wrong `format` or invalid JSON → rejected.
  - No import of the original brief's `settings/session/paid` format.
- **Migration v1 → v2** (`MIGRATIONS[1]`, [ADR 0004](adr/0004-cost-overview-only-v2-drops-payments.md)):
  - Battery = `cap`/`loss` of the Car of the most recently `created` Session, else of the first Car.
  - Every Session gets `kind: "home"` and loses `carId`; nothing is recalculated.
  - `cars` and `payments` dropped. No warning anywhere (neither on the first v2 launch nor in the import preview).
  - A malformed v1 document is left to validation → `invalid-data`.
- **Migration v2 → v3** (`MIGRATIONS[2]`; no ADR, follows the migration convention above):
  - Every Public Session gets `place: ""`, `operator: ""`, `power: null`; Home Sessions unchanged; nothing else changes.
  - A malformed v2 document is left to validation → `invalid-data`.
  - Validation checks only the types of the new fields (no range check on load, like `amount`); stray `place` / `operator` / `power` on a Home Session are dropped.
  - Compatibility: the new app migrates v1 / v2 storage and Backups; an older app refuses a v3 Backup with `Záloha je z novější verze aplikace` (no silent loss of the new fields).
- **Migration v3 → v4** (`MIGRATIONS[3]`, `CURRENT_SCHEMA_VERSION` = 4; no ADR):
  - Every Public Session gets `duration: null`, `idle: null`, `pricing: null`, `estimate: false`; settings get `plans: {}` and `priceLists: []`. Nothing else changes, costs included.
  - Validation checks the types of the new fields, as for v3; stray ones on a Home Session are dropped. A malformed v3 document → `invalid-data`.
  - Compatibility as for v3: an older app refuses a v4 Backup.
- **Backup folder**: one folder the automatic Backup is written to.
  - Until the user picks one, it is the default `Documents/Nabijeni` ([§11](#11-identity)), written through `Filesystem` (`Directory.Documents`).
  - After a pick, **only** the picked folder is written (through the plugin's tree grant, [§1](#1-platform-and-toolchain)). Nothing goes to `Documents/Nabijeni` any more and there is no fallback to it.
  - The picked folder (tree URI, display name, where) lives in Preferences next to the Backup status, never in the document. Reinstall wipes it with the grant (`allowBackup="false"`), so the app starts on the default folder. Device-to-device transfer copies Preferences but not the grant, so on the new phone the folder is **unavailable**.
- **Files** (directly in the Backup folder, no app subfolder):
  - `zaloha.json` (overwritten) and `zaloha-YYYY-MM.json` (current calendar month, last state of the month, never pruned), written after every change.
  - `zaloha-pred-importem-YYYY-MM-DD-HHmmss.json` before a restore or "Začít s prázdnými daty".
    - Written to the current Backup folder; during the pick flow, to the folder being picked.
    - **Skipped when there's nothing to lose**: the current document equals the default document (compared without `savedAt`).
- **Automatic Backup**: after every successful change, write both files to the Backup folder. A failed write doesn't block the change.
  - Status in Preferences, not in the document: last success, failed-at, and for a picked folder the failure kind.
  - After a failed write to a picked folder, `check(uri)` tells the two kinds apart:
    - **unavailable**: grant missing or revoked, folder deleted, provider uninstalled or signed out, device-to-device transfer. Only a new pick fixes it.
    - **write failed**: the folder looks fine, so the error is likely transient.
  - On every failure: toast `Zálohu se nepodařilo uložit. Data v aplikaci jsou uložená.` and the warning panel in Záloha ([§5.5](#55-nastavení)). No banner.
  - **Retry** on every next change and **at app start** when the last attempt failed. No background job.
  - **At app start** a picked folder is checked with `check(uri)` first. Unavailable (e.g. after device-to-device transfer) → flagged as **unavailable** (warning panel, no failed-at time invented, no retry).
  - A successful SAF write is a successful Backup. Uploading is the provider app's job and the app doesn't track it.
- **On-demand Backup**: "Sdílet zálohu" writes the JSON to the cache and opens the system share sheet (`@capacitor/share`). Nothing goes to the Backup folder.
- **Panels** of the pick flow and of Import: the file or folder as the subheading, label and value pairs, the warning, then the buttons.
- **Pick flow** (`Vybrat složku pro zálohy` / `Změnit složku` / `Vybrat složku znovu`):
  1. `pick()`. Cancelled → nothing changes.
  2. Read `zaloha.json` from the picked folder (monthly files and pre-import copies are never offered here):
     - **Missing** (even if monthly files are there) → the folder becomes the Backup folder; write the current state now.
     - **Same content** as the current document (compared without `savedAt`) → the same, no question.
     - **Valid, different, the app has Sessions** → choice panel:
       - Heading `Ve složce <name> už je záloha.`
       - Two summaries side by side, or under each other when they don't fit, `Záloha ve složce <name>` and `Data v aplikaci`. Each has `Uloženo <savedAt>` and the import preview list (Nabíjení with the Home / Public split, Období). The one with the later `savedAt` is tagged `novější`.
       - Text `Obnovit: data v aplikaci se nahradí zálohou. Přepsat: záloha ve složce se nahradí daty z aplikace.`
       - Buttons `Obnovit ze zálohy` (primary) / `Přepsat aktuálními daty` / `Zrušit`. No recommendation beyond the tag.
     - **Valid, first run** (no Sessions) → the Backup's preview only, with the text `Obnovit: data se načtou ze zálohy a aplikace do této složky začne zálohovat.` and the buttons `Obnovit` / `Zrušit`. No overwrite.
     - **From a newer app version** → `Zálohu nejde obnovit: Záloha je z novější verze aplikace.` and `Zrušit` only.
     - **Unreadable or invalid** → `Zálohu nejde obnovit: <reason>` and `Přepsat aktuálními daty` / `Zrušit`, on a first run too.
     - **While stored data is unreadable** the pick flow still runs (the way out when the picked folder is unavailable), but nothing is ever written over a Backup: missing → the folder becomes the Backup folder with nothing written; valid → `Obnovit` / `Zrušit` (pre-import copy of the unreadable data into the picked folder); newer, unreadable or invalid → `Zrušit` only.
  3. Buttons:
     - **Obnovit**: replace the data with the file as in Import below (pre-import copy into the picked folder unless there's nothing to lose). The folder becomes the Backup folder; write the current state.
     - **Přepsat**: the folder becomes the Backup folder; write the current state. No extra copy of the overwritten file.
     - **Zrušit**: release the new grant (unless it is the current Backup folder's URI). The previous folder (default or earlier pick) stays and nothing is written to the picked folder.
  4. When the folder becomes the Backup folder: clear the failure status, release the grant on a previously picked folder, and leave the old folder's files where they are (no copy, no delete).
- **Import** ("Obnovit ze zálohy" / "Obnovit ze souboru", any file through `<input type=file>`):
  - **Blocked while the picked folder is unavailable**: toast `Složka pro zálohy není dostupná, proto se nic nezměnilo. Vyberte složku znovu.`
  1. Parse + migrate.
  2. Preview: `Nabíjení: 42 (doma 30, veřejně 12)` and `Období` (date range from–to). Nothing about Place, Operator, Rated power, Estimates or Price lists. The warning names the Backup folder: `Předtím se uloží do složky pro zálohy (<name>).`; left out when no copy is written (nothing to lose, or stored data that couldn't be read at all). The "Začít s prázdnými daty" panel likewise.
  3. Confirm.
  4. Write the current data to `zaloha-pred-importem-YYYY-MM-DD-HHmmss.json` in the Backup folder; skipped when there's nothing to lose.
  5. **Replace** everything (never merge).
- After a reinstall or on a new phone, the data comes back by picking the Backup folder (or by import from a file).

## 7. Statement CSV

- `Vyúčtování` in the month detail. File `vyuctovani-YYYY-MM.csv`, written to the cache and shared via the share sheet together with the text `Nabíjení listopad 2026: doma 80,00 kWh · 322,40 Kč, veřejně 38,40 kWh · 364,80 Kč, celkem 118,40 kWh · 687,20 Kč`.
- Format:
  - Separator `;`, decimal comma, no thousands separator.
  - UTF-8 **with BOM**, CRLF line endings.
  - Dates `30.11.2026`.
  - RFC 4180 quoting for fields containing `;`, `"` or a newline.
- Header and one row per Session, sorted by date then `created`:
  `Datum;Druh;Způsob;Detail;kWh;Cena za kWh;Částka;Poznámka`
  - Druh: `Doma` / `Veřejně`.
  - Home rows:
    - Způsob: `Procenta baterie` / `Odečet` / `Elektroměr od–do`
    - Detail: pct `20 → 80 % · 77 kWh · ztráty 12 %` (snapshot values); meter `1250,5 → 1268,9`; kwh empty
    - Cena za kWh = snapshot price; Částka = Session cost.
  - Public rows: Způsob and Detail empty; Cena za kWh = effective price (empty when free); Částka = amount.
  - kWh 2 dp, Cena za kWh 2 dp, Částka 2 dp.
- After an empty row: `Doma`, `Veřejně`, `Celkem`, each with Σ kWh and Σ Částka (2 dp). Both kinds always listed; a kind without Sessions shows `0,00`.
- Place, Operator and Rated power are not in the Statement (no columns, share text unchanged; v3 leaves the Statement as in v2). The note stays in Poznámka.
- Estimates are in the Statement as ordinary amounts, without a mark; Duration and Idle amount aren't in it. The effective price includes the minute fee and the Idle amount.

## 8. Done when: automated tests (Vitest)

Seams: domain core commands and queries through `src/core/index.ts` only. Outside the core: the keyboard detection (case 64), going back from Ceníky (case 68) and the CSP check.

Calculations:

1. pct 20 → 80 %, Battery 77 kWh / 12 % → **51,74 kWh**; at 4,03 → **208,5122**, shown `208,51 Kč`; Month total of that alone **208,51 Kč**.
2. pct 80 → 20 %, 50 → 50 %, p1 < 0, p2 > 100 → invalid, nothing logged.
3. meter 1250,5 → 1268,9 → **18,40 kWh**; end ≤ start → invalid.
4. Home kwh mode: 0 or negative → invalid.
5. Public: kWh 0 / negative / empty → invalid; `38,404` → **38,40**; amount negative / empty → invalid; `12,345` → rejected; amount 0 → logged, cost 0, shown `zdarma`.
6. Number parsing: `"4,03"` / `"4.03"` → 4.03; empty / `"abc"` → invalid.

Price, Battery, snapshots:

7. Changing the price after logging doesn't change earlier Home Sessions.
8. Changing the Battery doesn't change earlier pct Sessions; editing a pct Session recalculates from its snapshot.
9. Price not set: Home can't be logged; Public can.
10. Nastavení save: price + Battery validated together; reports what changed or "Beze změny".

Kind switch in the editor:

11. Home → Public prefills kWh from the Home calculation, amount required; Public → Home gives Odečet with the kWh and the current price; switching back restores the earlier values.

Month totals:

12. Home 51,74 kWh × 4,03 + Public 364,80 → Doma **208,51**, Veřejně **364,80**, Celkem **573,31** Kč (exact sum 573,3122).
13. Two Home Sessions of 25,93 kWh at 4,03 → Month total **209,00 Kč** (exact sum, rounded once for display).
14. A Session dated 2026-11-30 belongs to 2026-11.
15. Month list: months with Sessions, newest first, plus the current month even when empty (0,00).
16. Editor impact: per-month lines with only the changed kinds + Celkem, both months on a date move.

Backup:

17. Empty storage → default document (Battery 77 / 12, price `null`), current schema version.
18. Serialize → parse returns the same document.
19. Higher `schemaVersion`, wrong `format`, invalid JSON → rejected with a message.
20. Migration v1 → v2: Sessions become Home without `carId`, values unchanged; Battery from the last-used Car, or the first Car without Sessions; Payments and other Cars dropped; result validates.
21. Import preview: Session count with the Home / Public split, date range.

Statement CSV:

22. BOM, `;`, CRLF, decimal comma, `30.11.2026`, header with Druh, Detail per Home mode, Public row (effective price, empty when free), quoting.
23. Summary rows Doma / Veřejně / Celkem (0,00 for a missing kind).
24. File name `vyuctovani-2026-11.csv`; share text.

Public Session details (v3):

25. Log a Public Session with Place `"  Humpolec, Shell u D1 "`, Operator `Shell`, Rated power `150` → stored `place: "Humpolec, Shell u D1"`, `operator: "Shell"`, `power: 150`; without them → `""`, `""`, `null`.
26. Rated power: `7,4` / `7.4` → 7.4; `0`, `-5`, `1000,5`, `7,45`, `abc` → rejected with the messages in [§4](#4-calculations-domain-rules); `1000` accepted; empty → `null`.
27. Custom Operator `"cez"`, `" E.on "`, `"eon"` → saved as `ČEZ`, `E.ON`, `E.ON`; `"Hotel U Lípy"` → saved as typed (trimmed).

Suggestions:

28. Operator order: used Česko Operators first by count (ties by most recent), then the fixed order; Zahraničí likewise; Vlastní = custom names only, matching names merged, shown with the latest spelling; groups never mixed; a dropped built-in name lands in Vlastní.
29. Place suggestions: `"Humpolec, Shell u D1"` ×2 and `"humpolec,  shell u d1 "` ×1 → one Place with count 3, shown with the latest spelling; top 3 by count (ties by most recent); filter `"shell"` / `"SHELL"` / `"humpolec"` with diacritics-insensitive matching; `"Humpolce"` stays separate.
30. Prefill from a Place: Operator and Rated power from the most recent Session at that Place (by date then `created`); already filled fields are not overwritten.

Editor (v3):

31. Public → Home → Public restores Place / Operator / Rated power; saved as Home drops them; Home → Public starts them empty.
32. Changing only the Operator saves and sets `updated`; costs and month sums unchanged.

Backup (v3):

33. Empty storage → the current default document. Serialize → parse round-trips the new fields.
34. Migration v2 → v3: Public Sessions get `""` / `""` / `null`, Home Sessions untouched, result validates; v1 → v3 runs the whole chain.
35. A v3 Public Session with a missing or non-string `place` / `operator`, or a `power` that is neither a number nor `null` → `invalid-data`; a Home Session carrying these fields loads without them.
36. A document with a `schemaVersion` one higher than the current → rejected as newer.

Statement CSV (v3):

37. A month with Public Sessions with Place / Operator / Rated power produces the same CSV and share text as without them.

Backup folder (the pick-flow decision and the comparisons are pure core functions; the plugin and the screens are checked on the device, [§10](#10-verify-on-device)):

38. Pick outcome for the folder's `zaloha.json`:
    - missing → use the folder;
    - same content (differs only in `savedAt`) → use the folder;
    - valid and different with Sessions → choice;
    - valid on a first run → restore or cancel only;
    - `schemaVersion` higher than known → cancel only;
    - invalid JSON or wrong `format` → overwrite or cancel, also on a first run;
    - while stored data is unreadable: missing → use the folder, valid → restore or cancel only, anything else → cancel only.
39. `novější` tag: the side with the later `savedAt`; an unparseable `savedAt` counts as older.
40. Nothing to lose: the default document → true (also with a different `savedAt`); a set price, a changed Battery, a picked Plan, an own Price list or any Session → false. Pre-import copy needed: unreadable stored text → true, no stored text → false.
41. File names unchanged: `zaloha.json`, `zaloha-2026-12.json`, `zaloha-pred-importem-2026-12-22-143005.json`.

Receipt (the plugin and the screen are checked on the device, [§10](#10-verify-on-device)). Fixtures are made-up or anonymised lines with boxes; **real Receipts never enter the repo**, and the user reviews anonymised ones before they're committed:

42. The samples of the `prototype/receipt-parser` branch give the expected six fields (PRE, E.ON, FordPass, invoice table, VAT invoice, card hold past midnight, English app, free charging, charger display, euros).
43. Labels by position: all labels first and all values after them still pair up by row.
44. kWh: `41 kWh`, `19,24 KWh`, `18,9610 kWh`; `3096 kWh` and `30 96 kWh` → empty; average and peak kW never become kWh or Rated power.
45. Dates: every format in [§4](#reading-a-receipt); future → empty with its reason; issue date vs start; past midnight → the start.
46. EVSE ID: separators `*`, `•`, `+`, `"`, none; lower case; an unknown ID → no Operator; the ID's digits never join an amount.
47. Operator from the station name: only at its start; the app's own name (FordPass) never.
48. Place: each of the four rules; wrapped name; misread icon; the earlier spelling by Matching; none → empty.
49. From history: fills only an empty Operator and Rated power.
50. Filling the form: typed values kept; a second Receipt clears the unedited values of the first, an edited one stays.
51. Several Sessions → nothing filled in.

Price lists and Estimates (v4):

52. Amount: under, at and over the free minutes; 34:00 → 4 minutes over 30, 34:10 → 5; 38,4 kWh at PRE UFC for 34 min → **545,60**; with Idle amount 40 → **585,60**; rounding to 2 dp; a band without a minute fee needs no Duration.
53. Price list by date: ČEZ on 2026-12-31 and 2027-01-01; before the first one → none; `validFrom: null`; the picked Plan is used.
54. Price band: PRE at 22 / 49 / 50 / 149 / 150 kW; ČEZ at 49 and 149 kW before and after 2027-01-01; E.ON at 22 / 43 / 50 / 101 kW; no Rated power → none, or the only one; DC on the Receipt at 22 kW.
55. An entered amount wins: `pricing: null`, `estimate: false`; 0 → `zdarma`. No Price list and no amount → invalid.
56. Duration input: `34`, `1:55`, `0:34:10`; `0`, `abc`, `1:75` → invalid; empty → `null`.
57. Editor: confirm; invoiced amount; kWh, Duration and Idle amount recalculate from `pricing` even after the Price list changed; another date takes the Price list valid then; Public → Home → Public restores the Estimate.
58. Own Price lists: an edited one replaces the bundled one and can be reverted; an added one ends the previous one and can be deleted; both survive a new bundled one; logged Sessions never change.
59. Migration v3 → v4: costs and month sums unchanged, no Estimates; v1 → v4 runs the whole chain; a Backup round-trips Plans, own Price lists and Estimates; malformed new fields → `invalid-data`.
60. The Statement is the same for an Estimate and for the same amount entered.
61. Bundled Price lists: valid shape, Price lists of one Plan never overlap, every default Plan exists.
62. Duration from a Receipt: `Doba`, `Trvání`, `50 min`, `O2:36:10`; start and end past midnight; contradictory → empty.

Start:

63. Whether the charging intro plays: the first start of the day → yes; a second start that day → no; the next day → yes; first run, unreadable data, animations off, a start elsewhere than Zápis / Home, an unreadable stored day → no.

Keyboard:

64. Whether the on-screen keyboard counts as open: once the page shrinks under a focused text field, not on focus alone; closed when the height returns, not on blur.

Ceníky:

65. The Operators with a Price list, ordered by use. The picked Plan and the user's edits are used; ČEZ on 2026-12-31 and 2027-01-01 with the upcoming Price list; none valid today.
66. PRE at 14:00: the price and free-until time of each band; a band without a minute fee, and one without free minutes.
67. Night: E.ON at 7:00, 19:00 and 21:00, and exactly at 8:00 and 20:00; PRE NIGHT, where only the minute fee changes.
68. Back from the Operator's page → Ceníky → Zápis → exit.

Build checks: `check:csp` passes on the build, and fails on one with a `data:` asset (`scripts/check-csp.test.mjs`); `check:apk-permissions` and the notices check pass.

Existing tests that build v2 documents or Public Sessions use the current shapes.

Removed with their code (v1): invoice price tests, Car tests (add / edit / delete / name uniqueness / usage / last used), Payment and Outstanding tests (mark paid, Vyrovnat, cancel, payment date, statuses).

## 9. Done when: README

How to enter the devShell, run the dev server (`npm run dev` in a desktop browser), run tests, build the APK with the release keystore, install/update via `adb install -r` (USB and Wi-Fi pairing), back up the keystore, install from GitHub Releases, and publish a release. No web hosting instructions.

That amounts can be worked out from Price lists bundled with the app, which can be edited and are never downloaded.

Once Receipts ship, also: the `ReceiptOcr` plugin, that the APK is `arm64-v8a` only, and next to the no-network-access claim that reading a Receipt uses Google ML Kit on the phone and Google Play services then send anonymous usage metrics about it to Google, never the Receipt or the data in the app. The app itself still has no network access. Link to [ADR 0003](adr/0003-no-network-access-apk-requests-no-permissions.md).

## 10. Verify on device

Checked by hand on the phone (Android 11+), results noted in the implementation PR:

- [ ] Writing to `Documents/<app folder>/` works without any storage permission.
- [ ] `zaloha.json` survives uninstall.
- [ ] After reinstall the new install can restore from it via the file picker.
- [ ] After reinstall, writing to the default folder fails on files from the old install; picking the Backup folder (tree grant on `Documents/Nabijeni`) makes it writable again.
- [ ] `allowBackup="false"`: no Google Drive backup. Check what device-to-device transfer (Android 12+) does; restrict with `dataExtractionRules` if it copies data.
- [ ] `adb install -r` with the release key keeps the data (Preferences).
- [ ] An existing v1 install updates via `adb install -r`: Sessions show as Doma with unchanged costs, the Battery has the last-used Car's capacity/losses.
- [ ] Restoring an old v1 `zaloha-YYYY-MM.json` works.
- [ ] An existing v2 install updates via `adb install -r`: Public Sessions show `veřejně` in the date line and no Place, Operator or Rated power, costs unchanged.
- [ ] Restoring a v2 `zaloha-YYYY-MM.json` works.
- [ ] At 360 px width Place chips wrap, Operator and Rated power chips scroll sideways with the selected one in view; `Další…` expands into wrapping groups.
- [ ] Share sheet shares the `.json` Backup and the `.csv` Statement (FileProvider / cache path).
- [ ] The CSV opens correctly in Czech Excel and Google Sheets (diacritics, columns, decimal comma).
- [ ] `<input type=file>` opens the system picker in the Capacitor WebView.
- [ ] Android back button behaves per [§5](#5-screens-and-navigation).
- [ ] Dark/light mode follows the system.
- [ ] Edge-to-edge: the tab bar, pinned display, dock and toasts aren't hidden under the system navigation bar / status bar.
- [ ] Layout works at 360 px width.
- [ ] Decimal keyboard on number fields and a comma is accepted.

Backup folder:

- [ ] An existing install (warning since 2026-12-14) updates via `adb install -r`: Záloha shows the default-folder warning. Picking `Documents/Nabijeni` shows the choice with the app's data tagged `novější`; `Přepsat aktuálními daty` makes Backups succeed again.
- [ ] Picking a Drive subfolder: the Drive root and "My Drive" can't be picked, and the hint asks for a subfolder. The folder line shows the provider label.
- [ ] A change writes `zaloha.json` + the monthly file into the Drive folder, and they appear on drive.google.com. Overwrites keep one file (no `zaloha (1).json`).
- [ ] A change made offline (airplane mode) counts as a successful Backup, and the file is uploaded once back online.
- [ ] The grant survives `adb install -r`.
- [ ] Reinstall: the first-run panel → `Vybrat složku pro zálohy` → the Drive folder → preview → `Obnovit` restores the data and resumes the Backup into that folder. No `zaloha-pred-importem-…` appears there.
- [ ] Revoking access (deleting the Drive folder or signing out of Drive) → `Složka pro zálohy není dostupná` warning; `Vybrat složku znovu` fixes it; `Obnovit ze zálohy` is blocked meanwhile.
- [ ] Device-to-device transfer to another phone (if one is available): the folder shows as unavailable; re-picking it with unchanged data asks nothing.
- [ ] The release APK requests no permissions (`npm run check:apk-permissions`).

Receipt (the parser rules were already checked by the user on real Receipts with the prototype). A field filled in **wrongly** blocks the release; an empty one doesn't:

- [ ] `Snímek nebo fotka` opens the photo picker with the screenshots; `PDF` opens the file picker, including Downloads and Drive.
- [ ] A full-resolution screenshot from PRE, E.ON and FordPass fills in the form correctly.
- [ ] A real PDF invoice fills in the form correctly; a password-protected PDF shows its message.
- [ ] A photo taken in portrait and in landscape is read (EXIF rotation).
- [ ] The first Receipt after installing, in airplane mode: works, no crash in logcat.
- [ ] `Zrušit` while reading leaves the form as it was.
- [ ] The release APK, now with ML Kit, still requests no permissions (`npm run check:apk-permissions`).

Price lists and Estimates:

- [ ] A PRE screenshot fills in the kWh, Duration, Operator and Rated power, and the right Price band is selected.
- [ ] An E.ON screenshot with an amount: the amount wins, no Estimate.
- [ ] An existing v3 install updates via `adb install -r`: Sessions and Month totals unchanged, no Estimates. Restoring a v3 `zaloha-YYYY-MM.json` works.
- [ ] The Price band cards and the Operator's page fit at 360 px width.
- [ ] **First PRE invoice**, compared with the Estimates. PRE bills until unplugging; unknown whether its app's `Doba` runs that long too (if not, Estimates can be too low) and how it rounds started minutes. Doesn't block the release.

Ceníky:

- [ ] The 4 tabs and the blocks fit at 360 px and with the system font at 130 %, light and dark.
- [ ] After a while in the background, the times are current.

Look, in a browser at 360 px, light and dark:

- [ ] Every screen and state matches [`visual-language.md`](visual-language.md); nothing overflows sideways.
- [ ] Amounts of 10 000 Kč and more fit in the display (an Estimate too), tiles and rows.
- [ ] No colour outside the table, no text under 14 px, no touch target under 48 px.
- [ ] Every control can be reached and seen focused with a keyboard.

Look and start, on the phone:

- [ ] **Keyboard**: the WebView shrinks, the tab bar hides, the display is one line, the focused field is visible, in Zápis and in the editor.
- [ ] System font at 130 %: nothing is cut off or overlaps.
- [ ] Barlow shows from the first frame, Czech letters included.
- [ ] Icon: normal, round and themed. Splash: no icon, no flash of another colour, light and dark.
- [ ] **Intro**: smooth, ends exactly in the display, a tap skips it. A start without it isn't noticeably slower than in 1.4.
- [ ] An update from 1.4 via `adb install -r` keeps the data and totals.

## Superseded parts of the brief and v1

| Brief / v1 | Now | Why |
|---|---|---|
| Static web app, vanilla JS, no build, PWA, GitHub Pages | Capacitor APK via ADB, TS + Vite | [ADR 0001](adr/0001-capacitor-apk-instead-of-pwa.md), [ADR 0002](adr/0002-typescript-vite-instead-of-no-build.md) |
| `localStorage` | Capacitor Preferences, one versioned document + automatic Backup file | [Storage and backup format](https://github.com/jiricmi/car-battery-pricing/issues/7) |
| `settings {price, cap, loss}` | `settings {price, battery {cap, loss}}` (v1 had Cars instead) | [Data model revision](https://github.com/jiricmi/car-battery-pricing/issues/8), [v2 shape and migration](https://github.com/jiricmi/car-battery-pricing/issues/54) |
| `paid = {month: true}` | Nothing (v1 had Payment {month, date, amount}) | [Data model revision](https://github.com/jiricmi/car-battery-pricing/issues/8), [Map v2](https://github.com/jiricmi/car-battery-pricing/issues/49) |
| mode `"reading"` (from–to) | mode `"meter"` | [Data model revision](https://github.com/jiricmi/car-battery-pricing/issues/8) |
| Sessions only deletable | Sessions editable, including switching Home / Public | [Session editing UI](https://github.com/jiricmi/car-battery-pricing/issues/10), [Session editor](https://github.com/jiricmi/car-battery-pricing/issues/52) |
| Session cost shown in whole CZK | All money 2 dp | [Open points (v1)](#v1), [Map v2](https://github.com/jiricmi/car-battery-pricing/issues/49) |
| Single page | Tabs `Zápis / Měsíce / Nastavení` (v1 also had Auta) | [Screen structure and navigation](https://github.com/jiricmi/car-battery-pricing/issues/12), [Car in Nastavení](https://github.com/jiricmi/car-battery-pricing/issues/53) |
| Delete button in the month list | Delete in the Session editor | [Session editing UI](https://github.com/jiricmi/car-battery-pricing/issues/10) |
| "Data survives a page reload" | Survives app restart and `adb install -r` (device check) | Platform change |
| "How to publish on GitHub Pages" | README: build + ADB install, GitHub Releases | [ADR 0001](adr/0001-capacitor-apk-instead-of-pwa.md), [ADR 0005](adr/0005-apk-on-github-releases.md) |
| v1: home charging only, paying the supply owner | Home and Public Sessions, cost overview only; settlements outside the app | [Map v2](https://github.com/jiricmi/car-battery-pricing/issues/49), [Zápis layout](https://github.com/jiricmi/car-battery-pricing/issues/50) |
| v1: Payments, Outstanding (Zbývá zaplatit), month statuses, Vyrovnat | Removed; migration drops Payments | [Map v2](https://github.com/jiricmi/car-battery-pricing/issues/49), [v2 shape and migration](https://github.com/jiricmi/car-battery-pricing/issues/54), [ADR 0004](adr/0004-cost-overview-only-v2-drops-payments.md) |
| v1: Cars (Auta tab, Car editor, Car select, `carId`) | One Battery (cap, loss, no name) in Nastavení; migration keeps the last-used Car's values | [Car in Nastavení](https://github.com/jiricmi/car-battery-pricing/issues/53), [v2 shape and migration](https://github.com/jiricmi/car-battery-pricing/issues/54), [ADR 0004](adr/0004-cost-overview-only-v2-drops-payments.md) |
| v1: Month total in whole CZK | Month total and Home / Public sums with 2 dp, exact sums | [Map v2](https://github.com/jiricmi/car-battery-pricing/issues/49), [Měsíce and month detail](https://github.com/jiricmi/car-battery-pricing/issues/51) |
| v1: Invoice price calculator in Nastavení | Removed; price hint text instead | [Map v2](https://github.com/jiricmi/car-battery-pricing/issues/49), [Car in Nastavení](https://github.com/jiricmi/car-battery-pricing/issues/53) |
| v1: Statement with Auto column and `K úhradě` / `Zaplaceno dne` / `Rozdíl` rows | Druh column, Doma / Veřejně / Celkem rows | [Map v2](https://github.com/jiricmi/car-battery-pricing/issues/49) |
| v2: Public Session = kWh + amount only | Optional Place, Operator and Rated power; schema v3 | [Map v3](https://github.com/jiricmi/car-battery-pricing/issues/68), [Place](https://github.com/jiricmi/car-battery-pricing/issues/72), [built-in Operator list](https://github.com/jiricmi/car-battery-pricing/issues/73), [document shape and migration](https://github.com/jiricmi/car-battery-pricing/issues/76) |
| v2: month detail Public row ending with `· veřejně` | `veřejně` in the date line, the Place on its own line, detail line with Operator and Rated power | [UI prototype](https://github.com/jiricmi/car-battery-pricing/issues/74), [#157](https://github.com/jiricmi/car-battery-pricing/issues/157) |
| v3: automatic Backup only to `Documents/Nabijeni`, lost with the phone; after a reinstall only import from the file picker | Backup folder picked once (Google Drive, the phone, anything the system picker offers), default `Documents/Nabijeni` until then; picking it restores the data | [Map: automatic Backup that survives losing the phone](https://github.com/jiricmi/car-battery-pricing/issues/88), [where the Backup is written](https://github.com/jiricmi/car-battery-pricing/issues/90), [restore from the Backup folder](https://github.com/jiricmi/car-battery-pricing/issues/97), [ADR 0003](adr/0003-no-network-access-apk-requests-no-permissions.md) |
| v3: failed Backup toast `Zálohu do telefonu se nepodařilo uložit` and a permanent warning from an earlier install's files | Toast without "do telefonu"; warning panel with a pick button that fixes it | [Unavailable Backup folder](https://github.com/jiricmi/car-battery-pricing/issues/95), [orphaned-file state](https://github.com/jiricmi/car-battery-pricing/issues/96), [Záloha card](https://github.com/jiricmi/car-battery-pricing/issues/98) |
| v3: Public Session details copied from the Receipt by hand | Optionally filled in from a screenshot, photo or PDF, checked by the user | [Map: prefill a Public Session from a Receipt](https://github.com/jiricmi/car-battery-pricing/issues/107), [OCR engine](https://github.com/jiricmi/car-battery-pricing/issues/112), [parser rules](https://github.com/jiricmi/car-battery-pricing/issues/113), [Zápis flow](https://github.com/jiricmi/car-battery-pricing/issues/114), [ADR 0003](adr/0003-no-network-access-apk-requests-no-permissions.md) |
| v3: the amount of a Public Session is always entered | Worked out from the Operator's Price list as an Estimate when not entered; schema v4 | [Map: work out the amount from the Operator's price list](https://github.com/jiricmi/car-battery-pricing/issues/126), [Price list rules](https://github.com/jiricmi/car-battery-pricing/issues/130), [document shape and migration](https://github.com/jiricmi/car-battery-pricing/issues/132) |
| v3: Place, Operator and Rated power never affect the cost | Operator and Rated power pick the Price list and Price band of an Estimate | [Price list rules](https://github.com/jiricmi/car-battery-pricing/issues/130), [prototype](https://github.com/jiricmi/car-battery-pricing/issues/131) |
| v3: Public form starts with kWh and amount | Place, Operator and Rated power first, then kWh and Duration, the Price bands, the amount | [prototype](https://github.com/jiricmi/car-battery-pricing/issues/131) |
| 1.4: plain look, system font, one accent and a second colour, cards | Own visual language: fixed colours, Barlow, display, sections | [Map: visual language of the app](https://github.com/jiricmi/car-battery-pricing/issues/146), [rules](https://github.com/jiricmi/car-battery-pricing/issues/151), [ADR 0006](adr/0006-own-colours-and-bundled-fonts.md) |
| 1.4: Zápis preview `51,74 kWh × 4,03 Kč/kWh = 208,51 Kč`, `51,74 kWh za 494,95 Kč (9,57 Kč/kWh)` | The display: amount, kWh and price per kWh | [three directions](https://github.com/jiricmi/car-battery-pricing/issues/148), [#157](https://github.com/jiricmi/car-battery-pricing/issues/157) |
| 1.4: hint linking to Nastavení when the price isn't set | A button in the display | [#157](https://github.com/jiricmi/car-battery-pricing/issues/157) |
| 1.4: Doma form starts with Datum | The mode's inputs first, then Datum | [#157](https://github.com/jiricmi/car-battery-pricing/issues/157) |
| 1.4: Operator and Rated power chips wrap | One row scrolling sideways; the expanded groups wrap | [#157](https://github.com/jiricmi/car-battery-pricing/issues/157) |
| 1.4: `✓`, `↺`, `○` in Receipt notes, `←` in the header | Icons | [fonts and icons](https://github.com/jiricmi/car-battery-pricing/issues/147), [#157](https://github.com/jiricmi/car-battery-pricing/issues/157) |
| 1.4: table `Doma / Veřejně · kWh · Kč`, months as rows | Two labelled blocks; month tiles, with only the amounts per kind | [remaining screens](https://github.com/jiricmi/car-battery-pricing/issues/149), [#157](https://github.com/jiricmi/car-battery-pricing/issues/157) |
| 1.4: month detail with a coloured stripe, `veřejně` only without a Place, `odhad` at the end of the detail line | Icon square, `doma` / `veřejně` in every date line, the Place on its own line, `odhad` next to the date | [remaining screens](https://github.com/jiricmi/car-battery-pricing/issues/149), [#157](https://github.com/jiricmi/car-battery-pricing/issues/157) |
| 1.4: editor with `Uložit` in the header and `Nabíjení: 208,51 → 243,29 Kč (60,37 kWh)` in the bottom panel | `Uložit` in the dock; the display with `předtím …` | [remaining screens](https://github.com/jiricmi/car-battery-pricing/issues/149), [#157](https://github.com/jiricmi/car-battery-pricing/issues/157) |
| 1.4: Záloha hint below the buttons | Above them | [#157](https://github.com/jiricmi/car-battery-pricing/issues/157) |
| 1.4: default start | New launcher icon, plain splash, charging intro on the first start of the day | [launcher icon and splash screen](https://github.com/jiricmi/car-battery-pricing/issues/150) |
| 2.0: tabs `Zápis / Měsíce / Nastavení`, Price lists only in Nastavení | A Ceníky tab with the price and free time right now | [#134](https://github.com/jiricmi/car-battery-pricing/issues/134) |

## Open points resolved in this spec

Gaps and contradictions found while assembling. Not decided on any ticket.

### Redesign

Settled while writing [#157](https://github.com/jiricmi/car-battery-pricing/issues/157) (decisions: [Map: visual language of the app](https://github.com/jiricmi/car-battery-pricing/issues/146)):

1. The price per kWh stays visible in the display. The prototype dropped it, but the preview in 1.4 showed it and features stay.
2. `doma` / `veřejně` is in every date line of the month detail. The prototype has only the icon there, and icons always come with text.
3. No kind icon in month tiles: it doesn't fit next to the label and amount at 360 px. The label tells the kinds apart; kWh per kind is one tap away, in the month detail.
4. Operator and Rated power chips scroll sideways as in the prototype, instead of wrapping. The expanded groups wrap.
5. If the keyboard behaviour fails on the phone, the display isn't pinned while the keyboard is open and scrolls with the form.
6. If the intro isn't smooth on the phone, the release goes out without it, with the plain splash.
7. The back button skips the intro too, instead of leaving the app.
8. Sizes in the prototype outside the type scale go to the nearest step, e.g. the current month 68 → 60.
9. `check:csp` fails on `data:` assets, so fonts or icons blocked by the CSP can't ship unnoticed.

### Price lists

Settled while writing [#135](https://github.com/jiricmi/car-battery-pricing/issues/135) and this version (decisions: [Map: work out the amount from the Operator's price list](https://github.com/jiricmi/car-battery-pricing/issues/126)):

1. The invoiced amount drops the calculation; a confirmed Estimate keeps it.
2. An Estimate is recalculated from its stored `pricing`, unless something that picks the Price list or band changes, the date included.
3. The user's own Price list can be deleted; the prototype had only `Vrátit původní`.
4. A Home Session switched to Public in the editor can get an Estimate, as in Zápis.
5. A picked Plan or an own Price list counts as something to lose before a restore, so the pre-import copy is written.
6. Tapping a Price band clears an entered amount, as in the prototype.
7. Deleting an entered amount in the editor doesn't turn the Session into an Estimate; the amount stays required.
8. A tapped Plan is stored even when it's the default one, so an app update that changes the default doesn't move the user.
9. When no Price list of a Plan is valid today, its row says `Dnes žádný ceník neplatí`; the note and monthly fee are those of the next one, else of the last one.
10. When the document is on a Plan the app doesn't know, the Operator's Plans are offered even if there's only one.
11. `Odhad sedí` takes effect on `Uložit`, like everything else in the editor; the prototype saved at once.
12. A confirmed Estimate keeps its calculation and Idle amount until the user changes the amount, even when another edit (e.g. of the kWh) makes them no longer add up to it: the amount still includes the idle.
13. The Idle amount field is hidden in Zápis while an amount is entered or there's no Price list, as it would be dropped.
14. The end a later Price list gives an earlier one is worked out, never stored, whichever of them is bundled. Deleting the later one brings the end back.
15. `upraveno` / `vlastní` is worked out too: an added Price list that an app update later bundles with the same start turns into `upraveno`, and one whose bundled original an update dropped into `vlastní`.
16. Saving terms equal to the bundled ones leaves no edited version.

### Receipt

Settled while writing [#118](https://github.com/jiricmi/car-battery-pricing/issues/118) (decisions: [Map: prefill a Public Session from a Receipt](https://github.com/jiricmi/car-battery-pricing/issues/107)):

1. The note under a field disappears once the user edits it, and all of them after logging.
2. kWh goes into the form rounded to 2 decimals (`18,9610` → `18,96`), as it would be stored.
3. "Nothing recognised" = no kWh, amount or date. An Operator or Place alone isn't enough.
4. History uses the Place in the form, so a typed Place that was kept counts, not the Receipt's.
5. A Rated power that isn't a quick pick selects `jiný` with the value, as when editing a Session.
6. Switching to Doma while reading doesn't cancel it; the values go into the Veřejně inputs.
7. Texts for the "not on the Receipt" and "unclear" cases follow the pattern in [§5.1](#filling-in-from-a-receipt) for each field; the exact wording is up to the implementation.

### Backup folder

Settled while writing [#100](https://github.com/jiricmi/car-battery-pricing/issues/100) (decisions: [Map: automatic Backup that survives losing the phone](https://github.com/jiricmi/car-battery-pricing/issues/88)):

1. The failure toast drops "do telefonu" (`Zálohu se nepodařilo uložit. Data v aplikaci jsou uložená.`), since the folder may be off the phone.
2. A **picked folder on the phone** (incl. `Documents/Nabijeni` through the tree grant) gets the same "only in this phone" hint as the default folder, so the nudge stays until the Backup really leaves the phone.
3. `Zrušit` in the pick flow keeps the grant when the user re-picked the current Backup folder, so the working folder isn't lost.
4. "Where" in the folder line: `v telefonu` for local storage, the provider app's label otherwise, left out when the plugin can't get it.
5. Card, warning and choice-panel texts are taken from prototype variant A. The import preview and "start empty" texts name the Backup folder instead of `Dokumenty/Nabijeni`.
6. The web stand-in for the plugin (dev only) is an implementation detail.

### v3

Settled while writing [#81](https://github.com/jiricmi/car-battery-pricing/issues/81) (decisions: [Map v3](https://github.com/jiricmi/car-battery-pricing/issues/68)):

1. The month detail Public row keeps the effective price (`9,50 Kč/kWh`) between kWh and Operator. The prototype row left it out, but dropping it wasn't decided and the Statement still has it.
2. The month detail row shows the Operator name as stored, without the countries (they are a picker aid only).
3. Field labels and placeholders are taken from prototype variant B: `Místo (nepovinné)`, `Provozovatel`, `Výkon stanice`, `název provozovatele`, `např. 150`.
4. `jiný` (Rated power) or `＋ Jiný…` (Operator) selected with an empty text field counts as not filled in, not an error.
5. Document validation checks only the types of the new fields (like `amount` today, no range check on load); validation rebuilds Sessions from known fields, so stray `place` / `operator` / `power` on a Home Session are dropped.
6. Usage ordering ties (most recent) and "most recent Session at a Place" use date, then `created`, matching the month detail order.

### v2

Settled while writing [#57](https://github.com/jiricmi/car-battery-pricing/issues/57):

1. Public field labels in Zápis are the same as in the Session editor (`Nabito (kWh)`, `Zaplaceno (Kč)`, `0 = zdarma`).
2. The price hint wording in Nastavení is taken as final from the prototype suggestion.
3. Month detail Home rows in kwh / meter mode follow the pct row pattern (meter readings, kWh, price).
4. Statement summary rows always list both kinds, matching Měsíce.
5. The date-not-in-the-future rule applies to both kinds.
6. Saving Nastavení requires a valid price, even when only the Battery changes.

### v1

Items marked _(superseded)_ no longer apply since v2:

1. **Session cost display**: shown with 2 dp everywhere (toast, lists, editor, CSV), because whole-CZK Session costs wouldn't add up to a Month total summed unrounded (104 + 104 ≠ 209). _(Superseded in part: since v2 the Month total is 2 dp too.)_
2. **Settling a difference after Payment** ("Vyrovnat"). _(Superseded: Payments removed.)_
3. **`Přeplaceno X Kč` month status**. _(Superseded: statuses removed.)_
4. **Switching an existing Session to pct mode**: takes cap/loss from the Battery (v1: from its Car).
5. **Session cost uses the stored 2 dp kWh**, so the CSV columns multiply out.
6. **Price per kWh unset on first run**: Home logging is disabled until it's set (no made-up default price). Public logging works without it.
7. **Smaller rules**:
   - Date not in the future.
   - Last Backup time stored outside the document.
   - A failed automatic Backup only warns.
   - _(Superseded: the last Car can't be deleted; a month with no Sessions can't be marked paid; negative Outstanding shown as "Přeplaceno".)_
8. **App name / `appId` / Backup folder**: see [§11](#11-identity).

## 11. Identity

- App name (launcher): **Nabito**
- `appId`: `io.github.jiricmi.carbatterypricing`
- Default Backup folder: `Documents/Nabijeni/` (until the user picks one, [§6](#6-backup-and-import))
