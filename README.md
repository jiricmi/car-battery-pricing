# car-battery-pricing

Offline Android app **Nabito** for logging electric car charging at home and at public chargers, and showing what it cost per month: Home Sessions priced at the night (low) tariff price, Public Sessions at the amount on the receipt.

When the receipt shows no amount, the app estimates it from the operator's price list and marks it as an estimate. Price lists (PRE, E.ON, ČEZ, Shell) are bundled with the app; it never downloads them, so they can be out of date. You can correct them and add new ones in Nastavení → Ceníky veřejného nabíjení. The Ceníky tab shows what an operator charges right now and until when standing at the charger is free.

Planning happens in [GitHub Issues](https://github.com/jiricmi/car-battery-pricing/issues/1); the detailed spec is [`docs/spec.md`](docs/spec.md), terms are in [`GLOSSARY.md`](GLOSSARY.md), decisions in [`docs/adr/`](docs/adr/).

The app is a TypeScript + Vite web app wrapped in a Capacitor APK. It is built and signed on the laptop, installed over ADB, and published only on [GitHub Releases](https://github.com/jiricmi/car-battery-pricing/releases) ([ADR 0001](docs/adr/0001-capacitor-apk-instead-of-pwa.md), [ADR 0005](docs/adr/0005-apk-on-github-releases.md)).

Issues are welcome; pull requests only after agreeing on them in an issue. See [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Install

Download the APK from the [latest release](https://github.com/jiricmi/car-battery-pricing/releases/latest) and open it on the phone. I make the app for myself: it comes as is, with no promise of support or updates.

- Needs Android 8 or newer on a 64-bit ARM phone (`arm64-v8a`). The UI is in Czech.
- Android asks you to allow installing from the browser or file manager you opened the APK with.
- The app is not registered for [Android developer verification](https://developer.android.com/developer-verification). Where Google enforces it (globally from 2027), the APK can only be installed over [ADB](#install-on-the-phone) or after turning on Android's one-time "advanced flow" for unverified apps.
- The app has no network access, so it can't tell you about a new version. On GitHub use *Watch → Custom → Releases*, or an app such as [Obtainium](https://github.com/ImranR98/Obtainium).
- Install a new version over the old one. **Uninstalling wipes the data**, so check you have a Backup first.

To check that an APK is mine, run `apksigner verify --print-certs <apk>`; the certificate SHA-256 must be:

```text
40c2af2f55e5c47be6e8b5d63c85e487db5fa0bce9dfe3ec6d6b3b55d97625e0
```

Licenses of the bundled libraries are in [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt).

## Disclaimer

The amounts the app calculates are indicative; check the numbers yourself. Who pays whom happens outside the app. The code is written with AI coding agents.

## Privacy

The APK requests no Android permissions, so it has no network access. Reading a Receipt ("Vyplnit z dokladu" in Zápis) uses Google ML Kit on the phone, and Google Play services then send anonymous usage metrics about it to Google, never the Receipt or the data in the app; the app itself still has no network access ([ADR 0003](docs/adr/0003-no-network-access-apk-requests-no-permissions.md)). Sessions and settings stay on the phone; they leave it only as a Backup or a Statement that you share yourself through the share sheet, or as the Backup written to a Backup folder you picked (e.g. on Google Drive, uploaded by the Drive app, not by Nabito). Why, and what this does and doesn't protect against: [ADR 0003](docs/adr/0003-no-network-access-apk-requests-no-permissions.md).

## Code layout

- `src/core/`: the domain core. Pure TypeScript, no DOM, no Capacitor; the main automatically tested module. Import it only through `src/core/index.ts`. The bundled price lists are in `src/core/price-lists.json`. Every change is a command in `src/core/commands/` (`(doc, rawInput, ctx) → { ok, doc } | { ok: false, error }`, never mutating); "now" and the ID generator come in through `ctx`.
- `src/adapters/`: thin wrappers around Capacitor plugins (back button, Preferences storage, Backup files and the share sheet in `files.ts`, Backup status and folder, the Backup folder plugin and its web stand-in in `backup-folder*.ts`, the Receipt OCR plugin and its web stand-in in `receipt-ocr*.ts`).
- `src/screens/`: the tab screens and full-screen pages. They read `ctx.app.doc` and change it only through `ctx.app.apply(command, input)`.
- `src/app/`: the shell (navigation stack, bottom tab bar), the app controller (load, apply command → persist → after-persist hooks → re-render), toasts and shared DOM helpers and styles. Destructive actions use `twoStepButton({ label, onConfirm })` from `src/app/two-step-button.ts`, never `confirm()`.
- Tests sit next to what they cover: the core's in `src/core/`, outside it only `src/app/keyboard-state.test.ts` (when the on-screen keyboard counts as open) and `scripts/check-csp.test.mjs` (the CSP check on sample builds). Everything else is checked by hand.
- `android/`: the generated Capacitor Android project. Exception: launcher icon and splash resources under `android/app/src/main/res/` are hand-maintained, not generated (see [Launcher icon](#launcher-icon)).

### Backup

After every change the after-persist hook in `src/app/auto-backup.ts` writes the whole document to `zaloha.json` and `zaloha-YYYY-MM.json` (current month, never pruned) in the **Backup folder**. Until the user picks one, that is the default `Documents/Nabijeni/` (Filesystem, `Directory.Documents`). "Vybrat složku pro zálohy" in Nastavení (or on Zápis at first run) opens the system folder picker; from then on every Backup file goes only to the picked folder (a Google Drive subfolder, a folder on the phone, anything the picker offers), never to `Documents/Nabijeni`. Uploading off the phone is the provider app's job; the app itself still has no network access ([ADR 0003](docs/adr/0003-no-network-access-apk-requests-no-permissions.md)). Picking a folder that already holds a different `zaloha.json` offers restoring from it or overwriting it, which is how the data comes back after a reinstall or on a new phone.

The picked folder is reached through a small local Capacitor plugin (Java, under `android/app/src/main/java/`) for the Storage Access Framework: `pick()` (`ACTION_OPEN_DOCUMENT_TREE` with a persistable read + write grant), `check(uri)`, `read(uri, name)`, `write(uri, name, text)` and `release(uri)`. It adds no Android permission; `npm run check:apk-permissions` catches it if it ever does. In `npm run dev` a web stand-in simulates the folder.

File names come from the core (`automaticBackupFiles`, `preImportBackupFile`, `sharedBackupFile`); write any of them to the Backup folder with `writeToBackupFolder(name, text)` from `src/app/auto-backup.ts` (which routes through `writeBackupFile` in `src/adapters/files.ts`). The picked folder (tree URI, display name, where it is) lives in Preferences under `backup.folder`, next to the Backup status (`backup.lastSuccessAt` / `backup.failedAt`, and for a picked folder `backup.failureKind`: `unavailable` or `write-failed`, from `check(uri)` after the failed write), never in the document. A reinstall wipes it with the grant, so the app starts on the default folder again. A failed write only warns (toast + a warning panel in Nastavení) and is retried on the next change and at app start. At app start a picked folder is checked first; unavailable (e.g. after device-to-device transfer) is flagged as `unavailable` so the panel asks for a new pick. In `npm run dev` the default-folder files land in the browser's IndexedDB and "Sdílet zálohu" downloads the file instead of opening a share sheet.

"Obnovit ze zálohy" (`src/app/restore.ts`; in Nastavení, on Zápis at first run as "Obnovit ze souboru", and in the unreadable-storage banner) picks a file, previews it (`backupSummary`) and on confirm runs `app.replace(restoreBackup, { text }, keepCopy)`: the current data (or the unreadable stored text) goes to `zaloha-pred-importem-….json` in the Backup folder first, unless there's nothing to lose (the default document), and if that copy fails nothing is replaced. The document is always replaced, never merged. It is blocked while a picked folder is unavailable. `app.replace` is the only change allowed while stored data is unreadable; the banner's "Začít s prázdnými daty" uses it with `startEmpty`.

### Reading a Receipt

"Vyplnit z dokladu" (Zápis → Veřejně) reads the text of a picked image or PDF through a second small local Capacitor plugin, `ReceiptOcr` (Java, next to the Backup folder one): `recognize({ data })` takes the file as base64 and returns the lines of text with their boxes, or fails with `password` or `unreadable`. It only reads, with the bundled ML Kit model, and adds no Android permission. In `npm run dev` a web stand-in returns a made-up Receipt for any file.

The APK is built for `arm64-v8a` only, because of the size of ML Kit's native libraries, so it doesn't install on 32-bit or x86 devices and emulators.

## Dev environment

Everything comes from the Nix flake: Node 24, JDK 21, the Android SDK (platform 37, build-tools 37.0.0, `adb`) and the TypeScript language server.

```sh
nix develop          # enter the devShell
npm install          # first time, or after package.json changes
```

The first `nix develop` downloads the Android SDK (a few hundred MB).

Capacitor 9 compiles with Java 21, so the devShell provides JDK 21 rather than JDK 17.

**Fallback without `androidenv`** (e.g. a newer SDK version nixpkgs doesn't have yet): download the Android [command-line tools](https://developer.android.com/studio#command-line-tools-only), unpack them to `~/Android/Sdk/cmdline-tools/latest/`, then:

```sh
export ANDROID_HOME=~/Android/Sdk
~/Android/Sdk/cmdline-tools/latest/bin/sdkmanager "platforms;android-37.0" "build-tools;37.0.0" "platform-tools"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
```

## Run in a desktop browser

```sh
npm run dev
```

Open the printed URL. Use the browser's device toolbar with a 360 px wide viewport to check the phone layout. The Escape key stands in for the Android back button.

## Tests and typecheck

```sh
npm test              # Vitest in plain Node: the domain core, keyboard detection, the CSP check
npm run test:watch
npm run typecheck     # tsc, plus a check that src/core imports neither the DOM nor Capacitor
npm run build         # typecheck, then vite build into dist/
npm run check:csp     # after build: dist/index.html has a strict Content-Security-Policy
```

CI (GitHub Actions) runs the build, `check:csp` and the tests on every push and pull request, with a read-only token and actions pinned to commit SHAs. A second job validates the Gradle wrapper and builds an unsigned debug APK for `check:apk-permissions` ([ADR 0003](docs/adr/0003-no-network-access-apk-requests-no-permissions.md)). Dependabot watches npm, GitHub Actions and Gradle. The signed release APK is built only locally, so the release keystore never leaves the laptop.

To run the permissions check locally (in the devShell, which provides `aapt2`):

```sh
npm run android:sync
(cd android && ./gradlew assembleDebug)
npm run check:apk-permissions     # or pass another APK path, e.g. the release APK
```

## Release keystore

The APK is always signed with our own release keystore, never the debug keystore. The keystore and its passwords live outside the repo. **Without this keystore no update can be installed over the existing app**; the app would have to be uninstalled, which wipes its data.

Create it once (keep the passwords in your password manager):

```sh
mkdir -p ~/.config/nabijeni && chmod 700 ~/.config/nabijeni
keytool -genkeypair -v -keystore ~/.config/nabijeni/nabijeni-release.jks \
  -alias nabijeni -keyalg RSA -keysize 4096 -validity 36500
```

The keystore is PKCS12, so the key password is the same as the keystore password. Then create `~/.config/nabijeni/keystore.properties` (absolute paths only, no `~`):

```properties
storeFile=/home/<you>/.config/nabijeni/nabijeni-release.jks
storePassword=<keystore password>
keyAlias=nabijeni
keyPassword=<key password>
```

```sh
chmod 600 ~/.config/nabijeni/keystore.properties
```

To keep the file elsewhere, point `NABIJENI_KEYSTORE_PROPERTIES` at it. A release build fails with a clear message if the file or one of its keys is missing.

**Back up the keystore**: copy `nabijeni-release.jks` (and `keystore.properties`, or the passwords) to at least one place off the laptop, e.g. an encrypted USB stick and your password manager's file attachments. Check the backup restores: `keytool -list -keystore <copy> -alias nabijeni`.

## Build the signed APK

```sh
npm run android:release
```

This builds the web app, syncs it into `android/` and runs `./gradlew assembleRelease`. The APK is `android/app/build/outputs/apk/release/app-release.apk`.

For an update, raise `versionCode` (and `versionName`) in `android/app/build.gradle` before building. Nastavení shows both at the bottom, read from the installed APK; `package.json` mirrors `versionName` but nothing reads it.

## Publish a release

Releases are built and signed on the laptop, never in CI ([ADR 0005](docs/adr/0005-apk-on-github-releases.md)).

1. Raise `versionCode` and `versionName`, merge to `main` and wait for CI.
2. Write the release notes in English, a few points about what changed for the user, e.g. in `.scratch/notes.md` (ignored by git).
3. On an up-to-date `main`, in the devShell, with `gh` logged in:

   ```sh
   npm run release -- .scratch/notes.md
   ```

   It checks that `main` is clean, pushed and green in CI and that the version is new, then runs the tests, builds the APK, checks it (CSP, permissions, certificate, version, license notices) and uploads it as a **draft**.
4. Install the APK with the `adb` command it prints and try it on the phone.
5. Publish the draft on GitHub. That creates the tag `v<versionName>`. Releases are immutable: a published APK can't be replaced, a fix needs a new version.

If the license notices are out of date (after a dependency update), run `npm run notices` and commit `THIRD_PARTY_NOTICES.txt`.

## Install on the phone

Enable **Developer options** on the phone (tap *Build number* 7 times) and turn on **USB debugging**.

**Over USB:**

```sh
adb devices                       # confirm the phone and accept the prompt on it
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

**Over Wi-Fi** (Android 11+, phone and laptop on the same network):

1. On the phone: *Developer options → Wireless debugging* → on → *Pair device with pairing code*.
2. On the laptop, with the IP, port and code shown in that dialog:

   ```sh
   adb pair <phone-ip>:<pairing-port>    # enter the pairing code
   adb connect <phone-ip>:<port>          # the port shown on the Wireless debugging screen
   adb install -r android/app/build/outputs/apk/release/app-release.apk
   ```

`adb install -r` replaces the app and keeps its data, as long as the APK is signed with the same release keystore.

## Launcher icon

The icon is a vector-only adaptive icon (minSdk 26, so no PNG launcher icons). Hand-written sources under `android/app/src/main/res/`, nothing generated:

- `drawable/ic_launcher_foreground.xml`: one bold N whose diagonal has the kink of a lightning bolt, scaled to 0.86, `#04170a`. Also used as the themed-icon (monochrome) layer on Android 13+, tinted by the system
- `values/ic_launcher_background.xml`: background colour `ic_launcher_background`, `#52cf72`, the same in light and dark
- `mipmap-anydpi-v26/ic_launcher.xml` and `ic_launcher_round.xml`: wire the layers together

The vectors use a 108 dp canvas. Launchers mask it to various shapes, so only the centred 66 dp safe zone (circle of radius 33 around 54,54) is always visible: keep the motif inside it.

The charging intro draws the same N; its outline is in `src/app/intro.ts`, so change both.

Splash: only the app's background colour. The launch theme (`AppTheme.NoActionBarLaunch` in `values/styles.xml`) uses colour `splash_background`, defined in `values/splash_background.xml` (light) and `values-night/splash_background.xml` (dark), matching `--bg` in `src/style.css`. On Android 12+ the theme sets an empty icon (`drawable/splash_icon_empty.xml`), as the system would show the launcher icon; Android 8–11 shows the plain colour. The window and the WebView (`MainActivity.java`) have the same colour until the page draws.

On the first start of the day the app then plays the charging intro (`src/app/intro.ts`, when: `src/core/intro.ts`, [spec §5.6](docs/spec.md#56-launcher-icon-and-start)). The day it last played is in Preferences under `intro.lastPlayed`. To see it again in `npm run dev`, delete `CapacitorStorage.intro.lastPlayed` from the browser's localStorage; it needs at least one Session.
