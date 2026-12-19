# Spec: charging cost overview, Home vs Public

Offline Android app for logging EV charging **Sessions**, at home (priced at the night-tariff **Price per kWh**) and at public chargers (amount from the receipt), and showing what charging cost per month. Single user, one phone, no backend; data never leaves the phone except as a file the user shares. Who pays whom happens outside the app; the app only shows what charging cost.

Terms in **bold** are defined in [`GLOSSARY.md`](../GLOSSARY.md). Decisions behind this spec: [Map: charging cost tracker](https://github.com/jiricmi/car-battery-pricing/issues/1) (v1) and [Map: charging cost overview, Home vs Public](https://github.com/jiricmi/car-battery-pricing/issues/49) (v2, spec [#57](https://github.com/jiricmi/car-battery-pricing/issues/57)). v2 drops Payments and extra Cars: [ADR 0004](adr/0004-cost-overview-only-v2-drops-payments.md). This spec supersedes the original brief and v1 wherever they differ ([Superseded parts of the brief and v1](#superseded-parts-of-the-brief-and-v1)).

## 1. Platform and toolchain

- **Capacitor APK** (Capacitor 9), installed and updated from the laptop via ADB (`adb install -r`, USB or Wi-Fi). No hosting of any kind. [ADR 0001](adr/0001-capacitor-apk-instead-of-pwa.md)
- Signed with our own **release keystore**, kept outside the repo and backed up. Never the debug keystore.
- **TypeScript** (`strict: true`) + **Vite** (`vanilla-ts`, no UI framework, no PWA plugin). `dist/` = Capacitor `webDir`. `npm run build` = `tsc --noEmit && vite build`. [ADR 0002](adr/0002-typescript-vite-instead-of-no-build.md)
- **Dev environment**: `flake.nix` devShell with Node 24, JDK 21 (Capacitor 9 compiles with Java 21), Android SDK (nixpkgs `androidenv`; fallback: manual `cmdline-tools`), `adb`, TS language server. No ESLint; Prettier optional.
- **Tests**: Vitest, pure domain logic only (no DOM, no Capacitor imports in tested modules). UI and Android build verified by hand ([§10](#10-verify-on-device)).
- **CI**: GitHub Actions (`.github/workflows/ci.yml`, hardened per spec [#28](https://github.com/jiricmi/car-battery-pricing/issues/28)): job `web` builds, checks the CSP and runs Vitest; job `android` builds an unsigned debug APK and checks it requests no permissions ([ADR 0003](adr/0003-no-network-access-apk-requests-no-permissions.md)). The signed release APK is built only locally (signing key stays off CI).
- Capacitor plugins: `@capacitor/preferences`, `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/app` (back button).
- `AndroidManifest.xml`: `android:allowBackup="false"`; no permissions ([ADR 0003](adr/0003-no-network-access-apk-requests-no-permissions.md)).

## 2. General UI rules

- Whole UI in Czech. Numbers via `Intl.NumberFormat("cs-CZ")`.
- Number inputs accept a decimal comma or a dot (`inputmode="decimal"`), stored as numbers.
- Light/dark mode follows the system (`prefers-color-scheme`). Responsive from 360 px width.
- No `confirm()` / `alert()`. Destructive actions use a **two-step button**: first tap changes the text to "Opravdu smazat?", second tap deletes, it reverts after 4 s.
- Feedback via short toasts.
- Money display: **everything with 2 decimals** (Session cost, **Month total**, Home / Public sums): `208,51 Kč`. No whole-CZK amounts.
  - kWh: 2 decimals. **Price per kWh** and effective price: 2 decimals (`4,03 Kč/kWh`).
  - A **Public Session** with amount 0 shows its cost as `zdarma`.

## 3. Data model (schema v2)

One versioned JSON document, used both as primary storage and as the **Backup** format.

```ts
type Doc = {
  format: "car-battery-pricing";
  schemaVersion: 2;
  savedAt: string;                          // ISO timestamp of the write
  settings: {
    price: number | null;                   // Price per kWh, CZK incl. VAT, ≤ 2 dp; null until set
    battery: { cap: number; loss: number }; // Battery: kWh 1–200, Charging losses % 0–50; always set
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
  | { kind: "public"; amount: number }     // CZK from the receipt, ≥ 0, ≤ 2 dp
);
```

Rules:

- No `cars`, no `carId`, no `payments`. A Public Session has no `price` and no `mode`.
- **Snapshots**: a **Home Session** stores `price` (and `cap`/`loss` in pct mode) when logged. Changing the Price per kWh or the **Battery** never changes existing Sessions.
- Price per kWh is one per supply, at most 2 decimals.
- Empty storage → `settings: { price: null, battery: { cap: 77, loss: 12 } }`, no Sessions.
- No automatic pruning. Old data is only deleted by the user (a single Session).
- **First run** = no Sessions.

## 4. Calculations (domain rules)

Home modes:

- **pct** (main and default mode): `kwh = round2((p2 − p1) / 100 × cap × (1 + loss / 100))`, valid only when `0 ≤ p1 < p2 ≤ 100`.
- **kwh** (Odečet): `kwh` entered directly, valid when `> 0`, rounded to 2 dp.
- **meter** (Elektroměr od–do): `kwh = round2(end − start)`, valid only when `end > start ≥ 0`.

Public:

- kWh required, `> 0`, rounded to 2 dp (like Home kwh mode).
- Amount required, `≥ 0`, more than 2 decimals rejected (like the price).
- No upper bounds. Czech validation messages in the same style as the Home ones.

Costs and sums:

- **Session cost**: Home = `kwh × price`, using the stored (2 dp) `kwh`; Public = `amount`. Never rounded for computing, only for display.
- **Month total** = exact sum of the month's Session costs, Home and Public together; displayed with 2 dp, never rounded before summing. Home and Public sums likewise.
- **Effective price** of a Public Session = `amount / kwh`: display only (2 dp), never stored; not shown when free.
- Rounding: half away from zero, computed so that binary float error can't flip it (e.g. via integer haléře or an epsilon). `round2` likewise.
- A Home Session needs the Price per kWh set; a Public Session doesn't.
- A Session's `date` can't be in the future (both kinds).

## 5. Screens and navigation

Bottom tab bar: **`Zápis | Měsíce | Nastavení`**. App opens on **Zápis**. The tab bar is hidden in the Session editor and the month detail, which are full screen with a back arrow.

**Android back button**: editor/detail → one level up, unsaved changes discarded (= Zrušit); another tab → Zápis; on Zápis → exits the app.

### 5.1 Zápis

- Top line: `Tento měsíc: 105,26 kWh · 1 251,24 Kč` (current month's kWh and Month total only, 2 dp).
- Form (one card), **Doma / Veřejně** segmented switch on top:
  - **Doma**: mode switch **Procenta baterie** (default) / **Odečet** / **Elektroměr od–do**, Datum (default today), the mode's inputs, Poznámka.
    - In pct mode a quiet line under the percentage inputs: `Baterie 77 kWh, ztráty 12 % · Změnit` ("Změnit" → Nastavení).
  - **Veřejně**: Datum (default today), `Nabito (kWh)`, `Zaplaceno (Kč)` with the hint `0 = zdarma`, Poznámka.
  - "Zapsat nabíjení" button, disabled until the input is valid.
- Switching kind keeps date and note; each kind's inputs survive switching back and forth; no kWh prefill between kinds.
- Live preview:
  - Home: `51,74 kWh × 4,03 Kč/kWh = 208,51 Kč`
  - Public: `51,74 kWh za 494,95 Kč (9,57 Kč/kWh)`; free: `20,00 kWh zdarma`
- Price not set:
  - Doma: the button is disabled, with the hint `Nejdřív nastavte cenu za kWh` linking to Nastavení.
  - Veřejně: no hint, logging works.
- After logging: stay on Zápis, inputs cleared, date back to today, **kind and Home mode kept** for the app run (a fresh app start opens on Doma + Procenta baterie). No undo; corrections go through Měsíce. Toasts:
  - `Zapsáno doma: 51,74 kWh · 208,51 Kč`
  - `Zapsáno veřejně: 51,74 kWh · 494,95 Kč`; free: `Zapsáno veřejně: 20,00 kWh · zdarma`
- **First run**: a card `Máte zálohu?` offering "Obnovit ze zálohy" (file picker → import preview, [§6](#6-backup-and-import)).

### 5.2 Měsíce

- On top a big **current month card**:
  - `<Měsíc RRRR> · tento měsíc`, Month total Kč large, total kWh under it.
  - A Home / Public split bar (proportion by Kč).
  - A table `Doma | kWh | Kč`, `Veřejně | kWh | Kč`.
  - Tap → month detail.
  - Empty current month: `0,00 Kč`, `0,00 kWh`, grey empty bar, `Zatím žádné nabíjení.` instead of the table. When the month ends it moves into the list.
- Below, other months with Sessions, newest first. Each row: month name; total kWh (muted) + Month total on the right; split bar; the same Doma / Veřejně table. A month with only one kind still shows both rows (`0,00`). Tap → month detail.
- No statuses, no Payment actions.
- **Month detail** (full screen, back arrow):
  - Summary card: `Celkem` Kč large, kWh, split bar, the same Doma / Veřejně table.
  - One chronological list of the month's Sessions (date, then `created`), each row with a coloured left stripe by kind (Home = accent, Public = second colour).
    - Cost on the right of the date line (`zdarma` for 0).
    - Detail line:
      - Home pct: `20 → 80 % · 51,74 kWh · 4,03 Kč/kWh`
      - Home meter: `1250,5 → 1268,9 · 18,40 kWh · 4,03 Kč/kWh`
      - Home kwh: `51,74 kWh · 4,03 Kč/kWh`
      - Public: `38,40 kWh · 9,50 Kč/kWh · veřejně` (no Kč/kWh when free)
    - Note, and the "upraveno" marker if `updated`.
    - Tap → Session editor.
  - `Vyúčtování`: full-width primary button sticky at the bottom; shares the **Statement** CSV ([§7](#7-statement-csv)). Hidden when the month has no Sessions.

### 5.3 Session editor (full screen)

- Header: back arrow (= Zrušit, discards changes) + "Uložit" (disabled while the input is invalid).
- Card 1: **Doma / Veřejně** switch on top (as in Zápis), Datum, the kind's fields, Poznámka.
  - Home: mode switch + the mode's inputs.
  - Public: `Nabito (kWh)` + `Zaplaceno (Kč)` with the hint `0 = zdarma`.
- Card 2 `Platilo při zápisu`: price per kWh; in pct mode also capacity and losses. Home only, always visible and editable. Not filled from current Nastavení except by the prefill rules below.
- Prefill rules:
  - **Home → Public**: kWh prefilled from the Home calculation with the hint `Převzato z výpočtu Doma, zkontrolujte podle dokladu.`; amount empty and required (0 allowed).
  - **Public → Home**: mode Odečet with the Public kWh; price from current Nastavení (and cap/loss from the Battery when switched to pct), with the note `Cena převzata z Nastavení` / `Cena, kapacita a ztráty převzaty z Nastavení`.
  - A Home Session switched to pct without a cap/loss snapshot takes them from the Battery: `Kapacita a ztráty převzaty z Nastavení`. The values stay editable.
  - Switching back within the same edit restores the earlier values.
- "Smazat nabíjení": two-step.
- Sticky bottom panel, live while typing:
  - Line 1 (bold): `Nabíjení: 208,51 → 243,29 Kč (60,37 kWh)`; on a kind change `Nabíjení: Doma 208,51 Kč → Veřejně 494,95 Kč (51,74 kWh)`.
  - One line per touched month: month name, only the kinds whose sum changes, then always Celkem: `Prosinec 2026 Doma 600,00 → 391,49 Kč · Veřejně 364,80 → 859,75 Kč · Celkem 964,80 → 1 251,24 Kč`.
  - A date move to another month gives both months a line (old month first).
- After saving: sets `updated`, returns to the month detail, toast `Uloženo · Prosinec 2026: Celkem 964,80 → 1 251,24 Kč` (month move: both months, comma separated).

### 5.4 Auta

Removed in v2 (tab, list, Car editor, delete rules). The Battery lives in Nastavení ([§5.5](#55-nastavení)).

### 5.5 Nastavení

- One card **Nabíjení doma**:
  - `Cena za kWh` (Kč, včetně DPH) with the hint `Kolik platíte za 1 kWh v nízkém tarifu, včetně distribuce, poplatků a DPH. Stálé měsíční platby (jistič) nepočítejte.`
  - A group `Baterie (jen pro zápis v procentech)` with `Kapacita baterie (kWh)` and `Ztráty při nabíjení (%)`.
  - One shared **Uložit**, one note at the bottom: `Změna se týká jen nových nabíjení, zapsaná se nepřepočítají.`
- Validation: price > 0 and ≤ 2 dp, capacity 1–200, losses 0–50, decimal comma accepted. Uložit disabled while invalid, error line above it. A valid price is required even when only the Battery changes.
- Toast lists what changed: `Uloženo: cena 4,03 → 4,20 Kč/kWh, ztráty 12 → 10 %`; `Beze změny` when nothing changed.
- **Záloha** card:
  - Time of the last successful automatic Backup, or a warning if the last one failed.
  - "Sdílet zálohu".
  - "Obnovit ze zálohy".
- **Footer** below the cards (small, muted, centered), two lines:
  - `Nabito · verze 1.1 (2)`: `versionName` and `versionCode` of the installed APK, read at runtime; `Nabito · vývojová verze` in the browser.
  - `Vytvořil jiricmi`.

## 6. Backup and import

- **Primary storage**: `@capacitor/preferences`, one key holding the whole `Doc` as JSON. Read whole, write whole on every change, every read/write in `try/catch`. The app works with empty or unreadable storage (unreadable → error banner and no automatic overwrite until the user restores or confirms starting empty).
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
- **Automatic Backup**: after every successful change, write the document to `Documents/<app folder>/zaloha.json` (Filesystem `Directory.Documents`). Also write `zaloha-YYYY-MM.json` for the current calendar month (last state of the month), never pruned. A failed write doesn't block the change: it shows a toast and a warning in Nastavení. The last Backup time lives in a separate Preferences key, not in the document.
- **On-demand Backup**: "Sdílet zálohu" writes the JSON to the cache and opens the system share sheet (`@capacitor/share`).
- **Import** ("Obnovit ze zálohy", `<input type=file>`):
  1. Parse + migrate.
  2. Preview: `Nabíjení: 42 (doma 30, veřejně 12)` and `Období` (date range from–to).
  3. Confirm.
  4. Write the current data to `zaloha-pred-importem-YYYY-MM-DD-HHmmss.json`.
  5. **Replace** everything (never merge).
- After a reinstall the data comes back only through import from the file picker.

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

## 8. Done when: automated tests (Vitest)

Seams: domain core commands and queries through `src/core/index.ts` only.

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

17. Empty storage → v2 default document (Battery 77 / 12, price `null`).
18. Serialize → parse returns the same document.
19. Higher `schemaVersion`, wrong `format`, invalid JSON → rejected with a message.
20. Migration v1 → v2: Sessions become Home without `carId`, values unchanged; Battery from the last-used Car, or the first Car without Sessions; Payments and other Cars dropped; result validates.
21. Import preview: Session count with the Home / Public split, date range.

Statement CSV:

22. BOM, `;`, CRLF, decimal comma, `30.11.2026`, header with Druh, Detail per Home mode, Public row (effective price, empty when free), quoting.
23. Summary rows Doma / Veřejně / Celkem (0,00 for a missing kind).
24. File name `vyuctovani-2026-11.csv`; share text.

Removed with their code (v1): invoice price tests, Car tests (add / edit / delete / name uniqueness / usage / last used), Payment and Outstanding tests (mark paid, Vyrovnat, cancel, payment date, statuses).

## 9. Done when: README

How to enter the devShell, run the dev server (`npm run dev` in a desktop browser), run tests, build the APK with the release keystore, install/update via `adb install -r` (USB and Wi-Fi pairing), and back up the keystore. No publishing/hosting instructions.

## 10. Verify on device

Checked by hand on the phone (Android 11+), results noted in the implementation PR:

- [ ] Writing to `Documents/<app folder>/` works without any storage permission.
- [ ] `zaloha.json` survives uninstall.
- [ ] After reinstall the new install can restore from it via the file picker.
- [ ] After reinstall the new install can still write its automatic Backup there. A file owned by the old install may not be writable. If not, write under a new name or ask the user to pick/delete.
- [ ] `allowBackup="false"`: no Google Drive backup. Check what device-to-device transfer (Android 12+) does; restrict with `dataExtractionRules` if it copies data.
- [ ] `adb install -r` with the release key keeps the data (Preferences).
- [ ] An existing v1 install updates via `adb install -r`: Sessions show as Doma with unchanged costs, the Battery has the last-used Car's capacity/losses.
- [ ] Restoring an old v1 `zaloha-YYYY-MM.json` works.
- [ ] Share sheet shares the `.json` Backup and the `.csv` Statement (FileProvider / cache path).
- [ ] The CSV opens correctly in Czech Excel and Google Sheets (diacritics, columns, decimal comma).
- [ ] `<input type=file>` opens the system picker in the Capacitor WebView.
- [ ] Android back button behaves per [§5](#5-screens-and-navigation).
- [ ] Dark/light mode follows the system.
- [ ] Edge-to-edge: the tab bar and sticky panels aren't hidden under the system navigation bar / status bar.
- [ ] Layout works at 360 px width.
- [ ] Decimal keyboard on number fields and a comma is accepted.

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
| "How to publish on GitHub Pages" | README: build + ADB install | [ADR 0001](adr/0001-capacitor-apk-instead-of-pwa.md) |
| v1: home charging only, paying the supply owner | Home and Public Sessions, cost overview only; settlements outside the app | [Map v2](https://github.com/jiricmi/car-battery-pricing/issues/49), [Zápis layout](https://github.com/jiricmi/car-battery-pricing/issues/50) |
| v1: Payments, Outstanding (Zbývá zaplatit), month statuses, Vyrovnat | Removed; migration drops Payments | [Map v2](https://github.com/jiricmi/car-battery-pricing/issues/49), [v2 shape and migration](https://github.com/jiricmi/car-battery-pricing/issues/54), [ADR 0004](adr/0004-cost-overview-only-v2-drops-payments.md) |
| v1: Cars (Auta tab, Car editor, Car select, `carId`) | One Battery (cap, loss, no name) in Nastavení; migration keeps the last-used Car's values | [Car in Nastavení](https://github.com/jiricmi/car-battery-pricing/issues/53), [v2 shape and migration](https://github.com/jiricmi/car-battery-pricing/issues/54), [ADR 0004](adr/0004-cost-overview-only-v2-drops-payments.md) |
| v1: Month total in whole CZK | Month total and Home / Public sums with 2 dp, exact sums | [Map v2](https://github.com/jiricmi/car-battery-pricing/issues/49), [Měsíce and month detail](https://github.com/jiricmi/car-battery-pricing/issues/51) |
| v1: Invoice price calculator in Nastavení | Removed; price hint text instead | [Map v2](https://github.com/jiricmi/car-battery-pricing/issues/49), [Car in Nastavení](https://github.com/jiricmi/car-battery-pricing/issues/53) |
| v1: Statement with Auto column and `K úhradě` / `Zaplaceno dne` / `Rozdíl` rows | Druh column, Doma / Veřejně / Celkem rows | [Map v2](https://github.com/jiricmi/car-battery-pricing/issues/49) |

## Open points resolved in this spec

Gaps and contradictions found while assembling. Not decided on any ticket.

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
- Backup folder: `Documents/Nabijeni/`
