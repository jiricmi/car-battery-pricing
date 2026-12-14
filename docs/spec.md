# Spec: charging cost tracker

Offline Android app for logging EV charging **Sessions** on someone else's electricity supply and paying the supply owner at the night-tariff **Price per kWh**. Single user, one phone, no backend, data never leaves the phone except as a file the user shares.

Terms in **bold** are defined in [`GLOSSARY.md`](../GLOSSARY.md). Decisions behind this spec: [Map: charging cost tracker](https://github.com/jiricmi/car-battery-pricing/issues/1). This spec supersedes the map's original brief wherever they differ ([Superseded parts of the brief](#superseded-parts-of-the-brief)).

## 1. Platform and toolchain

- **Capacitor APK** (Capacitor 8), installed and updated from the laptop via ADB (`adb install -r`, USB or Wi-Fi). No hosting of any kind. [ADR 0001](adr/0001-capacitor-apk-instead-of-pwa.md)
- Signed with our own **release keystore**, kept outside the repo and backed up. Never the debug keystore.
- **TypeScript** (`strict: true`) + **Vite** (`vanilla-ts`, no UI framework, no PWA plugin). `dist/` = Capacitor `webDir`. `npm run build` = `tsc --noEmit && vite build`. [ADR 0002](adr/0002-typescript-vite-instead-of-no-build.md)
- **Dev environment**: `flake.nix` devShell with Node 24, JDK 21 (Capacitor 8 compiles with Java 21), Android SDK (nixpkgs `androidenv`; fallback: manual `cmdline-tools`), `adb`, TS language server. No ESLint; Prettier optional.
- **Tests**: Vitest, pure domain logic only (no DOM, no Capacitor imports in tested modules). UI and Android build verified by hand ([§10](#10-verify-on-device)).
- **CI**: GitHub Actions on push and pull request, read-only token, actions pinned to commit SHAs: job `web`: `npm run build` (typecheck + bundling), Vitest; job `android`: Gradle wrapper validation, an unsigned debug APK (JDK 21, no keystore, no secrets) and a check that it requests no permissions. Dependabot watches npm, GitHub Actions and Gradle. The signed release APK is built only locally (signing key stays off CI).
- Capacitor plugins: `@capacitor/preferences`, `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/app` (back button).
- `AndroidManifest.xml`: `android:allowBackup="false"`; no permissions at all, `INTERNET` and any library-added permission removed with `tools:node="remove"`. [ADR 0003](adr/0003-no-network-access-apk-requests-no-permissions.md)

## 2. General UI rules

- Whole UI in Czech. Numbers via `Intl.NumberFormat("cs-CZ")`.
- Number inputs accept a decimal comma or a dot (`inputmode="decimal"`), stored as numbers.
- Light/dark mode follows the system (`prefers-color-scheme`). Responsive from 360 px width.
- No `confirm()` / `alert()`. Destructive actions use a **two-step button**: first tap changes the text to "Opravdu smazat?", second tap deletes, it reverts after 4 s.
- Feedback via short toasts.
- Money display:
  - **Session** cost: 2 decimals (`208,51 Kč`).
  - **Month total**, **Outstanding**, **Payment** amount, differences: whole CZK (`209 Kč`).
  - kWh: 2 decimals. **Price per kWh**: 2 decimals (`4,03 Kč/kWh`).

## 3. Data model

One versioned JSON document, used both as primary storage and as the **Backup** format.

```ts
type Doc = {
  format: "car-battery-pricing";
  schemaVersion: 1;
  savedAt: string;            // ISO timestamp of the write
  settings: { price: number | null };   // Price per kWh, CZK incl. VAT; null until set
  cars: Car[];
  sessions: Session[];
  payments: Payment[];
};

type Car = {
  id: string;                 // crypto.randomUUID()
  name: string;               // non-empty, unique case-insensitive
  cap: number;                // usable battery capacity, kWh, 1–200
  loss: number;               // Charging losses, %, 0–50
};

type Session = {
  id: string;
  date: string;               // "YYYY-MM-DD", day charging started → its month
  carId: string;              // always set, every mode
  kwh: number;                // derived from inputs, rounded to 2 dp
  price: number;              // snapshot of Price per kWh at logging
  note: string;
  created: string;            // ISO timestamp
  updated?: string;           // ISO timestamp of the last edit ("upraveno" marker)
} & (
  | { mode: "pct"; p1: number; p2: number; cap: number; loss: number }  // cap/loss snapshot
  | { mode: "kwh" }                                                     // kwh entered directly
  | { mode: "meter"; start: number; end: number }
);

type Payment = {
  month: string;              // "YYYY-MM", at most one Payment per month
  date: string;               // "YYYY-MM-DD", default today, editable
  amount: number;             // whole CZK = Month total at the time of marking
};
```

Rules:

- **Snapshots**: a Session stores `price` (and `cap`/`loss` in pct mode) when logged. Changing Settings or a Car never changes existing Sessions.
- Price per kWh is one per supply (not per Car), at most 2 decimals.
- A Car referenced by any Session can't be deleted. Editing a Car only affects new Sessions.
- Empty storage → a document with the default Car "Moje auto", 77 kWh, 12 %, `price: null`.
- No automatic pruning. Old data is never deleted except by the user (a single Session, an unused Car, a Payment).

## 4. Calculations (domain rules)

- **pct** (main and default mode): `kwh = round2((p2 − p1) / 100 × cap × (1 + loss / 100))`, valid only when `0 ≤ p1 < p2 ≤ 100`.
- **kwh** (Odečet): `kwh` entered directly, valid when `> 0`.
- **meter** (Elektroměr od–do): `kwh = round2(end − start)`, valid only when `end > start ≥ 0`.
- **Session cost** = `kwh × price`, using the stored (2 dp) `kwh`. Never rounded for computing, only for display.
- **Month total** = `Σ(kwh × price)` over the month's Sessions, rounded **once** to whole CZK.
- **Month difference** = Month total − Payment.amount (no Payment → the month is unpaid, difference = Month total).
- **Outstanding** = Σ over all months of (Month total − paid). An overpaid month lowers it. If it's negative overall, show it as "Přeplaceno X Kč".
- Rounding: half away from zero, computed so that binary float error can't flip it (e.g. via integer haléře or an epsilon). `round2` likewise.
- **Invoice price calculator**: night-tariff items in CZK/MWh: silová elektřina NT, distribuce NT, systémové služby, daň z elektřiny, ostatní. `price = round2(Σ × (VAT ? 1.21 : 1) / 1000)`. The toggle "Ceny jsou bez DPH" is on by default. Fixed monthly fees aren't entered. Calculator inputs aren't stored.
- A Session's `date` can't be in the future.

## 5. Screens and navigation

Bottom tab bar: **`Zápis | Měsíce | Auta | Nastavení`**. App opens on **Zápis**. The tab bar is hidden in full-screen editors (Car, Session) and the month detail, which have a back arrow.

**Android back button**: editor/detail → one level up, unsaved changes discarded (= Zrušit); another tab → Zápis; on Zápis → exits the app.

### 5.1 Zápis

- Top line: "Tento měsíc: X kWh · Y Kč" (current month's kWh and Month total).
- Form:
  - Mode switch: **Procenta baterie** (default) / **Odečet** / **Elektroměr od–do**.
  - Date (default today).
  - Car `<select>` showing `name (cap kWh)`. Default = the Car of the last logged Session (by `created`). The last option "＋ Přidat auto…" opens the new-Car editor; after saving it returns with the new Car selected.
  - The mode's inputs and a note.
  - Live preview "X kWh × Y Kč/kWh = Z Kč".
  - "Zapsat nabíjení" button, disabled until the input is valid.
- If the price isn't set: the button is disabled, with the hint "Nejdřív nastavte cenu za kWh" linking to Nastavení.
- After logging: stay on Zápis, form cleared (date back to today, Car stays selected), toast "Zapsáno: 51,74 kWh · 208,51 Kč". No undo; corrections go through Měsíce.
- **First run** (empty storage, no Sessions): a card offering "Obnovit ze zálohy" (file picker → import preview, [§6](#6-backup-and-import)), next to the default Car "Moje auto".

### 5.2 Měsíce

- Big "Zbývá zaplatit" (Outstanding) on top.
- Months newest first. A month is listed if it has Sessions or a Payment.
- Each row shows kWh, Month total and a status:
  - `Nezaplaceno`
  - `Zaplaceno`
  - `Doplatit X Kč` (edited up after Payment)
  - `Přeplaceno X Kč` (edited down after Payment)
- **Month detail** (tap a row; full screen, back arrow):
  - Its Sessions sorted by date then `created`. Each row: date, Car, pct `20 → 80 %` / meter `1250,5 → 1268,9`, `kWh × price = cost`, note, "upraveno" marker if `updated`. Tap → Session editor.
  - "Vyúčtování": share the **Statement** CSV ([§7](#7-statement-csv)). Hidden when the month has no Sessions.
  - No Payment:
    - "Označit jako zaplacené" with a date field (default today).
    - Creates Payment {month, date, amount = current Month total}.
    - Hidden when the month has no Sessions.
  - With a Payment:
    - Shows "Zaplaceno <date>: <amount> Kč"; the date is editable.
    - Shows the difference if non-zero.
    - "Vyrovnat" (shown only on `Doplatit`): sets `amount` = current Month total and `date` = today (editable). See [Open points](#open-points-resolved-in-this-spec).
    - "Zrušit platbu": two-step, deletes the Payment.

### 5.3 Session editor (full screen)

- Header: back arrow (= Zrušit, discards changes) + "Uložit" (disabled while the input is invalid).
- Card 1:
  - Date and Car `<select>`.
  - Mode switch and the mode's inputs.
  - Note.
- Card 2 "Platilo při zápisu": price per kWh; in pct mode also capacity and losses.
  - Always visible and editable.
  - Never filled from current Settings.
- **Changing the Car**:
  - Takes capacity and losses from the newly selected Car.
  - Shows a note "Kapacita a ztráty převzaty z auta X"; the values stay editable.
  - Price is untouched.
- **Switching to pct mode** on a Session that has no cap/loss snapshot: takes them from the Session's Car, with the same note.
- "Smazat nabíjení": two-step.
- Sticky bottom panel, live while typing:
  - `Nabíjení: 208,51 → 243,29 Kč (60,37 kWh)`
  - `<Měsíc> K úhradě: 565 → 600 Kč · zaplaceno 565 → doplatit 35 Kč` (or `přeplaceno X Kč` / `beze změny proti platbě`)
  - Without a Payment: just the Month total change.
  - If the date moves the Session to another month, both months' changes are shown.
- After saving: sets `updated`, returns to the month detail, toast `Uloženo · K úhradě 565 → 600 Kč`.

### 5.4 Auta

- List of Cars. Each row: name, `cap kWh · loss %`, number of Sessions and total kWh, "naposledy použité" marker.
- "+ Přidat auto".
- **Car editor** (full screen, back arrow):
  - Fields: name, capacity (kWh), losses (%).
  - Note "Změna se týká jen nových nabíjení, stará se nepřepočítají".
  - Uložit / Zrušit, plus the Car's history (Sessions, kWh).
- Validation: non-empty name, unique (case-insensitive), capacity 1–200, losses 0–50, decimal comma accepted.
- Delete:
  - Car used by any Session → button disabled with "Nelze smazat: auto je použité u N nabíjení".
  - Unused Car → two-step "Smazat".
  - The last remaining Car can't be deleted.

### 5.5 Nastavení

- **Cena za kWh** + "Uložit". Collapsible invoice price calculator ([§4](#4-calculations-domain-rules)); "Použít tuto cenu" puts the result into the price field (still needs Uložit).
- **Záloha** section:
  - Time of the last successful automatic Backup, or a warning if the last one failed.
  - "Sdílet zálohu".
  - "Obnovit ze zálohy".

## 6. Backup and import

- **Primary storage**: `@capacitor/preferences`, one key holding the whole `Doc` as JSON. Read whole, write whole on every change, every read/write in `try/catch`. The app works with empty or unreadable storage (unreadable → error banner and no automatic overwrite until the user restores or confirms starting empty).
- **Not** WebView `localStorage`/IndexedDB (transient per Capacitor) and not SQLite.
- **Migrations**: on every load (storage and import) run the chain v1 → v2 → … → current.
  - A higher `schemaVersion` than the app knows → rejected: "Záloha je z novější verze aplikace".
  - Wrong `format` or invalid JSON → rejected.
  - No import of the original brief's `settings/session/paid` format.
- **Automatic Backup**: after every successful change, write the document to `Documents/<app folder>/zaloha.json` (Filesystem `Directory.Documents`). Also write `zaloha-YYYY-MM.json` for the current calendar month (last state of the month), never pruned. A failed write doesn't block the change: it shows a toast and a warning in Nastavení. The last Backup time lives in a separate Preferences key, not in the document.
- **On-demand Backup**: "Sdílet zálohu" writes the JSON to the cache and opens the system share sheet (`@capacitor/share`).
- **Import** ("Obnovit ze zálohy", `<input type=file>`):
  1. Parse + migrate.
  2. Preview: counts of Cars / Sessions / Payments, date range from–to.
  3. Confirm.
  4. Write the current data to `zaloha-pred-importem-YYYY-MM-DD-HHmmss.json`.
  5. **Replace** everything (never merge).
- After a reinstall the data comes back only through import from the file picker.

## 7. Statement CSV

- "Vyúčtování" in the month detail. File `vyuctovani-YYYY-MM.csv`, written to the cache and shared via the share sheet together with the text `Nabíjení listopad 2026: 123,45 kWh, 498 Kč` (kWh total, Month total).
- Format:
  - Separator `;`, decimal comma, no thousands separator.
  - UTF-8 **with BOM**, CRLF line endings.
  - Dates `30.11.2026`.
  - RFC 4180 quoting for fields containing `;`, `"` or a newline.
- Header and one row per Session, sorted by date then `created`:
  `Datum;Auto;Způsob;Detail;kWh;Cena za kWh;Částka;Poznámka`
  - Způsob: `Procenta baterie` / `Odečet` / `Elektroměr od–do`
  - Detail:
    - pct `20 → 80 % · 77 kWh · ztráty 12 %` (snapshot values)
    - meter `1250,5 → 1268,9`
    - kwh empty
  - kWh 2 dp, Cena za kWh 2 dp, Částka 2 dp.
- After an empty row:
  - `Celkem` (Σ kWh, Σ Částka 2 dp)
  - `K úhradě` (Month total, whole CZK)
  - If the month has a Payment: `Zaplaceno dne` (date + amount) and `Rozdíl`.

## 8. Done when: automated tests (Vitest)

Calculations:

1. pct 20 → 80 %, cap 77, loss 12 % → **51,74 kWh**; at 4,03 → cost **208,5122** (shown 208,51 Kč), Month total of that alone **209 Kč**; at 4,50 → 232,83 → **233 Kč**.
2. pct 80 → 20 %, 50 → 50 %, p1 < 0, p2 > 100 → invalid, nothing is logged.
3. meter 1250,5 → 1268,9 → **18,40 kWh**; end ≤ start → invalid.
4. kwh mode: 0 or negative → invalid.
5. Invoice 2500 + 271,40 + 170 + 28,30 + 0 CZK/MWh, excl. VAT → **3,59 Kč/kWh**; with VAT toggle off → **2,97**.
6. Number parsing: `"4,03"` and `"4.03"` → 4.03; empty / `"abc"` → invalid.

Snapshots and editing:

7. Changing the price after logging doesn't change earlier Sessions' price, cost or Month total.
8. Changing a Car's cap/loss doesn't change earlier Sessions.
9. Editing a pct Session's inputs recalculates `kwh` from the Session's snapshot cap/loss, not the Car's current ones.
10. Changing the Car in an edit takes the new Car's cap/loss, keeps the price.

Month total, Payment, Outstanding:

11. Two Sessions of 25,93 kWh at 4,03 (104,4979 each) → Month total **209 Kč**, not 104 + 104 = 208.
12. A Session dated 2026-11-30 belongs to 2026-11.
13. Marking a month as paid stores amount = Month total and lowers Outstanding by it.
14. Editing a paid month up by 35 Kč → `Doplatit 35 Kč`, Outstanding +35; "Vyrovnat" → difference 0.
15. Editing a paid month down → `Přeplaceno X Kč`, Outstanding −X (Outstanding can go negative).
16. Cancelling a Payment → the month is unpaid again.

Cars:

17. A Car used by a Session can't be deleted; the last Car can't be deleted; duplicate name (case-insensitive) and out-of-range cap/loss are rejected.

Backup:

18. Empty storage → default document with "Moje auto" 77 kWh / 12 %, price `null`.
19. Serialize → parse returns the same document (export followed by import = same data).
20. Higher `schemaVersion`, wrong `format`, invalid JSON → rejected with a message.
21. Import preview: counts and date range.

Statement CSV:

22. BOM, `;`, CRLF, decimal comma, `30.11.2026` dates, header row, Detail per mode, quoting of a note with `;` / `"` / newline.
23. Summary rows; `Zaplaceno dne` + `Rozdíl` only with a Payment.
24. File name `vyuctovani-2026-11.csv`; share text.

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
- [ ] Share sheet shares the `.json` Backup and the `.csv` Statement (FileProvider / cache path).
- [ ] The CSV opens correctly in Czech Excel and Google Sheets (diacritics, columns, decimal comma).
- [ ] `<input type=file>` opens the system picker in the Capacitor WebView.
- [ ] Android back button behaves per [§5](#5-screens-and-navigation).
- [ ] Dark/light mode follows the system.
- [ ] Edge-to-edge: the tab bar and sticky panels aren't hidden under the system navigation bar / status bar.
- [ ] Layout works at 360 px width.
- [ ] Decimal keyboard on number fields and a comma is accepted.

## Superseded parts of the brief

| Brief | Now | Why |
|---|---|---|
| Static web app, vanilla JS, no build, PWA, GitHub Pages | Capacitor APK via ADB, TS + Vite | [ADR 0001](adr/0001-capacitor-apk-instead-of-pwa.md), [ADR 0002](adr/0002-typescript-vite-instead-of-no-build.md) |
| `localStorage` | Capacitor Preferences, one versioned document + automatic Backup file | [Storage and backup format](https://github.com/jiricmi/car-battery-pricing/issues/7) |
| `settings {price, cap, loss}` | `settings {price}` + Cars | [Data model revision](https://github.com/jiricmi/car-battery-pricing/issues/8) |
| `paid = {month: true}` | Payment {month, date, amount} | [Data model revision](https://github.com/jiricmi/car-battery-pricing/issues/8) |
| mode `"reading"` (from–to) | mode `"meter"` | [Data model revision](https://github.com/jiricmi/car-battery-pricing/issues/8) |
| Sessions only deletable | Sessions editable | [Session editing UI](https://github.com/jiricmi/car-battery-pricing/issues/10) |
| Session cost shown in whole CZK | Session cost 2 dp; only Month total in whole CZK | [Open points](#open-points-resolved-in-this-spec) |
| Single page | Tabs `Zápis / Měsíce / Auta / Nastavení` | [Screen structure and navigation](https://github.com/jiricmi/car-battery-pricing/issues/12) |
| Delete button in the month list | Delete in the Session editor | [Session editing UI](https://github.com/jiricmi/car-battery-pricing/issues/10) |
| "Data survives a page reload" | Survives app restart and `adb install -r` (device check) | Platform change |
| "How to publish on GitHub Pages" | README: build + ADB install | [ADR 0001](adr/0001-capacitor-apk-instead-of-pwa.md) |

## Open points resolved in this spec

Gaps and contradictions found while assembling. Not decided on any ticket:

1. **Session cost display**:
   - The brief shows it in whole CZK.
   - But the Month total rounding rule (sum unrounded, round once) makes whole-CZK Session costs not add up (104 + 104 ≠ 209).
   - Session cost is therefore shown with 2 dp everywhere (toast, lists, editor, CSV).
   - Only Month total / Outstanding / Payment are whole CZK.
2. **Settling a difference after Payment**:
   - One Payment per month with a fixed amount, and partial payments are out of scope.
   - So `Doplatit X Kč` had no way to clear.
   - Added "Vyrovnat", which sets the Payment to the current Month total.
   - Overpayment needs no action; it lowers Outstanding.
3. **`Přeplaceno X Kč` month status**: added; the screen-structure ticket only listed Nezaplaceno / Zaplaceno / Doplatit.
4. **Switching an existing Session to pct mode**: takes cap/loss from its Car (same as changing the Car).
5. **Session cost uses the stored 2 dp kWh**, so the CSV columns multiply out.
6. **Price per kWh unset on first run**: logging is disabled until it's set (no made-up default price).
7. **Smaller rules**:
   - Date not in the future.
   - The last Car can't be deleted.
   - A month with no Sessions can't be marked paid.
   - Negative Outstanding is shown as "Přeplaceno".
   - Last Backup time stored outside the document.
   - A failed automatic Backup only warns.
8. **App name / `appId` / Backup folder**: see [§11](#11-identity).

## 11. Identity

- App name (launcher): **Nabíjení**
- `appId`: `io.github.jiricmi.carbatterypricing`
- Backup folder: `Documents/Nabijeni/`
