# On-device OCR engine for the APK

Research for issue [#108](https://github.com/jiricmi/car-battery-pricing/issues/108), part of the map issue [#107](https://github.com/jiricmi/car-battery-pricing/issues/107) (origin: [#75](https://github.com/jiricmi/car-battery-pricing/issues/75), prototype branch `prototype/receipt-ocr`). Researched on 2026-12-22. The engine decision is a separate ticket; this file gives facts.

**Question:** Which on-device OCR engine can the APK use to read text from a Receipt image (Czech charging-app screenshots, photos), and what does it cost? The constraints are no permissions in the built APK and nothing leaving the phone ([ADR 0003](../adr/0003-no-network-access-apk-requests-no-permissions.md), `check:apk-permissions`), plus a CSP that forbids `'wasm-unsafe-eval'` (`check:csp`).

**Markers:** **[V]** = verified against the linked primary source: Google docs, the published Maven POMs and AARs (downloaded and unpacked for this research), AOSP or library source, or plugin source from npm. **[I]** = inferred from verified facts, or from a secondary source only. Check these on the device.

**App facts this relies on** (repo `main` at `e643b4e`): Capacitor 9.2, `minSdkVersion = 26`, `targetSdkVersion = 37` (`android/variables.gradle`). The manifest already removes `INTERNET` and androidx.core's `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`. Gradle repositories are `google()` and `mavenCentral()` only (`android/build.gradle`). There are no ABI splits or `abiFilters`, so the release APK is universal. A local plugin already exists: `BackupFolderPlugin.java`, registered in `MainActivity` with `registerPlugin(...)`.

## TL;DR

- **ML Kit bundled Latin (`com.google.mlkit:text-recognition:16.0.1`) merges `INTERNET` and `ACCESS_NETWORK_STATE`.** Both come from Firebase datatransport (telemetry), which reaches it through `com.google.mlkit:common` and `vision-common` [V][pom-tr][aar-cct][aar-rt]. No other module in the resolved graph adds a `uses-permission` except androidx.core's receiver permission, which the app already removes [V][resolve]. `INTERNET` is already removed. `ACCESS_NETWORK_STATE` needs one more `tools:node="remove"` line [I].
- **With both removed, OCR should still work, and the telemetry upload fails in a caught path** [I]. Datatransport's `decorate()` calls `getActiveNetworkInfo()`, and that needs `ACCESS_NETWORK_STATE`. Its upload job always has a network constraint, and from targetSdk 34 `JobScheduler.schedule` throws `SecurityException` for such a job without `ACCESS_NETWORK_STATE` [V][aosp-jss][jobinfo]. Both calls run inside `catch (Exception)` blocks on a `SafeLoggingExecutor` [V][fb-defsched][fb-safeexec]. A third-party report on Google's ML Kit tracker describes this exact setup: text-recognition 16.0.1 with both permissions removed, OCR working, "SDK scheduling reports a missing ACCESS_NETWORK_STATE permission", and zero network traffic from the app's UID [I][mlkit-1076]. **To verify on the device.**
- **Separate from that, ML Kit also logs telemetry through Google Play services over IPC.** That path doesn't need any permission in our APK. `play-services-mlkit-text-recognition-common` calls `TelemetryLogging.getClient(…)` with API name `mlkit:vision` and logs `TelemetryData`/`MethodInvocation` records, which hold method keys, status codes and timings [V][bytecode]. `TelemetryLoggingClient` is a `GoogleApi`, so the Play services process sends the data, not our app [I]. The same report saw this client return `ConnectionResult` 24 (`API_DISABLED_FOR_CONNECTION`), and asks Google whether anything can still leave the phone this way. Google hasn't answered [I][mlkit-1076]. Google's data-disclosure page lists device info, app package and version, latency and input/output **sizes**, and no image content, but it has no entry for text recognition v2 [V][disclosure]. **ADR 0003's "Android itself enforces the promise" doesn't cover this path.** Choosing ML Kit means deciding on this explicitly.
- **The bundled variant doesn't depend on Play services for the model.** The model is "statically linked to your app at build time", and the unbundled `play-services-mlkit-text-recognition` downloads it through Play services [V][mlkit-v2][paths]. The bundled AAR still pulls in `play-services-base`/`-basement`/`-tasks` as libraries [V][pom-tr]. Google doesn't say outright that the bundled model runs on a phone without Play services. Its description implies it does [I]. The user's phone has Play services in any case [I].
- **Size: the native library dominates.** `libmlkit_google_ocr_pipeline.so` is 11.06 MB (arm64-v8a), 6.78 MB (armeabi-v7a), 11.56 MB (x86) and 11.63 MB (x86_64) uncompressed. The Latin model assets add 1.49 MB [V][resolve]. With minSdk ≥ 23, AGP stores `.so` files **uncompressed** in the APK [V][agp-jni]. So the universal APK grows by about **42.5 MB**, or about **12.6 MB with `abiFilters 'arm64-v8a'`**, plus dex after R8 [I]. Google's "about 4 MB per script per architecture" [V][mlkit-v2] matches the *compressed* `.so` size (4.4 MB arm64 in the AAR) [V][resolve], not what a sideloaded APK carries.
- **Czech is a supported, regularly evaluated language of the Latin recognizer** ("Čeština | Czech | cs | Latn") [V][mlkit-langs]. How well it reads diacritics on Czech Receipts isn't documented anywhere. **To verify on the device** with real Receipts.
- **Output is structured.** `Text` → `TextBlock` → `Line` → `Element` → `Symbol`. Each level has text, a bounding box, corner points and a recognized language. `Line`, `Element` and `Symbol` also have a confidence and an angle [V][mlkit-v2][bytecode]. That's enough for "value next to a label" rules.
- **Capacitor bridge: three maintained Capacitor 9 plugins wrap ML Kit, and each has a catch.** Capawesome `@capacitor-mlkit/text-recognition` 9.0.0 (Apache-2.0) bundles **all five scripts** (≈ +10.8 MB of unused CJK/Devanagari models) and takes a file `path` only [V][capawesome]. Capgo `@capgo/capacitor-ocr` 9.0.3 (MPL-2.0) bundles Latin only, takes `path` or `base64` and returns blocks/lines/elements with boxes and confidence. It was first published on 2026-12-11 and its repo has 0 stars [V][capgo][gh-repos]. Pantrist 9.0.0 (MIT) uses the **unbundled** Play services variant [V][pantrist]. A **local plugin** in `android/app` is about one class, like `BackupFolderPlugin`, and adds only the ML Kit dependency itself [I].
- **Native Tesseract (Tesseract4Android 4.9.0, Apache-2.0) is the alternative with no Google code.** Its AAR manifest declares no permissions or components, its only dependency is `androidx.annotation` [V][t4a-aar], and it does no telemetry [I]. Native libs come to 7.5 MB (arm64-v8a), or 28.8 MB for all four ABIs [V][t4a-aar]. Add `ces.traineddata`: 3.8 MB in `tessdata_fast`, 10.9 MB in `tessdata_best` [V][tessdata]. It has to be copied out of the APK to `filesDir` before first use, so it's stored twice [V][t4a]. It's published on **JitPack only**, not Maven Central, so the build needs a third repository [V][t4a][central]. It returns boxes and confidences per block, paragraph, line, word and symbol [V][t4a-aar]. On photos it is weaker than ML Kit, and the prototype's Tesseract.js run already showed that [I][#75].
- **Other offline options are worse fits.** PaddleOCR's `latin_PP-OCRv5_mobile_rec` lists Czech [V][paddle], but on Android it would mean shipping an inference runtime plus detection, recognition and decoding glue ourselves [I]. The WebView `TextDetector` (Shape Detection API) sits behind a Chrome flag [V][bcd-td]. Tesseract.js is already rejected by `check:csp`.

## 1. ML Kit Text Recognition v2, bundled Latin

### Dependency graph and merged permissions

`com.google.mlkit:text-recognition:16.0.1` (2024-08-07, still the current version in the 2026-12-08 release notes [V][relnotes]) declares five direct dependencies: `play-services-base` 18.5.0, `play-services-basement` 18.4.0, `play-services-mlkit-text-recognition` 19.0.1 (the API classes), `mlkit:common` 18.11.0 and `text-recognition-bundled-common` 17.0.0 (the native library) [V][pom-tr]. Its licence is the "ML Kit Terms of Service", not an open-source licence [V][pom-tr].

For this research the full graph was resolved from the published POMs, picking the highest version of each module the way Gradle does, and every AAR's `AndroidManifest.xml` was unpacked [V][resolve]. Gradle's real resolution against the app's newer androidx versions will differ in androidx versions only [I].

| Module | `uses-permission` | Components merged into the app |
|---|---|---|
| `datatransport:transport-backend-cct` 2.3.3 | `ACCESS_NETWORK_STATE`, `INTERNET` | service `TransportBackendDiscovery` |
| `datatransport:transport-runtime` 2.2.6 | `ACCESS_NETWORK_STATE` | `JobInfoSchedulerService` (`BIND_JOB_SERVICE`), receiver `AlarmManagerSchedulerBroadcastReceiver` |
| `androidx.core:core` | `${applicationId}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (already removed in our manifest) | – |
| `mlkit:common` 18.11.0 | – | provider `MlKitInitProvider` (`initOrder=99`), service `MlKitComponentDiscoveryService` |
| `play-services-base` 18.5.0 | – | activity `GoogleApiActivity` |
| `play-services-basement` 18.4.0 | – | meta-data `com.google.android.gms.version` |
| all other modules (vision-common, text-recognition-common, firebase-components, androidx, kotlin) | – | discovery-service meta-data only |

Sources: [aar-cct], [aar-rt], [resolve].

The datatransport modules reach the graph through `mlkit:common` 18.11.0, `vision-common` 17.3.0 and `play-services-mlkit-text-recognition-common` 19.1.0. Each declares `transport-api`, `transport-backend-cct` and `transport-runtime` as compile dependencies [V][resolve].

So the merged manifest of a build with ML Kit asks for `INTERNET` and `ACCESS_NETWORK_STATE` [I from V]. The fix in `android/app/src/main/AndroidManifest.xml` is:

```xml
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" tools:node="remove" />
```

`check:apk-permissions` would fail without it [I].

Not recommended: dropping datatransport with a Gradle `exclude`. ML Kit's logger classes reference it, so this risks `NoClassDefFoundError` at run time [I].

### Does it work with the permissions removed?

What the telemetry code does without them:

1. **Event logging.** `DefaultScheduler.schedule` runs on the transport executor: `backend.decorate(event)` → persist → `workScheduler.schedule(…)`, all inside `try { … } catch (Exception e)` [V][fb-defsched]. The CCT backend's `decorate()` starts with `connectivityManager.getActiveNetworkInfo()` [V][fb-cct], which needs `ACCESS_NETWORK_STATE` [I]. The 2.3.3 bytecode references `getActiveNetworkInfo` too [V][bytecode]. So without the permission the event is dropped with a logged warning, and nothing is persisted or scheduled [I].
2. **Upload job.** `SchedulerConfig.configureJob` always sets a required network type (`NETWORK_TYPE_UNMETERED` or `NETWORK_TYPE_ANY`) [V][fb-schedcfg]. AOSP's `JobSchedulerService` throws `SecurityException("ACCESS_NETWORK_STATE required for jobs with a connectivity constraint")` when the change `REQUIRE_NETWORK_PERMISSIONS_FOR_CONNECTIVITY_JOBS` is on [V][aosp-jss]. That change is `@EnabledAfter(TIRAMISU)`, so it is on for targetSdk ≥ 34, and ours is 37 [V][aosp-jss][jobinfo]. The re-schedule at startup (`WorkInitializer`) runs through `SafeLoggingExecutor`, which catches `Exception` [V][fb-safeexec]. Since step 1 persists nothing, there's normally nothing to re-schedule [I].
3. **Upload itself.** It would need `INTERNET`. A socket without it fails with `EPERM` [I].

One third-party report covers the same configuration: bundled text-recognition 16.0.1 plus other ML Kit features, release manifest without `INTERNET` and `ACCESS_NETWORK_STATE`, Android 16, Play services 26.34.36. It says the app works, the app UID sent 0 bytes, the DataTransport event table stayed empty and "SDK scheduling reports a missing ACCESS_NETWORK_STATE permission" [I][mlkit-1076]. That's a user report, not Google's statement, but it matches the source reading above.

### Telemetry through Google Play services (the path the permission check can't see)

- `play-services-mlkit-text-recognition-common` 19.1.0 has a class (`zzue`) that builds `TelemetryLoggingOptions` with API name `mlkit:vision`, gets a `TelemetryLoggingClient` via `TelemetryLogging.getClient(context, options)` and logs `TelemetryData` holding `MethodInvocation(int, int, int, long, long, String, String, int, int)` records [V][bytecode].
- `TelemetryLoggingClient` is implemented in `play-services-base` as a `GoogleApi` (`common.internal.service.zao`) [V][bytecode]. A `GoogleApi` talks to the Play services process over Binder, and that process has its own network access [I]. Our APK's lack of `INTERNET` doesn't stop it.
- What it carries, judging by the record shape: method keys, status codes, start and end times and latency. No image, and no recognized text [I]. Google's data-disclosure page lists, for ML Kit generally: device info, package name and version, performance metrics such as latency, input and output **size**, and per-installation identifiers. It says the data is encrypted in transit and not passed to third parties. It doesn't list text recognition v2 and offers no opt-out except for barcode auto-zoom [V][disclosure].
- `mlkit:common` creates a per-installation `ml_sdk_instance_id` in its `SharedPrefManager` [V][bytecode]. `MlKitInitProvider` initializes ML Kit at **every app start**, whether or not OCR is used [V][aar-common] [I for the effect]. It could be removed with `tools:node="remove"`, with `MlKit.initialize(context)` (public in `mlkit:common` [V][bytecode]) called lazily from the plugin instead [I].
- The third-party report saw `ClientTelemetry` return `ConnectionResult` 24 (`API_DISABLED_FOR_CONNECTION`) on its device. It's still waiting for Google to say whether any metrics can reach Google this way [I][mlkit-1076]. Nobody has documented it either way.

For ADR 0003 [I]: ML Kit keeps the APK permission-free and leaves Receipt images and text on the phone. But a closed-source library in our process could hand usage metrics to Play services, and Android doesn't prevent that. Tesseract has no such channel.

### Google Play services at run time

- Bundled: "Model is statically linked to your app at build time … available immediately". Unbundled: "Model is dynamically downloaded via Google Play Services … Might have to wait for model to download before first use", and "Requests you make before the download has completed produce no results" [V][mlkit-v2][paths].
- The bundled AAR's only code is a Dynamite `ModuleDescriptor` for `com.google.mlkit.dynamite.text.latin`. `text-recognition-bundled-common` carries the native pipeline and its own descriptor [V][bytecode]. This is how the shared API classes pick the local implementation instead of the Play services module [I].
- No Google page says outright "bundled works without Play services" [V][paths]. The design (static model, local Dynamite descriptor) implies it does, with only the telemetry client failing [I]. The user's phone has Play services anyway [I].
- The docs say the API needs API level 23+ [V][mlkit-v2]. The AAR manifests say `minSdkVersion 21`, and `mlkit:common` 18.11.1 (2026-12-08) raises it to 23 [V][relnotes][resolve]. The app's 26 meets both.

### Size

| Piece | arm64-v8a | armeabi-v7a | x86 | x86_64 |
|---|---|---|---|---|
| `libmlkit_google_ocr_pipeline.so`, uncompressed (as stored in the APK) | 11.06 MB | 6.78 MB | 11.56 MB | 11.63 MB |
| same, compressed in the AAR | 4.41 MB | 3.51 MB | 4.60 MB | 4.47 MB |

Source: [resolve].

- Latin model assets (`assets/mlkit-google-ocr-models/…`: detector, script id, LSTM line recognizer, layout): 1.49 MB, shared by all ABIs [V][resolve].
- AGP: "If null, .so files will be uncompressed and page-aligned when minSdk >= 23" [V][agp-jni]. The app sets no `useLegacyPackaging`, so the APK holds the uncompressed sizes [I].
- **Universal APK: ≈ +42.5 MB. With `abiFilters 'arm64-v8a'`: ≈ +12.6 MB. With `'arm64-v8a', 'x86_64'` (for an emulator): ≈ +24.2 MB.** Add the dex of ML Kit, Play services base and datatransport after R8, likely about 1 MB [I]. Measure on a real build.
- The 16 KB page-size support was added in the 2024-08-07 release [V][relnotes].

### Language and quality

- Czech (`cs`, `Latn`) is in the table of supported languages, which Google prioritizes and evaluates regularly. Slovak, Croatian, Slovenian and others are listed too [V][mlkit-langs].
- Input guidance: "each character should be at least 16x16 pixels … no accuracy benefit for characters to be larger than 24x24 pixels" [V][mlkit-v2]. Phone screenshots are well above that, so large photos can be downscaled before OCR [I].
- Diacritics accuracy and the `K¢`/`Kč` confusions from the prototype aren't documented. **Device check.**

### What it returns

`Text.getText()` and `getTextBlocks()`. `TextBlock`, `Line`, `Element` and `Symbol` all extend `TextBase` (`getText`, `getBoundingBox`, `getCornerPoints`, `getRecognizedLanguage`). `Line`, `Element` and `Symbol` add `getConfidence()` and `getAngle()`. `TextBlock` has `getLines()`, `Line` has `getElements()`, `Element` has `getSymbols()` [V][bytecode][mlkit-v2]. Coordinates are in the input image's pixels [I]. So a parser can find a label (`kWh`, `Zaplaceno`) and take the value on the same line or the nearest box to its right.

## 2. Capacitor bridge

| Plugin | Maintainer | Licence | Version (date) | ML Kit dependency | Input | Output |
|---|---|---|---|---|---|---|
| `@capacitor-mlkit/text-recognition` | Capawesome (`capawesome-team/capacitor-mlkit`, 217★) | Apache-2.0 | 9.0.0 (2026-12-14), peer `@capacitor/core >=9` | bundled `text-recognition` **plus** `-chinese`, `-devanagari`, `-japanese`, `-korean` 16.0.1, hard-coded | `path` (content/file URI) only | text, blocks → lines → elements, box, corner points, language. No confidence |
| `@capgo/capacitor-ocr` | Capgo (`Cap-go/capacitor-ocr`, 0★) | MPL-2.0 | 9.0.3 (2026-12-19), created 2026-12-11, peer `^9` | bundled Latin 16.0.1 (other scripts loaded by reflection if the app adds them) | `path` or `base64` | text, blocks → lines → elements, box (left/top/width/height), confidence |
| `@pantrist/capacitor-plugin-ml-kit-text-recognition` | Pantrist (14★) | MIT | 9.0.0 (2026-12-03), peer `>=9` | **unbundled** `play-services-mlkit-text-recognition` 19.0.1 | `base64Image`, `rotation` | text, blocks → lines → elements, box, corner points, language |
| `@jcesarmobile/capacitor-ocr` | jcesarmobile (7★) | MIT | 0.3.0 (2026-02-07), peer `>=8` | bundled Latin 16.0.1 | base64 or URI | flat list of lines: text + confidence, **no boxes** |
| `@capacitor-community/image-to-text` | capacitor-community | Hippocratic 2.0 | 8.0.0 (2026-01-12) | old `firebase-ml-vision` 24.0.1 + `firebase-analytics` + `firebase-iid` | – | – |

Sources: [capawesome], [capgo], [pantrist], [jcesar], [community-itt], [gh-repos]. None of the plugin manifests adds a permission. All of them pull ML Kit with its datatransport permissions, as in §1 [V].

- Capawesome's extra scripts cost about 10.8 MB of model assets (Chinese 2.49, Devanagari 2.46, Japanese 3.45, Korean 2.35 MB), and the plugin has no switch to leave them out [V][capawesome][resolve]. Its `path`-only input also doesn't fit an image the WebView got from `<input type="file">`, which has no file path [I].
- Pantrist (unbundled) needs Play services and a model download by Play services before the first result [V][mlkit-v2][pantrist].
- community/image-to-text depends on Firebase Analytics, which uploads analytics. Rejected [V][community-itt].
- **Local plugin** (the Backup folder pattern: a `@CapacitorPlugin` class in `android/app/src/main/java/…`, `registerPlugin` in `MainActivity`, a TS adapter in `src/adapters/`; Capacitor supports this without an npm package [V][cap-custom]). It would be one method `recognize({ base64 })`, or a `content://` URI, returning blocks/lines/elements with boxes and confidence. About 80–150 lines of Java, plus `implementation 'com.google.mlkit:text-recognition:16.0.1'` in `android/app/build.gradle` [I]. Advantages: Latin only, the exact output shape the parser wants, no third-party npm package in the supply chain, and the init provider and threading can be controlled. Capgo's plugin is the closest ready-made one, but it is eight days old [I].
- Moving the image: the WebView reads the picked `File`, downscales it on a `<canvas>` (CSP allows this) and sends base64 over the bridge [I]. Photos need EXIF orientation applied. `InputImage.fromBitmap(bitmap, rotation)` takes a rotation, and the WebView's `createImageBitmap` already applies EXIF orientation by default [I].

## 3. Alternatives that run offline with no permissions

### Tesseract4Android (native Tesseract)

| Aspect | Finding |
|---|---|
| Project | `adaptech-cz/Tesseract4Android`, Apache-2.0, 955★, last release 4.9.0 (2025-06-11): Tesseract 5.5.1, Leptonica 1.85.0. 16 KB page support since 4.8.0. Last commit 2026-02-05 [V][t4a][gh-repos]. Its predecessor `tess-two` is archived [V][gh-repos]. |
| Distribution | JitPack only (`cz.adaptech.tesseract4android:tesseract4android:4.9.0`), not on Maven Central [V][t4a][central]. JitPack builds from the GitHub tag, so this adds a third Gradle repository to the supply chain [I]. |
| Manifest | No permissions, no components. POM dependency: `androidx.annotation` only [V][t4a-aar]. No telemetry [I]. |
| Native size (uncompressed: `libtesseract` + `libleptonica` + `libjpeg` + `libpngx`) | arm64-v8a 7.51 MB, armeabi-v7a 5.51 MB, x86 7.82 MB, x86_64 7.95 MB, so 28.8 MB for all four [V][t4a-aar]. |
| Language data | `ces.traineddata`: `tessdata_fast` 3.80 MB, `tessdata_best` 10.92 MB, legacy `tessdata` 16.24 MB. `eng` is 4.11 / 15.40 / 23.47 MB [V][tessdata]. It must sit in a readable `tessdata/` directory such as `filesDir`, so an APK asset gets copied out on first use and is stored twice [V][t4a]. |
| Total for arm64 only | ≈ 7.5 MB + 3.8 MB (`ces` fast) ≈ **+11.3 MB** in the APK, plus 3.8 MB in app storage [I]. |
| Output | `getUTF8Text`, `getHOCRText`, `getConfidentText`, `getResultIterator`. Iterator levels `RIL_BLOCK`, `RIL_PARA`, `RIL_TEXTLINE`, `RIL_WORD`, `RIL_SYMBOL` with `getBoundingRect` and confidences [V][t4a-aar]. |
| Quality | Works well on clean rendered text (screenshots). Photos need preprocessing (binarization, deskew), and Tesseract has no neural text detector [I]. #75 rejected Tesseract.js partly for being "worse on photos" [I][#75]. |
| Bridge | Local plugin only. There's no Capacitor 9 plugin for native Tesseract on npm (searched npm for "capacitor tesseract") [V][npm-search]. |

### Others

- **PaddleOCR PP-OCRv5:** `latin_PP-OCRv5_mobile_rec` lists Czech, 84.7 % accuracy on Paddle's own multilingual set [V][paddle]. On Android this needs Paddle-Lite or ONNX Runtime plus detection, recognition and CTC-decode code, all hand-built, with no maintained Capacitor or Android wrapper found [I]. Too much work for this feature.
- **WebView `TextDetector`** (Shape Detection API): Chrome, Chrome Android and WebView ship it only behind `#enable-experimental-web-platform-features`. MDN marks it experimental [V][bcd-td]. Not usable.
- **Tesseract.js / any WASM OCR in the WebView:** needs `'wasm-unsafe-eval'`, which `check:csp` rejects (map #107).
- **Google Lens / other apps through an intent:** OCR happens in another app, usually online, and doesn't return structured text to us [I]. Out of scope.
- **PDF Receipts (side note for the map):** `PdfRenderer.Page.render(Bitmap, …)` exists since API 21, so a page can be rasterized and passed to either engine. `PdfRenderer.Page.getTextContents()` (direct text, no OCR) is API 35 only [V][pdfrenderer]. Neither needs a permission [I].

## Comparison

| | ML Kit bundled, local plugin | ML Kit via Capgo / Capawesome | ML Kit unbundled (Pantrist) | Tesseract4Android, local plugin |
|---|---|---|---|---|
| Permissions to remove | `INTERNET` (already), `ACCESS_NETWORK_STATE` [V] | same [V] | same [V] | none [V] |
| Telemetry | datatransport (blocked by the missing permissions [I]) + Play services IPC (not blocked) [V/I] | same | same | none [I] |
| Needs Play services | no for the model [V], yes for telemetry only [I] | same | **yes**, plus model download [V] | no |
| APK size, arm64 only | ≈ +12.6 MB [I] | Capgo ≈ +12.6 MB, Capawesome ≈ +23.3 MB [I] | ≈ +0.3 MB [V][mlkit-v2] | ≈ +11.3 MB [I] |
| APK size, universal | ≈ +42.5 MB [I] | +42.5 / +53.3 MB [I] | ≈ +1 MB [I] | ≈ +32.6 MB [I] |
| Czech | supported language [V] | same | same | `ces` model [V] |
| Photos | good (neural detector) [I] | same | same | weaker without preprocessing [I] |
| Boxes / confidence | yes / yes (line, element, symbol) [V] | Capgo yes/yes, Capawesome yes/no [V] | yes/no [V] | yes/yes [V] |
| Licence | ML Kit ToS (closed) [V] | ToS + Apache-2.0 / MPL-2.0 [V] | ToS + MIT | Apache-2.0 [V] |
| Supply chain | Google Maven only | + npm package | + npm package | + JitPack repo |
| Build cost | ~1 Java class + TS adapter [I] | npm install + TS adapter [I] | same | ~1 class + asset copy + data file management [I] |

## On-device checks (not run for this research)

1. **Merged permissions:** add `com.google.mlkit:text-recognition:16.0.1`, build the debug APK, run `npm run check:apk-permissions`. Expect exactly `ACCESS_NETWORK_STATE` (and nothing else) to fail until it's removed. Then add the `tools:node="remove"` line and run it again.
2. **OCR without network permissions:** on the phone, OCR several real Receipts (E.ON, ČEZ, PRE, FordPass screenshots, one photo) with the permission-free build. Does recognition succeed on the first try, in airplane mode, right after install?
3. **Crash check:** after a few recognitions, restart the app and wait about 15 minutes. `adb logcat | grep -iE "TransportRuntime|JobInfoScheduler|SecurityException|ClientTelemetry|MlKit"`. Expect logged warnings and no crash. Also watch for a `SecurityException` from `JobScheduler`.
4. **Play services telemetry:** look in logcat for `TelemetryLogging` / `ClientTelemetry` connection results (24 = `API_DISABLED_FOR_CONNECTION`). Optional: check the app UID's traffic with `adb shell dumpsys netstats detail` (it should be 0). Activity of the Play services process can't be attributed to us from the phone.
5. **Czech quality:** compare the recognized text with the Receipt: diacritics (`č ř ž ě ů`), `Kč`, decimal commas, `kWh`, dates, EVSE IDs (`CZ*PRE*…`). Record per-Receipt misreads as anonymised fixtures (map #107 rule).
6. **Boxes:** dump blocks and lines with bounding boxes for one screenshot per app. Is each label and its value on the same `Line`, or in separate blocks side by side?
7. **Speed and memory:** time to the first result (cold start: native library and model load) and for later images. Test a full-resolution photo and a screenshot downscaled to about 2000 px.
8. **APK size:** release APK size before and after, universal and with `abiFilters 'arm64-v8a'`. Install the arm64-only APK on the phone.
9. **Init at startup:** with `MlKitInitProvider` left in, is there any measurable start-up delay or log line when OCR isn't used? If it's removed with `tools:node="remove"` and `MlKit.initialize(context)` called lazily, does OCR still work?
10. **EXIF rotation:** a portrait photo taken with the camera app. Does the WebView-side downscale keep it upright, and does ML Kit read it?
11. **Fallback (only if ML Kit is rejected):** the same Receipts through Tesseract4Android with `ces` fast vs best, screenshots and one photo.

## Sources

- [pom-tr]: Google Maven, `com.google.mlkit:text-recognition:16.0.1` POM.
- [aar-cct], [aar-rt], [aar-common]: AndroidManifest.xml inside the published AARs on Google Maven.
- [resolve]: the full dependency graph of `text-recognition:16.0.1`, resolved from the published POMs on Google Maven and Maven Central; every AAR unpacked for its manifest, `jni/` and `assets/` (done for this research, 2026-12-22).
- [bytecode]: string and constant-pool inspection of `classes.jar` in the AARs above (`play-services-mlkit-text-recognition-common` 19.1.0, `play-services-base` 18.5.0, `mlkit:common` 18.11.0, `text-recognition` 16.0.1, `text-recognition-bundled-common` 17.0.0, `transport-backend-cct` 2.3.3), and in the Tesseract4Android 4.9.0 AAR.
- [mlkit-v2]: Google, "Recognize text in images with ML Kit on Android" (v2).
- [mlkit-langs]: Google, ML Kit text recognition v2 "Supported languages".
- [paths]: Google, ML Kit "Installation paths" (bundled vs unbundled).
- [relnotes]: Google, ML Kit release notes.
- [disclosure]: Google, ML Kit "Android data disclosure".
- [mlkit-1076]: `googlesamples/mlkit` issue #1076 (third-party report, open, no Google answer at time of writing).
- [fb-*]: `firebase/firebase-android-sdk` (datatransport source) at commit `d2f49144c966`. The published 2.2.6 / 2.3.3 bytecode matches (`SafeLoggingExecutor`, `DefaultScheduler` catching `Exception`, `getActiveNetworkInfo`).
- [aosp-jss]: AOSP `JobSchedulerService.java` at commit `1cdfff555f4a`. [jobinfo]: Android reference, `JobInfo.Builder`.
- [agp-jni]: Android Gradle plugin DSL reference, `JniLibsPackaging.useLegacyPackaging`.
- [capawesome], [capgo], [pantrist], [jcesar], [community-itt]: plugin packages from npm (android/build.gradle, manifest, sources, `definitions.d.ts`). [npm-search]: npm registry search API. [gh-repos]: GitHub repository metadata via `gh api`.
- [cap-custom]: Capacitor docs, "Custom Native Android Code".
- [t4a], [t4a-aar]: Tesseract4Android README and the 4.9.0 AAR/POM from JitPack. [central]: Maven Central search for `tesseract4android` (0 results). [tessdata]: `tesseract-ocr/tessdata_fast`, `tessdata_best`, `tessdata` file sizes.
- [paddle]: PaddleOCR docs, "PP-OCRv5 multilingual text recognition".
- [bcd-td]: MDN browser-compat-data, `api/TextDetector.json`.
- [pdfrenderer]: Android reference, `PdfRenderer.Page`.
- [#75]: issue #75, prototype verdict.

[pom-tr]: https://dl.google.com/android/maven2/com/google/mlkit/text-recognition/16.0.1/text-recognition-16.0.1.pom
[aar-cct]: https://dl.google.com/android/maven2/com/google/android/datatransport/transport-backend-cct/2.3.3/transport-backend-cct-2.3.3.aar
[aar-rt]: https://dl.google.com/android/maven2/com/google/android/datatransport/transport-runtime/2.2.6/transport-runtime-2.2.6.aar
[aar-common]: https://dl.google.com/android/maven2/com/google/mlkit/common/18.11.0/common-18.11.0.aar
[resolve]: https://dl.google.com/android/maven2/com/google/mlkit/text-recognition-bundled-common/17.0.0/text-recognition-bundled-common-17.0.0.aar
[bytecode]: https://dl.google.com/android/maven2/com/google/android/gms/play-services-mlkit-text-recognition-common/19.1.0/play-services-mlkit-text-recognition-common-19.1.0.aar
[mlkit-v2]: https://developers.google.com/ml-kit/vision/text-recognition/v2/android
[mlkit-langs]: https://developers.google.com/ml-kit/vision/text-recognition/v2/languages
[paths]: https://developers.google.com/ml-kit/tips/installation-paths
[relnotes]: https://developers.google.com/ml-kit/release-notes
[disclosure]: https://developers.google.com/ml-kit/android-data-disclosure
[mlkit-1076]: https://github.com/googlesamples/mlkit/issues/1076
[fb-defsched]: https://github.com/firebase/firebase-android-sdk/blob/d2f49144c966ccbb21da4f5850711b81342ed697/transport/transport-runtime/src/main/java/com/google/android/datatransport/runtime/scheduling/DefaultScheduler.java#L66-L91
[fb-safeexec]: https://github.com/firebase/firebase-android-sdk/blob/d2f49144c966ccbb21da4f5850711b81342ed697/transport/transport-runtime/src/main/java/com/google/android/datatransport/runtime/SafeLoggingExecutor.java#L33-L50
[fb-cct]: https://github.com/firebase/firebase-android-sdk/blob/d2f49144c966ccbb21da4f5850711b81342ed697/transport/transport-backend-cct/src/main/java/com/google/android/datatransport/cct/CctTransportBackend.java#L165-L166
[fb-schedcfg]: https://github.com/firebase/firebase-android-sdk/blob/d2f49144c966ccbb21da4f5850711b81342ed697/transport/transport-runtime/src/main/java/com/google/android/datatransport/runtime/scheduling/jobscheduling/SchedulerConfig.java#L182-L186
[aosp-jss]: https://android.googlesource.com/platform/frameworks/base/+/1cdfff555f4a21f71ccc978290e2e212e2f8b168/apex/jobscheduler/service/java/com/android/server/job/JobSchedulerService.java#4828
[jobinfo]: https://developer.android.com/reference/android/app/job/JobInfo.Builder#setRequiredNetworkType(int)
[agp-jni]: https://developer.android.com/reference/tools/gradle-api/9.0/com/android/build/api/dsl/JniLibsPackaging
[capawesome]: https://unpkg.com/@capacitor-mlkit/text-recognition@9.0.0/android/build.gradle
[capgo]: https://unpkg.com/@capgo/capacitor-ocr@9.0.3/android/src/main/kotlin/app/capgo/ocr/Ocr.kt
[pantrist]: https://unpkg.com/@pantrist/capacitor-plugin-ml-kit-text-recognition@9.0.0/android/build.gradle
[jcesar]: https://unpkg.com/@jcesarmobile/capacitor-ocr@0.3.0/android/src/main/java/com/jcesarmobile/capacitor/ocr/OcrPlugin.java
[community-itt]: https://unpkg.com/@capacitor-community/image-to-text@8.0.0/android/build.gradle
[npm-search]: https://registry.npmjs.org/-/v1/search?text=capacitor%20tesseract
[gh-repos]: https://github.com/capawesome-team/capacitor-mlkit
[cap-custom]: https://capacitorjs.com/docs/android/custom-code
[t4a]: https://github.com/adaptech-cz/Tesseract4Android
[t4a-aar]: https://jitpack.io/cz/adaptech/tesseract4android/tesseract4android/4.9.0/tesseract4android-4.9.0.aar
[central]: https://search.maven.org/solrsearch/select?q=a:tesseract4android
[tessdata]: https://github.com/tesseract-ocr/tessdata_fast
[paddle]: https://www.paddleocr.ai/main/en/version3.x/algorithm/PP-OCRv5/PP-OCRv5_multi_languages.html
[bcd-td]: https://github.com/mdn/browser-compat-data/blob/main/api/TextDetector.json
[pdfrenderer]: https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page
[#75]: https://github.com/jiricmi/car-battery-pricing/issues/75
