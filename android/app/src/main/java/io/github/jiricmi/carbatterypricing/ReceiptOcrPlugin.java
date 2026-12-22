package io.github.jiricmi.carbatterypricing;

// THROWAWAY (ticket #111): measures ML Kit OCR and PdfRenderer on the device.
// Not production code; the real plugin is specified by the map #107.

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Build;
import android.os.Debug;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.os.ext.SdkExtensions;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.common.MlKit;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "ReceiptOcr")
public class ReceiptOcrPlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private TextRecognizer recognizer;
    private boolean usedOnce = false;
    private long initMs = -1;

    @PluginMethod
    public void deviceInfo(PluginCall call) {
        JSObject out = new JSObject();
        out.put("model", Build.MANUFACTURER + " " + Build.MODEL);
        out.put("sdkInt", Build.VERSION.SDK_INT);
        out.put("release", Build.VERSION.RELEASE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            out.put("sExtension", SdkExtensions.getExtensionVersion(Build.VERSION_CODES.S));
        }
        call.resolve(out);
    }

    @PluginMethod
    public void recognize(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("missing data");
            return;
        }
        int dpi = call.getInt("dpi", 200);
        int maxPages = call.getInt("maxPages", 3);
        boolean whiteFill = call.getBoolean("whiteFill", true);
        executor.execute(() -> {
            File file = null;
            try {
                long t0 = SystemClock.elapsedRealtime();
                byte[] bytes = Base64.decode(data, Base64.DEFAULT);
                file = File.createTempFile("receipt", ".bin", getContext().getCacheDir());
                try (FileOutputStream os = new FileOutputStream(file)) {
                    os.write(bytes);
                }
                long writeMs = SystemClock.elapsedRealtime() - t0;

                boolean cold = !usedOnce;
                ensureRecognizer();
                usedOnce = true;

                JSObject out = new JSObject();
                out.put("coldStart", cold);
                out.put("initMs", cold ? initMs : 0);
                out.put("writeMs", writeMs);
                out.put("bytes", bytes.length);
                JSArray pages = new JSArray();
                boolean isPdf = bytes.length >= 5 && new String(bytes, 0, 5, "US-ASCII").equals("%PDF-");
                out.put("kind", isPdf ? "pdf" : "image");
                if (isPdf) {
                    readPdf(file, dpi, maxPages, whiteFill, out, pages);
                } else {
                    long s = SystemClock.elapsedRealtime();
                    InputImage image = InputImage.fromFilePath(getContext(), Uri.fromFile(file));
                    long decodeMs = SystemClock.elapsedRealtime() - s;
                    JSObject page = ocr(image);
                    page.put("decodeMs", decodeMs);
                    pages.put(page);
                }
                out.put("pages", pages);
                out.put("totalMs", SystemClock.elapsedRealtime() - t0);
                out.put("nativeHeapMb", Debug.getNativeHeapAllocatedSize() / 1048576.0);
                call.resolve(out);
            } catch (SecurityException e) {
                call.reject("PDF requires a password or is unsupported: " + e.getMessage(), "PDF_PASSWORD", e);
            } catch (Throwable e) {
                call.reject(e.getClass().getName() + ": " + e.getMessage(), "FAILED", e instanceof Exception ? (Exception) e : null);
            } finally {
                if (file != null) {
                    file.delete();
                }
            }
        });
    }

    // Batch mode: OCRs every file in the app's own external files dir "batch"
    // (pushed with adb), at scale 1 and 2, and writes batch-results.json next to it.
    @PluginMethod
    public void runBatch(PluginCall call) {
        executor.execute(() -> {
            try {
                File dir = getContext().getExternalFilesDir("batch");
                File[] files = dir == null ? null : dir.listFiles();
                JSObject out = new JSObject();
                if (files == null || files.length == 0) {
                    out.put("count", 0);
                    call.resolve(out);
                    return;
                }
                java.util.Arrays.sort(files);
                JSArray results = new JSArray();
                for (File f : files) {
                    byte[] bytes = java.nio.file.Files.readAllBytes(f.toPath());
                    boolean isPdf = bytes.length >= 5 && new String(bytes, 0, 5, "US-ASCII").equals("%PDF-");
                    for (int scale : isPdf ? new int[] {1} : new int[] {1, 2}) {
                        JSObject r = new JSObject();
                        r.put("file", f.getName());
                        r.put("scale", scale);
                        try {
                            long t0 = SystemClock.elapsedRealtime();
                            boolean cold = !usedOnce;
                            ensureRecognizer();
                            usedOnce = true;
                            r.put("coldStart", cold);
                            r.put("initMs", cold ? initMs : 0);
                            JSArray pages = new JSArray();
                            if (isPdf) {
                                readPdf(f, 200, 3, true, r, pages);
                            } else {
                                Bitmap b = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                                if (scale != 1) {
                                    Bitmap s = Bitmap.createScaledBitmap(b, b.getWidth() * scale, b.getHeight() * scale, true);
                                    b.recycle();
                                    b = s;
                                }
                                pages.put(ocr(InputImage.fromBitmap(b, 0)));
                                b.recycle();
                            }
                            r.put("pages", pages);
                            r.put("totalMs", SystemClock.elapsedRealtime() - t0);
                        } catch (Throwable e) {
                            r.put("error", e.getClass().getName() + ": " + e.getMessage());
                        }
                        results.put(r);
                    }
                }
                File resultFile = new File(dir.getParentFile(), "batch-results.json");
                try (FileOutputStream os = new FileOutputStream(resultFile)) {
                    os.write(results.toString(1).getBytes("UTF-8"));
                }
                out.put("count", results.length());
                out.put("resultFile", resultFile.getAbsolutePath());
                call.resolve(out);
            } catch (Throwable e) {
                call.reject(e.getClass().getName() + ": " + e.getMessage());
            }
        });
    }

    private void ensureRecognizer() {
        if (recognizer != null) return;
        long s = SystemClock.elapsedRealtime();
        // MlKitInitProvider is removed from the manifest; initialise lazily.
        try {
            MlKit.initialize(getContext());
        } catch (IllegalStateException alreadyInitialised) {
            // fine
        }
        recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        initMs = SystemClock.elapsedRealtime() - s;
    }

    private void readPdf(File file, int dpi, int maxPages, boolean whiteFill, JSObject out, JSArray pages) throws Exception {
        try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
             PdfRenderer renderer = new PdfRenderer(fd)) {
            int count = renderer.getPageCount();
            out.put("pageCount", count);
            for (int i = 0; i < Math.min(count, maxPages); i++) {
                long s = SystemClock.elapsedRealtime();
                Bitmap bitmap;
                String textLayer = null;
                long textLayerMs = -1;
                try (PdfRenderer.Page p = renderer.openPage(i)) {
                    float scale = dpi / 72f;
                    int w = Math.round(p.getWidth() * scale);
                    int h = Math.round(p.getHeight() * scale);
                    bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                    if (whiteFill) bitmap.eraseColor(Color.WHITE);
                    Matrix m = new Matrix();
                    m.setScale(scale, scale);
                    p.render(bitmap, null, m, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                    if (Build.VERSION.SDK_INT >= 35) {
                        long ts = SystemClock.elapsedRealtime();
                        StringBuilder sb = new StringBuilder();
                        for (android.graphics.pdf.content.PdfPageTextContent c : p.getTextContents()) {
                            sb.append(c.getText()).append('\n');
                        }
                        textLayer = sb.toString();
                        textLayerMs = SystemClock.elapsedRealtime() - ts;
                    }
                }
                long renderMs = SystemClock.elapsedRealtime() - s;
                JSObject page = ocr(InputImage.fromBitmap(bitmap, 0));
                page.put("renderMs", renderMs);
                page.put("renderWidth", bitmap.getWidth());
                page.put("renderHeight", bitmap.getHeight());
                if (textLayer != null) {
                    page.put("textLayer", textLayer);
                    page.put("textLayerMs", textLayerMs);
                }
                bitmap.recycle();
                pages.put(page);
            }
        }
    }

    private JSObject ocr(InputImage image) throws Exception {
        long s = SystemClock.elapsedRealtime();
        Text text = Tasks.await(recognizer.process(image));
        long ocrMs = SystemClock.elapsedRealtime() - s;
        JSObject page = new JSObject();
        page.put("ocrMs", ocrMs);
        page.put("width", image.getWidth());
        page.put("height", image.getHeight());
        page.put("rotation", image.getRotationDegrees());
        page.put("text", text.getText());
        JSArray blocks = new JSArray();
        for (Text.TextBlock b : text.getTextBlocks()) {
            JSObject block = new JSObject();
            block.put("box", box(b.getBoundingBox()));
            JSArray lines = new JSArray();
            for (Text.Line l : b.getLines()) {
                JSObject line = new JSObject();
                line.put("text", l.getText());
                line.put("box", box(l.getBoundingBox()));
                line.put("confidence", l.getConfidence());
                line.put("angle", l.getAngle());
                lines.put(line);
            }
            block.put("lines", lines);
            blocks.put(block);
        }
        page.put("blocks", blocks);
        return page;
    }

    private static JSArray box(Rect r) {
        JSArray a = new JSArray();
        if (r == null) return a;
        a.put(r.left);
        a.put(r.top);
        a.put(r.width());
        a.put(r.height());
        return a;
    }
}
