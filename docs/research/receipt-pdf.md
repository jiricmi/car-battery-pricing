# Reading a PDF Receipt without new dependencies or permissions

Research for issue [#109](https://github.com/jiricmi/car-battery-pricing/issues/109), part of the map [#107](https://github.com/jiricmi/car-battery-pricing/issues/107). Researched on 2026-12-22.

**Question:** Can the app read a PDF Receipt (a charging invoice) without adding a dependency or a permission ([ADR 0003](../adr/0003-no-network-access-apk-requests-no-permissions.md)), and how much work is it? PDF is a nice-to-have. The main case is screenshots run through an on-device OCR engine (engine chosen in [#108](https://github.com/jiricmi/car-battery-pricing/issues/108) / [#112](https://github.com/jiricmi/car-battery-pricing/issues/112), probably ML Kit).

Each claim is marked **[verified]** (with its source) or **[inferred]** (reasoning, not checked against a source or a device).

## TL;DR

- **Picking works with what the app already has.** `<input type="file" accept="image/*,application/pdf">` becomes an `ACTION_GET_CONTENT` intent with `EXTRA_MIME_TYPES = [image/*, application/pdf]`. Because the list includes a non-media type, the system photo picker hands the request to the system file picker (DocumentsUI), which lists Downloads, Recent, Images and cloud providers such as Google Drive. No permission is involved. Gmail attachments aren't a picker source: the user saves the attachment first (Downloads or Drive). [verified in source for the intent; inferred for Gmail]
- **Trade-off:** with `accept="image/*"` alone, Android opens the photo picker, which is the nicer UI for screenshots. Adding `application/pdf` swaps it for the file picker. [verified in source]
- **Route 1, `PdfRenderer` → bitmap → the same OCR as a screenshot, is the cheapest.** It's a framework API since API 21 (minSdk is 26), so it adds no dependency and no permission. It's about 60–100 lines of Java inside the local plugin that will run the OCR anyway. Limits: it needs a seekable file descriptor (copy to the app's cache first), a password-protected PDF throws `SecurityException` (the password API is API 35+), one page is open at a time, and you pick the DPI yourself (about 200 DPI is plenty). [verified docs + inferred size]
- **Route 2a, native text layer (`PdfRenderer.Page.getTextContents()`), needs no library either, but only on Android 15+ (API 35), or Android 12–14 with S Extensions 13 (`PdfRendererPreV`).** With minSdk 26 it can only be an optional fast path in front of Route 1. [verified docs]
- **Route 2b, pdf.js (`pdfjs-dist` 6.5.438) in the WebView, adds a dependency:** about 1.75 MB raw / 515 kB gzip (main + worker, modern build). It can run under the current CSP: since 5.7 it has no `eval` at all (the `isEvalSupported` option is removed), the worker is a same-origin module file (allowed by `default-src 'self'`), and with `useWasm: false` it never compiles WebAssembly (which the CSP would block, and `check:csp` forbids `'wasm-unsafe-eval'`). Still, it only reads PDFs that have a text layer, needs a second parser input format, and adds supply-chain surface. [verified in the package source + CSP spec]
- **Recommendation: Route 1 (`PdfRenderer`, first 1–3 pages, about 200 DPI, white background), inside the same local Capacitor plugin as the OCR.** No new dependency, no new permission; the existing `check:apk-permissions` CI check guards it. Optionally add Route 2a later as a fast path on API 35+ or S Extensions ≥ 13. Don't use pdf.js. PDF stays cheap enough to keep in the destination. [inferred]

## 1. Picking a PDF in the WebView

### How the repo picks files today

- "Obnovit ze zálohy" uses a hidden `<input type="file">` with **no `accept` filter**, created and clicked from `pickFile()` in [`src/app/restore.ts`](../../src/app/restore.ts). The comment explains why: "Android greys out Backups that chat or mail apps saved as `application/octet-stream`". The `cancel` event resolves `null`. [verified: repo source]
- No native picker on `main`: `MainActivity.java` registers no local plugin. The Backup folder branch ([`ticket-102-pick-backup-folder`](https://github.com/jiricmi/car-battery-pricing/tree/ticket-102-pick-backup-folder)) adds a local plugin, `BackupFolderPlugin.java` (228 lines, `ACTION_OPEN_DOCUMENT_TREE`, registered with `registerPlugin(...)` in `MainActivity.onCreate`). It's the pattern a Receipt plugin would follow. [verified: repo branches]
- The manifest requests no permissions and removes `INTERNET` explicitly ([`AndroidManifest.xml`](../../android/app/src/main/AndroidManifest.xml)). [verified: repo source]

### What `accept="image/*,application/pdf"` turns into

The chain, followed through the source:

1. **Blink** splits `accept` on commas, trims whitespace, lowercases, and keeps valid MIME types and extensions (`ParseAcceptAttribute`, `CollectAcceptTypes`) ([html_input_element.cc][blink-input], [file_input_type.cc][blink-file]). [verified]
2. **Android WebView** joins them with `,` and passes them to Java (`AwWebContentsDelegate::RunFileChooser`, [aw_web_contents_delegate.cc][aw-delegate]). `FileChooserParamsImpl.getAcceptTypes()` splits on `,` again. `createIntent()` builds `ACTION_GET_CONTENT` + `CATEGORY_OPENABLE`, sets the type to the first accepted MIME type (`image/*`), and puts all of them in `EXTRA_MIME_TYPES` ([AwContentsClient.java][aw-client]). [verified]
3. **Capacitor 9.2.0** `BridgeWebChromeClient.onShowFileChooser`: without a `capture` attribute it calls `showFilePicker`, which uses `fileChooserParams.createIntent()`. With more than one accept type, it also sets `EXTRA_MIME_TYPES` to the same list, then launches it through an `ActivityResultLauncher` (`node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/BridgeWebChromeClient.java`). No permission is requested on this path. Only `capture` + `image/*` asks for `CAMERA`, and only if the manifest declares it. [verified: Capacitor source]
4. **Photo picker vs file picker.** The photo picker (MediaProvider) registers a higher-priority `GET_CONTENT` filter for `image/*` and `video/*`. It reroutes to DocumentsUI whenever `EXTRA_MIME_TYPES` contains a non-media type: `MimeFilterUtils.requiresUnsupportedFilters` ([legacy picker][mp-mime], `PhotoPickerActivity.rerouteGetContentRequestIfRequired` [here][mp-activity]; the modern picker does the same in `shouldRerouteGetContentRequest`, [MainActivity.kt][mp-modern]). Google announced the `GET_CONTENT` takeover "whenever the specified MIME type filter matches image/\* and/or video/\*" ([Android Developers Blog, 2023][photo-picker-blog]). [verified]
   - So `accept="image/*,application/pdf"` opens the **system file picker** (DocumentsUI). [verified]
   - `accept="image/*"` alone opens the **photo picker**. [verified]
5. **What the file picker shows.** DocumentsUI lists the roots of every installed document provider: built-in Downloads, Images and Videos, plus cloud providers. Google Drive is the SAF guide's own example of a document provider ([Storage Access Framework guide][saf]). `GET_CONTENT` returns a `content:` URI ([Intent.ACTION_GET_CONTENT][intent]), and the WebView hands the page a `File` it can read with `arrayBuffer()`. [verified docs]
   - **Drive:** shows up as a root if the Drive app is installed and signed in. [inferred from the SAF guide; on-device check]
   - **Gmail attachments:** Gmail isn't a document provider, so attachments don't appear in the picker. The user opens the mail and saves the PDF to Downloads ("Stáhnout") or to Drive, then picks it. [inferred; on-device check]
   - **Greyed out:** a PDF saved by some app as `application/octet-stream` would be greyed out, as the restore comment describes for Backups. Mitigation: drop the filter (as restore does) and sniff the `%PDF-` magic bytes, at the cost of losing the photo picker. [inferred]

**UX consequence [inferred]:** one button with `image/*,application/pdf` gives the file picker. Screenshots are still reachable through its Images / Recent roots, and DocumentsUI also offers a "Photo Picker" entry (mentioned in the MediaProvider source comment). The alternative is two buttons, "Snímek obrazovky" (`image/*` → photo picker) and "PDF" (`application/pdf` → file picker). [#114](https://github.com/jiricmi/car-battery-pricing/issues/114) decides this.

**Where the bytes go [inferred]:** if the OCR runs natively (ML Kit is an Android library), the bytes have to reach Java anyway. Two options:
- **Keep the `<input>`:** read `File.arrayBuffer()`, send base64 through the Capacitor bridge, and the plugin writes it to `getCacheDir()`. That's fine for a typical invoice of a few hundred kB.
- **Pick natively:** the plugin launches `ACTION_GET_CONTENT` itself, as `BackupFolderPlugin.pick` does with its picker, copies the stream to `getCacheDir()`, and returns only the text.

The native option keeps big screenshots off the bridge and puts picking, PDF rendering and OCR in one call. Either way, no permission: a `GET_CONTENT` result comes with a read grant on that one URI, and the app's cache directory needs none. [inferred; the no-permission part is guarded by `check:apk-permissions`]

## 2. Route 1: `PdfRenderer` → bitmap → OCR

| Aspect | Finding |
|---|---|
| API level | `android.graphics.pdf.PdfRenderer` and `PdfRenderer.Page.render(Bitmap, Rect, Matrix, int)` were added in **API 21** ([PdfRenderer][pdfrenderer], [Page][pdfpage]). The app's `minSdkVersion = 26` and `compileSdkVersion = 37` ([`android/variables.gradle`](../../android/variables.gradle)). Available on every supported device, no library. [verified] |
| Input | "The provided file descriptor must be **seekable**", or the constructor throws `IllegalArgumentException` ([PdfRenderer][pdfrenderer]). A file in the app's cache, opened with `ParcelFileDescriptor.open(file, MODE_READ_ONLY)`, is seekable. Whether a provider's `openFileDescriptor` is seekable depends on the provider (e.g. Drive), so copy to the cache first. [verified docs; copy step inferred] |
| Password / encryption | The API-21 constructor throws `SecurityException` "If the file requires a password or the security scheme is not supported". A constructor that takes a password (`LoadParams`) exists only from **API 35** ([PdfRenderer][pdfrenderer]). **No password support below Android 15:** catch it and say "PDF je chráněný heslem". A PDF that's encrypted only with an owner password (print/copy restrictions, empty user password) should still open, since it needs no password to view. [verified for the exception; owner-password behaviour inferred, on-device check] |
| Pages | `getPageCount()`, `openPage(i)`. "You can have only a single page opened at any given time"; `close()` throws if a page is still open ([PdfRenderer][pdfrenderer]). Multi-page invoices: render pages 0..min(n, 3)−1 in turn and join the OCR text. [verified API; page cap inferred] |
| Page size and DPI | `getWidth()` / `getHeight()` are in points (1/72") ([Page][pdfpage]). Scale with a `Matrix` of `dpi / 72`. The bitmap must be ARGB or RGB_565, and the matrix must be affine ([Page][pdfpage]). ML Kit: "Ideally, each character should be at least 16x16 pixels", with "generally no accuracy benefit" above 24×24 ([ML Kit text recognition v2][mlkit]). [verified] |
| Suggested DPI | 9 pt body text at **200 DPI** has an em of 25 px and a cap height of about 17 px, so it meets ML Kit's 16 px. An A4 page (595×842 pt) at 200 DPI is 1654×2339 px, about 15.5 MB as ARGB_8888 (150 DPI: 8.7 MB; 300 DPI: 34.8 MB). Render one page at a time and recycle the bitmap. [inferred: arithmetic] |
| Background | "It is your responsibility to initialize the bitmap outside the clip" ([Page][pdfpage]). A new bitmap is transparent, so fill it white first (`bitmap.eraseColor(Color.WHITE)`) or the OCR may see text on black. [verified quote; transparent-background effect inferred, on-device check] |
| Threading | The constructor and rendering can be long-running; the API-35 docs say to call them on a worker thread ([PdfRenderer][pdfrenderer]). Use a background thread in the plugin, as with the OCR call. [verified] |
| Untrusted files | "If the file is from an untrusted source it is recommended to run the renderer in a separate, isolated process with minimal permissions" ([PdfRenderer][pdfrenderer]). The app has no permissions and no network, so a malicious PDF could reach little. An isolated process isn't worth it for a nice-to-have. [verified quote; judgment inferred] |
| Into the OCR | ML Kit takes a `Bitmap` directly (`InputImage.fromBitmap(bitmap, rotationDegrees)`) ([ML Kit][mlkit]). A screenshot goes in through `InputImage.fromFilePath`, a PDF page through `fromBitmap`. After that, one code path and one parser. [verified API; design inferred] |
| Code size | In the local plugin that runs the OCR anyway: copy the URI to the cache (~15 lines), open the renderer, loop over up to 3 pages, scale, fill white, render, OCR, close (~40–60 lines), handle `SecurityException` / `IOException` (~10 lines). **About 60–100 lines of Java, no Gradle change, no manifest change.** For scale, Capacitor's whole Share plugin is 237 lines and `BackupFolderPlugin` is 228. [inferred] |
| Dependency / permission | None. `android.graphics.pdf` is in the framework. [verified: API 21 framework class] |

## 3. Route 2: reading the text layer

### 2a. Native, without a library

- `PdfRenderer.Page.getTextContents()` returns `List<PdfPageTextContent>` "ordered left to right and top to bottom". It was **added in API 35** (Android 15), together with `searchText`, `getImageContents`, `getLinkContents` and a password-taking constructor ([Page][pdfpage]). Before API 35, `PdfRenderer` has no text API. [verified]
- `android.graphics.pdf.PdfRendererPreV` has the same API, including `Page.getTextContents()`, for Android 12–14 "from Android R till Android U". It's available through **S Extensions 13** ([PdfRendererPreV][prev], [PdfRendererPreV.Page][prev-page]). S Extensions reach Android 12+ devices through Google Play system updates; check at runtime with `SdkExtensions.getExtensionVersion(Build.VERSION_CODES.S) >= 13`, or on a device with `adb shell getprop | grep build.version.extensions` ([SDK Extensions][sdkext]). [verified]
- With minSdk 26, devices on Android 8–11 (and Android 12–14 without extension 13) have no native text layer. So this can only be a **fast path in front of Route 1**, never the only route. It's about 20–30 more lines (an availability check, then join `getText()` from each page). [verified for availability; size inferred]
- Benefit: exact text, with no OCR errors in amounts and kWh. Cost: a second text shape for the parser ([#113](https://github.com/jiricmi/car-battery-pricing/issues/113)), since the reading order and line breaks of a PDF text layer differ from OCR lines. A scanned PDF has no text layer and still needs Route 1. [inferred]

### 2b. pdf.js (`pdfjs-dist`) in the WebView

| Aspect | Finding |
|---|---|
| Package | `pdfjs-dist` 6.5.438 (npm `latest` on 2026-12-22), Apache-2.0, no runtime dependencies (`@napi-rs/canvas` is optional, for Node) ([npm registry][npm-pdfjs]). **A new npm dependency**, which the ticket wants to avoid. [verified] |
| Bundle size (measured here) | Modern build: `build/pdf.min.mjs` 474 kB raw / 136 kB gzip, plus `build/pdf.worker.min.mjs` 1,272 kB raw / 378 kB gzip, so **about 1.75 MB raw / 515 kB gzip**. Legacy build: 538 + 1,328 kB raw (155 + 395 kB gzip). Optional WASM files in `wasm/`: openjpeg 221 kB, jbig2 104 kB, qcms 97 kB, quickjs 469 kB. The current web app is far smaller. [verified: measured from the npm tarball] |
| `eval` | Since pdf.js **5.7** there's no `eval`: PR [#21005][pdfjs-21005] removed `PostScriptCompiler` / `PostScriptEvaluator` "and also removes the `isEvalSupported` API option, since the `PostScriptCompiler` was the only remaining code where `eval` was used". PR [#21002][pdfjs-21002] replaced it with a WASM compiler plus a JS interpreter fallback. No `new Function` / `eval(` in `build/pdf.mjs` or `build/pdf.worker.mjs` 6.5.438 (grepped). [verified] |
| WASM | Used for PostScript functions (compiled in memory with `new WebAssembly.Module`, JS fallback when that fails), ICC colour (qcms), and JPEG 2000 / JBIG2 image decoding. Disabled with `useWasm: false`, and nothing is fetched without `wasmUrl` (`build/pdf.worker.mjs`). CSP3 gates `new WebAssembly.Module()`, `WebAssembly.compile/instantiate*` on `'wasm-unsafe-eval'` or `'unsafe-eval'` in `script-src`, which falls back to `default-src` ([CSP3][csp3]). The app's `default-src 'self'` has neither, and `scripts/check-csp.mjs` allows no keyword other than `'self'` / `'none'`. Text extraction doesn't decode images, so `useWasm: false` costs nothing for this use. [verified source + spec; "costs nothing" inferred] |
| Worker | `getDocument` needs `GlobalWorkerOptions.workerSrc` ("No "GlobalWorkerOptions.workerSrc" specified" otherwise). pdf.js starts `new Worker(workerSrc, { type: "module" })` for a same-origin URL; only a cross-origin URL is wrapped in a `blob:` URL. If the worker fails, it falls back to a "fake worker" that `import()`s the same file on the main thread (`build/pdf.mjs`, `PDFWorker`). In CSP3, `worker-src` falls back to `child-src`, then `script-src`, then `default-src` ([CSP3][csp3]), so a worker bundled into `dist/` (Vite `new URL(..., import.meta.url)`) loads under `'self'`. [verified] |
| CSP inside the worker | A dedicated worker's CSP comes from **its own response headers**, not from the page's `<meta>` (HTML: "create a policy container from a fetch response"; only `blob:` workers inherit) ([HTML workers][html-workers], [HTML policy containers][html-policy]). Capacitor's local server adds a CSP header only to proxy routes, not to app assets (`WebViewLocalServer.java`). So any worker the app ships runs **without** the CSP. That's a gap in ADR 0003's second layer for any future worker, though the no-`INTERNET` layer still holds. [verified source + spec; consequence inferred] |
| Browser support | The modern build targets "the latest browsers"; the legacy build lists Chrome 125+ ([pdf.js FAQ][pdfjs-faq]). The modern build uses `URL.parse` and `Promise.withResolvers` (grepped), so it needs a recent Android System WebView. That's usually true, since it updates through Play, but it's not guaranteed on every device. Capacitor's default minimum WebView is 60 (`Bridge.DEFAULT_ANDROID_WEBVIEW_VERSION`). [verified; risk inferred] |
| What it gives | `page.getTextContent()` returns text items with positions, only for PDFs that have a text layer. A scanned invoice needs OCR anyway, and rendering through pdf.js to a canvas, then the image to native OCR, is more work than Route 1. [verified API exists; comparison inferred] |

**Verdict on 2b:** technically CSP-compatible (`useWasm: false`, same-origin worker or fake worker, no `eval` since 5.7), but it adds the dependency the ticket wants to avoid, multiplies the web bundle, and still needs Route 1 for scans. Not recommended. [inferred]

## 4. Recommendation

1. **Route 1 only, inside the OCR plugin.** Pick the file, copy it to `getCacheDir()`, and check the first bytes:
   - `%PDF-`: open `PdfRenderer`, then for pages 0..min(count, 3)−1, render at about 200 DPI onto a white ARGB_8888 bitmap, run it through the same OCR as a screenshot, and join the text.
   - Otherwise: OCR the image.

   Delete the cache file afterwards. On `SecurityException` report "PDF je chráněný heslem", on other errors "PDF nejde přečíst". **No new dependency, no new permission, about 60–100 lines of Java.** [inferred]
2. **Optional later:** where `Build.VERSION.SDK_INT >= 35`, or `SdkExtensions.getExtensionVersion(S) >= 13` (via `PdfRendererPreV`), try `getTextContents()` first and fall back to rendering when it returns nothing. Only worth it if the on-device check shows OCR errors on PDF invoices. [inferred]
3. **Picker:** decide in [#114](https://github.com/jiricmi/car-battery-pricing/issues/114) between one button (`image/*,application/pdf`, file picker) and two buttons (photo picker for screenshots, file picker for PDF). Both work without permissions. [inferred]
4. **PDF can stay in the destination:** its marginal cost over the screenshot path is one framework class and about 100 lines. [inferred]

## 5. Checks to run on the device (Pixel 9a, see [#111](https://github.com/jiricmi/car-battery-pricing/issues/111))

1. `accept="image/*,application/pdf"`: confirm the system file picker opens, not the photo picker, and that the Drive root appears and a Drive PDF can be picked.
2. Same picker: confirm a PDF saved from a Gmail attachment (Downloads) is pickable, and whether Gmail appears as a source at all (expected: no).
3. Confirm no PDF is greyed out because it was saved as `application/octet-stream` (e.g. one saved from a chat app).
4. `accept="image/*"` alone: confirm the photo picker opens and screenshots are on top.
5. `PdfRenderer` on a real charging invoice (E.ON / ČEZ / PRE PDF): page count, render time at 200 DPI, whether the OCR reads kWh, amount and date correctly, and whether text on a non-white-filled bitmap misreads.
6. Confirm a PDF with only an owner password (restrictions) opens, and one with a user password throws `SecurityException`.
7. `adb shell getprop | grep build.version.extensions` on the Pixel 9a and any older test phone: whether S Extensions ≥ 13 is present. On Android 15+, compare `getTextContents()` with the OCR on the same invoice.
8. After adding the plugin, `npm run check:apk-permissions` and `npm run check:csp` still pass (they should: no manifest or CSP change).

[blink-input]: https://chromium.googlesource.com/chromium/src/+/refs/heads/main/third_party/blink/renderer/core/html/forms/html_input_element.cc
[blink-file]: https://chromium.googlesource.com/chromium/src/+/refs/heads/main/third_party/blink/renderer/core/html/forms/file_input_type.cc
[aw-delegate]: https://chromium.googlesource.com/chromium/src/+/refs/heads/main/android_webview/browser/aw_web_contents_delegate.cc
[aw-client]: https://chromium.googlesource.com/chromium/src/+/refs/heads/main/android_webview/java/src/org/chromium/android_webview/AwContentsClient.java
[mp-mime]: https://android.googlesource.com/platform/packages/providers/MediaProvider/+/refs/heads/main/src/com/android/providers/media/photopicker/util/MimeFilterUtils.java
[mp-activity]: https://android.googlesource.com/platform/packages/providers/MediaProvider/+/refs/heads/main/src/com/android/providers/media/photopicker/PhotoPickerActivity.java
[mp-modern]: https://android.googlesource.com/platform/packages/providers/MediaProvider/+/refs/heads/main/photopicker/src/com/android/photopicker/MainActivity.kt
[photo-picker-blog]: https://android-developers.googleblog.com/2023/04/photo-picker-everywhere.html
[saf]: https://developer.android.com/guide/topics/providers/document-provider
[intent]: https://developer.android.com/reference/android/content/Intent#ACTION_GET_CONTENT
[pdfrenderer]: https://developer.android.com/reference/android/graphics/pdf/PdfRenderer
[pdfpage]: https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page
[prev]: https://developer.android.com/reference/android/graphics/pdf/PdfRendererPreV
[prev-page]: https://developer.android.com/reference/android/graphics/pdf/PdfRendererPreV.Page
[sdkext]: https://developer.android.com/guide/sdk-extensions
[mlkit]: https://developers.google.com/ml-kit/vision/text-recognition/v2/android
[npm-pdfjs]: https://registry.npmjs.org/pdfjs-dist/latest
[pdfjs-21005]: https://github.com/mozilla/pdf.js/pull/21005
[pdfjs-21002]: https://github.com/mozilla/pdf.js/pull/21002
[pdfjs-faq]: https://github.com/mozilla/pdf.js/wiki/Frequently-Asked-Questions
[csp3]: https://www.w3.org/TR/CSP3/
[html-workers]: https://html.spec.whatwg.org/multipage/workers.html
[html-policy]: https://html.spec.whatwg.org/multipage/browsers.html#creating-a-policy-container-from-a-fetch-response
