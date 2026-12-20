# Automatic Backup off the phone without a server or INTERNET

Research for issue [#89](https://github.com/jiricmi/car-battery-pricing/issues/89), part of the map issue [#88](https://github.com/jiricmi/car-battery-pricing/issues/88). Researched on 2026-12-20. The decision is ticket [#90](https://github.com/jiricmi/car-battery-pricing/issues/90); this file gives facts only.

**Question:** How can the app copy its Backup off the phone **automatically** (after a one-time opt-in), with no server of our own and without the app requesting `INTERNET` ([ADR 0003](../adr/0003-no-network-access-apk-requests-no-permissions.md))? For each option: does it work for this app, what does the user do once, what happens on reinstall and on a new phone, and what does it cost to build.

**Markers:** **[V]** = verified against the linked primary source (Android docs, AOSP source pinned to a commit, Google help pages, plugin source). **[I]** = inferred from verified facts, or from secondary sources only; check on the device.

**App facts this relies on** (from the repo, `main` at `f911bff`):

- Capacitor is **9.2** (`package.json`, spec §1), not 8. `targetSdkVersion = 37`, `minSdkVersion = 26` (`android/variables.gradle`).
- `android:allowBackup="false"`; the built APK requests no permissions (`AndroidManifest.xml`, CI check).
- The whole document lives in one `@capacitor/preferences` key. On Android that's the `SharedPreferences` file `CapacitorStorage` [V][cap-prefs].
- The automatic Backup writes `Documents/Nabijeni/zaloha.json` and `zaloha-YYYY-MM.json` through `@capacitor/filesystem` with `Directory.Documents` (`src/adapters/files.ts`).

## TL;DR

- **No option needs `INTERNET` in our APK.** Android's backup transport, the Google Drive app and sync apps do the upload in their own processes. SAF needs no permission [V][saf]. Auto Backup needs no permission: it's a manifest attribute (none listed in [V][autobackup]).
- **SAF to Google Drive works for a single file, and probably not for a folder.** `ACTION_CREATE_DOCUMENT` / `ACTION_OPEN_DOCUMENT` return a persistable read/write grant [V][aosp-intent]. The app can then overwrite that file after every change for as long as the grant lasts. For a folder (`ACTION_OPEN_DOCUMENT_TREE`), the system picker hides every root without `FLAG_SUPPORTS_IS_CHILD` [V][docsui]. Developer forums report that Drive's root doesn't offer folder picking [I][cryptomator][so-drive-tree]; check on the device. With one file only, the monthly files can't go to Drive automatically. Drive keeps old versions of an overwritten file for 30 days or 100 versions [V][drive-versions].
- **Auto Backup (Backup by Google One) is the only option that restores by itself**, but it is the weakest on frequency and visibility. It runs about once a day, only when the phone is idle, on Wi-Fi (or mobile data if the user allows it) and charging. It keeps only the latest backup, 25 MB per app [V][autobackup][aosp-bmc]. The app can't check whether backup is switched on (`isBackupEnabled()` is a system API) [V][aosp-bm]. AOSP restores at **any** fresh install, `adb install` included, with no installer check [V][autobackup][aosp-iph][aosp-restoreAtInstall]. Google's Pixel transfer page says app data transfers "if the app was downloaded or purchased through Google Play Store" [V][pixel-transfer]. Whether Google's (closed) backup transport backs up and restores a **sideloaded** app is not documented. This is the biggest open question for the device.
- **A SAF tree grant on `Documents/Nabijeni` should also fix today's bug** [I]. The write goes through `ExternalStorageProvider`, which holds `MANAGE_EXTERNAL_STORAGE` and opens the file by its internal path [V][aosp-esp-manifest][aosp-esp][aosp-fsp]. So who "owns" the file in MediaStore shouldn't matter. On its own it doesn't get the Backup off the phone. A full uninstall drops every persisted grant [V][aosp-bc], so after a reinstall the user picks the folder again.
- **`@capacitor/filesystem` can't write to a `content://` URI** (`writeFile` → `NotSupportedForContentScheme`) [V][ion-ctl][ion-ext]. Neither of the two maintained picker plugins (Capawesome, Capgo) calls `takePersistableUriPermission` [V][capawesome-picker][capgo-picker]. Any SAF option therefore needs a small local Capacitor plugin in `android/app` (Capacitor supports these without an npm package [V][cap-custom]).
- **Third-party folder-sync apps** (FolderSync, Autosync, Syncthing-Fork) can push `Documents/Nabijeni` anywhere. That needs no app code, but each user has to install and configure another app, which then holds broad storage access [I]. The official Syncthing Android app was discontinued in Dec 2024 [V][syncthing].

## 1. Storage Access Framework → Google Drive

| Aspect | Finding |
|---|---|
| Permissions | SAF "doesn't require any system permissions" [V][saf]. The `INTERNET` / no-permissions CI check stays green [I]. |
| Single file | `ACTION_OPEN_DOCUMENT`: "All selected documents are returned to the calling application with persistable read and write permission grants", kept across reboots with `takePersistableUriPermission` [V][aosp-intent]. `ACTION_CREATE_DOCUMENT` returns "a newly created document … or … an existing document" [V][aosp-intent]. It "can't overwrite an existing file": a second create with the same name gives `name(1)` [V][saf]. So the app creates the file once and then rewrites it through the same URI. |
| Folder | `ACTION_OPEN_DOCUMENT_TREE` grants "access to all of the files and sub-directories" [V][saf]. DocumentsUI excludes roots without `FLAG_SUPPORTS_IS_CHILD` in tree mode [V][docsui][docsui-root]. Forums (2019–2021) report that Drive doesn't appear when picking a folder [I][cryptomator][so-drive-tree]. Pixel ships Google's build of DocumentsUI, not AOSP's [I]. **To verify on device.** |
| Overwrite | `openFileDescriptor(uri, "w")` is the documented way to edit in place [V][saf]. But "'w' may or may not truncate", depending on the provider. Use `"wt"`, or the one-argument `openOutputStream(Uri)`, which truncates on the client side [V][cr]. Check `Document.FLAG_SUPPORTS_WRITE`, not `DocumentFile.canWrite()` [V][saf]. |
| How long the grant lasts | Survives reboots [V][cr]. It is lost if the document "is moved or deleted" [V][saf] and on a **full uninstall**: `removeUriPermissionsForPackage(…, persistable=true…)` runs when `removed && !replacing` [V][aosp-bc]. An `adb install -r` update keeps it [I] (`replacing`). Limit: 512 persisted grants per app [V][aosp-ugms]. |
| When the app writes | The app writes right after a change, while it's in the foreground. No background job needed [I]. `ContentResolver` binds Drive's provider in the Drive process [I]. |
| Offline, upload delay, conflicts | Not documented for Drive's provider (closed source). Likely Drive caches the write locally and uploads later [I]. With a single phone writing a single file, conflicts are unlikely [I]. Drive keeps earlier versions: "might be permanently deleted after 30 days or if there are 100 newer versions" [V][drive-versions]. **To verify on device:** write in airplane mode, reconnect, look at the file in Drive on the web. |
| User does once | Opt in → system picker → Drive → pick or create `zaloha.json` (or a folder, if Drive allows it) [I]. |
| Reinstall | The grant is gone [V][aosp-bc]. The user restores through the existing "Obnovit ze zálohy" picker (Drive appears there for reading [I]) and picks the Drive file again to switch the off-phone Backup back on [I]. |
| New phone | Sign in to Google, install the APK, restore from the Drive file, pick it again [I]. Works without any Google backup setting [I]. |
| Monthly / pre-import files | With a single-file grant, every additional Drive file needs its own picker run, so it isn't automatic [I]. A tree grant (if Drive supports it) can create files with `DocumentsContract.createDocument` [I]. |
| Build cost | A local plugin of about 100–200 lines of Java/Kotlin: launch the picker, `takePersistableUriPermission`, write UTF-8 with `"wt"`, report "grant missing / file gone / write failed". Plus TS glue, Nastavení UI and spec/ADR changes [I]. `@capacitor/filesystem` can't do the write [V][ion-ctl][ion-ext]. `@capawesome/capacitor-file-picker` 9.0.0 and `@capgo/capacitor-file-picker` 9.0.3 open `ACTION_OPEN_DOCUMENT_TREE` but never take a persistable grant and have no "write text to URI" method [V][capawesome-picker][capgo-picker]. |

## 2. Android Auto Backup ("Backup by Google One")

| Aspect | Finding |
|---|---|
| What it is | The system uploads app data "to the user's Google Drive", into a private folder that the user and other apps can't read. 25 MB per app, not counted in the Drive quota. "Only the most recent backup is stored." End-to-end encrypted on Android 9+ with the screen lock [V][autobackup]. |
| What's included | Shared preferences, `getFilesDir()`, databases, `getExternalFilesDir()`. Cache and no-backup dirs are excluded. "You can't back up files outside these locations" [V][autobackup], so `Documents/Nabijeni` is **not** included, but `CapacitorStorage.xml` (the whole document) is [V][autobackup][cap-prefs]. WebView data under the app dir is included unless excluded [I]. |
| Enabling | `android:allowBackup="true"`. For targetSdk ≥ 31, rules go in `android:dataExtractionRules` (`<cloud-backup>`, `<device-transfer>`). `disableIfNoEncryptionCapabilities` blocks unencrypted uploads [V][autobackup][a12backup]. |
| Frequency | Runs when backup is enabled on the device, at least 24 h have passed, the device is idle, and it's on Wi-Fi (unless mobile-data backup is on): "roughly every night, but a device might never back up" [V][autobackup]. AOSP defaults: full backup every 24 h, needs charging and an unmetered network [V][aosp-bmc]. Settings can override these [I]. Foreground apps are skipped by default [V][autobackup]. Expect to lose up to about a day of changes [I]. |
| The app's view | The app can't read whether backup is on: `BackupManager.isBackupEnabled()` is `@SystemApi` and needs `BACKUP` [V][aosp-bm]. So Nastavení can't show a reliable "off-phone Backup OK". A custom `BackupAgent` gets `onQuotaExceeded` / `onRestoreFinished` callbacks [V][autobackup]. |
| User does once | Turn on Backup on the phone (Settings → Google services → All services → Backup) [V][g-backup][testbackup]. Signed in with a Google account [V][testbackup]. In the app there's nothing to do. "Opt-in" in the map's sense would be the system toggle, not an app switch [I]. |
| Restore on reinstall | "Data is restored whenever the app is installed, whether from the Play Store, during device setup …, or by running `adb` install", before first launch [V][autobackup]. AOSP: `restoreAndPostInstall` asks the Backup Manager for every non-update install, whatever the installer [V][aosp-iph]. `restoreAtInstall` skips only when there is no restore set, no transport, or `mAutoRestore` (the "Automatic restore" setting [I]) is off [V][aosp-restoreAtInstall]. The signatures stored with the backup must match the installed app (`signaturesMatch()`) [V][aosp-sig] (the release key is stable, spec §1). `adb install -r` (update) doesn't restore [V][aosp-iph]. |
| New phone | The setup wizard picks a backup set as the "ancestral dataset". Later installs can restore from it ("If the user didn't go through the device setup wizard, then the device can restore only from its own backups") [V][autobackup][aosp-restoreAtInstall]. Setup reinstalls Play apps only, so our APK is installed afterwards with `adb install`, and that restores from the ancestral set [I]. Google: app data from another Android "will transfer if the app was downloaded or purchased through Google Play Store" [V][pixel-transfer]. Whether this also holds for a later `adb install` is **not documented**; verify on the device. Both phones must run the same Android version, or the new one a later version [V][g-backup]. |
| Sideloaded apps | AOSP's eligibility check (`appIsEligibleForBackup`) doesn't look at the installer [V][aosp-elig-backup]. Google's GMS transport is closed source. Its docs don't say whether non-Play apps are backed up or restored [V][g-backup][g-one]. **To verify on device.** |
| Retention | Erased if the device isn't used for 57 days or if backup is turned off [V][g-one][kvbackup]. Losing the phone starts that 57-day clock [I]. |
| Device-to-device | Since targetSdk 31, AOSP ignores `allowBackup="false"` for non-system apps during D2D (`IGNORE_ALLOW_BACKUP_IN_D2D`, enabled since S) [V][aosp-eligibility][a12backup]. So the app's data may already travel in a cable transfer **today**. Only `<device-transfer>` rules restrict it [V][autobackup]. The Pixel page limits app data to Play apps [V][pixel-transfer], so it's unclear whether a sideloaded app's data moves. To verify on device. |
| Key-value backup | `BackupAgentHelper` + `SharedPreferencesBackupHelper` + `BackupManager.dataChanged()` after each change, 5 MB [V][kvbackup]. AOSP default interval is 4 h with charging required (any network) [V][aosp-bmc]. Same restore-at-install path. Needs Java code. Auto Backup and key-value are mutually exclusive [V][kvbackup]. |
| Build cost | Manifest attribute + one `data_extraction_rules.xml` (and `fullBackupContent` rules for older Android) [V][autobackup]. Probably exclude the Backup-status keys (they live in the same `CapacitorStorage` file, so they'd need a separate prefs file) and WebView dirs [I]. No permission and no JS changes. UI work is only explaining the system toggle [I]. Testing uses `bmgr backupnow` + uninstall/reinstall [V][testbackup]. |

## 3. SAF with a local folder (`Documents/Nabijeni`)

| Aspect | Finding |
|---|---|
| Can the folder be picked? | Android 11+ only blocks the storage root, SD card roots, `Download/` and `Android/data|obb` [V][saf]. `Documents/Nabijeni` is allowed [I]. |
| Does it fix the orphaned-file bug? | Probably yes [I]. A tree child URI is opened by `ExternalStorageProvider` (`com.android.externalstorage`), which holds `MANAGE_EXTERNAL_STORAGE` and `WRITE_MEDIA_STORAGE` [V][aosp-esp-manifest]. It opens files with `ParcelFileDescriptor.open(file, mode)` on the volume's internal path (`getInternalPathForUser`) [V][aosp-esp][aosp-fsp]. MediaStore attribution decides which files an app can reach *without permissions*. It concerns the app's own access, not a provider's [V][media]. The docs send apps to SAF for other apps' non-media files [V][storage][media]. **To verify on device** with the existing `zaloha.json`. |
| Alternative without SAF | `MediaStore.createWriteRequest()` asks the user each time (or needs `MANAGE_MEDIA` + `READ_EXTERNAL_STORAGE`) [V][media]. That's not automatic and adds permissions. |
| Reinstall / new phone | The grant goes away on uninstall [V][aosp-bc]. The folder survives an uninstall [V][saf], but not the loss of the phone. Only useful together with option 1, 2 or 4 [I]. |
| Build cost | Same plugin as option 1, plus `DocumentsContract.createDocument` / find-by-name for the monthly files [I]. |

## 4. Other options (brief)

- **Folder-sync apps** (FolderSync, Autosync for Google Drive, Syncthing-Fork) watch `Documents/Nabijeni` and upload it to Drive, Nextcloud, a PC and so on [I]. No app change and no permission in our APK. The user installs and configures a second app, which needs all-files access or its own SAF grant to read our files [I]. The official Syncthing Android app is discontinued; Syncthing-Fork continues [V][syncthing]. Doesn't help with today's orphaned-file bug.
- **`MANAGE_EXTERNAL_STORAGE` in our app**: would fix the overwrite bug, but it's a permission ADR 0003 rules out [V][storage]. Not an off-phone mechanism.
- **Drive REST API / own server**: needs `INTERNET` or a backend. Out of scope (ADR 0003, map #88).
- **Android 17 (targetSdk 37)**: no backup or SAF behaviour change listed for apps targeting 37 [V][a17].

## Comparison

| | 1. SAF → Drive file | 2. Auto Backup | 3. SAF local folder | 4. Sync app |
|---|---|---|---|---|
| Off the phone | yes (Drive) | yes (hidden Drive folder) | no | yes |
| `INTERNET` in our APK | no [V] | no [V] | no [V] | no [I] |
| Timing | after every change, then Drive uploads [I] | ~daily, idle + Wi-Fi + charging [V] | after every change | sync app's schedule [I] |
| User does once | pick/create the file in the picker | system Backup toggle + Google account | pick the folder | install + configure another app |
| App knows it worked | write result only, not the upload [I] | no [V] | yes (local write) | no |
| History | Drive versions, 30 days / 100 [V]; monthly files only with a tree grant | latest only [V] | monthly files kept | whatever the sync target keeps |
| Reinstall | re-pick; restore via the picker [I] | auto-restore at install [V], if the GMS transport handles sideloaded apps [I] | re-pick [V] | restore via the picker |
| New phone | restore from Drive via the picker [I] | ancestral set at `adb install` [V/I]; Pixel docs: Play apps [V] | — | restore from the sync target |
| Fixes orphaned-file bug | no (different place) | no | probably [I] | no |
| Sideloading risk | none known | undocumented for GMS [I] | none | none |
| Build cost | local plugin ~100–200 LOC + UI [I] | manifest + XML rules [V] | same plugin [I] | none (docs only) |

## On-device checks (Pixel 9a, not run for this research)

1. **Drive folder picking:** start `ACTION_OPEN_DOCUMENT_TREE` (e.g. from a debug build or any app with a "choose folder" button). Is Google Drive listed?
2. **Drive single file:** create `zaloha.json` in Drive via `ACTION_CREATE_DOCUMENT`, take the persistable grant, write with `"wt"` several times. Check: does the size shrink when the content shrinks, does Drive on the web show the latest content, how long does the upload take?
3. **Drive offline:** write in airplane mode, reopen the app, reconnect. Is the write accepted locally, and does it upload later? Does the Drive provider throw when offline?
4. **Grant lifetime:** after a reboot, after `adb install -r` (update), and after uninstall + install. Is the grant still in `getPersistedUriPermissions()`?
5. **Orphaned files via SAF:** tree grant on `Documents/Nabijeni`, then overwrite the existing `zaloha.json` / `zaloha-2026-12.json` (owner `NULL`). Does it succeed, and what does `content query` show for the owner afterwards?
6. **Auto Backup of a sideloaded app:** build with `allowBackup="true"`, check that Backup is on (Settings → Google → Backup), run `adb shell bmgr backupnow io.github.jiricmi.carbatterypricing` on the **GMS** transport (not LocalTransport). Is the package listed under the backup's app data?
7. **Restore at `adb install`:** uninstall, `adb install` the release APK. Is the data back before the first launch? Also look at the "Automatic restore" toggle.
8. **New phone (or factory reset):** restore from the backup during setup, then `adb install`. Does the ancestral restore happen for a non-Play app?
9. **Today's D2D behaviour:** with the current `allowBackup="false"` build, does a Pixel-to-Pixel cable transfer carry the app's data (spec §10 already asks this)?
10. **Backup constants:** `adb shell settings get secure backup_manager_constants`. Does GMS override the 24 h / charging / unmetered defaults?
11. **Drive app present and the backup account** on the Pixel 9a (both assumed).

## Sources

- [autobackup]: Android Developers, "Back up user data with Auto Backup".
- [kvbackup]: Android Developers, "Back up key-value pairs with Android Backup Service".
- [testbackup]: Android Developers, "Test backup and restore".
- [a12backup]: Android Developers, Android 12 behavior changes, "Backup and restore".
- [a17]: Android Developers, "Behavior changes: Apps targeting Android 17 or higher".
- [saf]: Android Developers, "Access documents and other files from shared storage".
- [storage]: Android Developers, "Data and file storage overview".
- [media]: Android Developers, "Access media files from shared storage".
- [cr]: Android reference, `ContentResolver` (`takePersistableUriPermission`, `openOutputStream`).
- [aosp-*]: AOSP `frameworks/base` at commit `1cdfff555f4a`. [docsui]/[docsui-root]: `packages/apps/DocumentsUI` at `6b61c8e5a7bc`.
- [ion-ctl]/[ion-ext]: `ion-android-filesystem` 2.0.0 (used by `@capacitor/filesystem` 9.0.0).
- [cap-prefs]: `@capacitor/preferences` 9.0.2. [cap-custom]: Capacitor v9 docs, "Custom Native Android Code".
- [capawesome-picker], [capgo-picker]: plugin source from npm.
- [g-backup], [g-one], [pixel-transfer], [drive-versions]: Google help pages.
- [cryptomator], [so-drive-tree]: secondary (forums), used only for [I] claims.
- [syncthing]: Syncthing forum, maintainer announcement.

[autobackup]: https://developer.android.com/identity/data/autobackup
[kvbackup]: https://developer.android.com/identity/data/keyvaluebackup
[testbackup]: https://developer.android.com/identity/data/testingbackup
[a12backup]: https://developer.android.com/about/versions/12/backup-restore
[a17]: https://developer.android.com/about/versions/17/behavior-changes-17
[saf]: https://developer.android.com/training/data-storage/shared/documents-files
[storage]: https://developer.android.com/training/data-storage
[media]: https://developer.android.com/training/data-storage/shared/media
[cr]: https://developer.android.com/reference/android/content/ContentResolver
[aosp-intent]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/core/java/android/content/Intent.java#4430
[aosp-iph]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/services/core/java/com/android/server/pm/InstallPackageHelper.java#820
[aosp-restoreAtInstall]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/services/backup/java/com/android/server/backup/UserBackupManagerService.java#3659
[aosp-eligibility]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/services/backup/java/com/android/server/backup/utils/BackupEligibilityRules.java#107
[aosp-bmc]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/services/backup/java/com/android/server/backup/BackupManagerConstants.java#74
[aosp-sig]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/services/backup/java/com/android/server/backup/utils/BackupEligibilityRules.java#405
[aosp-elig-backup]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/services/backup/java/com/android/server/backup/utils/BackupEligibilityRules.java#161
[aosp-bm]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/core/java/android/app/backup/BackupManager.java#453
[aosp-ugms]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/services/core/java/com/android/server/uri/UriGrantsManagerService.java#127
[aosp-bc]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/services/core/java/com/android/server/am/BroadcastController.java#1188
[aosp-esp-manifest]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/packages/ExternalStorageProvider/AndroidManifest.xml#7
[aosp-esp]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/packages/ExternalStorageProvider/src/com/android/externalstorage/ExternalStorageProvider.java#278
[aosp-fsp]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/core/java/com/android/internal/content/FileSystemProvider.java#505
[docsui]: https://android.googlesource.com/platform/packages/apps/DocumentsUI/+/6b61c8e5a7bcbaaacf4afb8b695c24ca56b369e2/src/com/android/documentsui/roots/ProvidersAccess.java#89
[docsui-root]: https://android.googlesource.com/platform/packages/apps/DocumentsUI/+/6b61c8e5a7bcbaaacf4afb8b695c24ca56b369e2/src/com/android/documentsui/base/RootInfo.java#372
[ion-ctl]: https://github.com/ionic-team/ion-android-filesystem/blob/2.0.0/src/main/kotlin/io/ionic/libs/ionfilesystemlib/IONFILEController.kt#L184-L190
[ion-ext]: https://github.com/ionic-team/ion-android-filesystem/blob/2.0.0/src/main/kotlin/io/ionic/libs/ionfilesystemlib/helper/common/IONFILEUriResolveExtensions.kt#L34-L43
[cap-prefs]: https://unpkg.com/@capacitor/preferences@9.0.2/android/src/main/java/com/capacitorjs/plugins/preferences/PreferencesConfiguration.java
[cap-custom]: https://capacitorjs.com/docs/android/custom-code
[capawesome-picker]: https://unpkg.com/@capawesome/capacitor-file-picker@9.0.0/android/src/main/java/io/capawesome/capacitorjs/plugins/filepicker/FilePickerPlugin.java
[capgo-picker]: https://unpkg.com/@capgo/capacitor-file-picker@9.0.3/android/src/main/java/app/capgo/capacitor/filepicker/CapgoFilePickerPlugin.java
[g-backup]: https://support.google.com/android/answer/2819582
[g-one]: https://support.google.com/googleone/answer/9149304
[pixel-transfer]: https://support.google.com/pixelphone/answer/7129955
[drive-versions]: https://support.google.com/drive/answer/2409045
[cryptomator]: https://community.cryptomator.org/t/cryptomator-not-usable-without-webdav-or-not-listed-cloud-storages/11933/16
[so-drive-tree]: https://kiwix.lema.org/stackoverflow.com_en_all_2023-11/a/59390835
[syncthing]: https://forum.syncthing.net/t/discontinuing-syncthing-android/23002
