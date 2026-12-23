package io.github.jiricmi.carbatterypricing;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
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
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Reads the text of a Receipt (image or PDF) on the phone with Google ML Kit
 * (docs/adr/0003). Only reads: what the lines mean is decided in src/core/.
 * The TypeScript side is src/adapters/receipt-ocr-plugin.ts.
 */
@CapacitorPlugin(name = "ReceiptOcr")
public class ReceiptOcrPlugin extends Plugin {

    /** Error codes, matched in src/adapters/receipt-ocr.ts. */
    private static final String PASSWORD = "password";
    private static final String UNREADABLE = "unreadable";

    private static final byte[] PDF_MAGIC = "%PDF-".getBytes(StandardCharsets.US_ASCII);
    /** In the cache; only this plugin's files. */
    private static final String TEMP_DIR = "receipt-ocr";
    private static final int PDF_MAX_PAGES = 3;
    /** PdfRenderer measures pages in points (1/72 inch). */
    private static final float PDF_SCALE = 200 / 72f;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    /** Created on the first Receipt; touched only on the executor's thread. */
    private TextRecognizer recognizer;

    /**
     * `{ data }` = the file as base64. Resolves `{ pages: [{ width, height,
     * lines: [{ text, box: { left, top, right, bottom } }] }] }` in pixels of
     * the upright page; rejects with the code `password` or `unreadable`.
     */
    @PluginMethod
    public void recognize(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("data is required", UNREADABLE);
            return;
        }
        executor.execute(() -> {
            try {
                JSObject out = new JSObject();
                out.put("pages", read(Base64.decode(data, Base64.DEFAULT)));
                call.resolve(out);
            } catch (PasswordException e) {
                call.reject("The PDF is protected by a password", PASSWORD, e);
            } catch (Exception | OutOfMemoryError e) {
                // A huge image or page can run out of memory; that must not crash the app.
                call.reject("Reading the Receipt failed: " + e, UNREADABLE);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        // Queued behind a running recognition, so the recognizer isn't closed under it.
        executor.execute(() -> {
            if (recognizer != null) recognizer.close();
        });
        executor.shutdown();
    }

    private JSArray read(byte[] bytes) throws Exception {
        File file = File.createTempFile("receipt", null, emptyTempDir());
        try {
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(bytes);
            }
            return isPdf(bytes) ? readPdf(file) : readImage(file);
        } finally {
            file.delete();
        }
    }

    /** The plugin's own directory in the cache, without files left behind when the process was killed mid-read. */
    private File emptyTempDir() throws IOException {
        File dir = new File(getContext().getCacheDir(), TEMP_DIR);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Creating " + dir + " failed");
        File[] leftovers = dir.listFiles();
        if (leftovers != null) for (File leftover : leftovers) leftover.delete();
        return dir;
    }

    private static boolean isPdf(byte[] bytes) {
        return bytes.length >= PDF_MAGIC.length && Arrays.equals(Arrays.copyOf(bytes, PDF_MAGIC.length), PDF_MAGIC);
    }

    private JSArray readImage(File file) throws Exception {
        JSArray pages = new JSArray();
        // fromFilePath turns the bitmap upright by its EXIF orientation.
        pages.put(recognizePage(InputImage.fromFilePath(getContext(), Uri.fromFile(file))));
        return pages;
    }

    private JSArray readPdf(File file) throws Exception {
        JSArray pages = new JSArray();
        try (
            ParcelFileDescriptor fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
            PdfRenderer renderer = openPdf(fd)
        ) {
            int count = Math.min(renderer.getPageCount(), PDF_MAX_PAGES);
            for (int i = 0; i < count; i++) {
                Bitmap bitmap = renderPage(renderer, i);
                try {
                    pages.put(recognizePage(InputImage.fromBitmap(bitmap, 0)));
                } finally {
                    bitmap.recycle();
                }
            }
        }
        return pages;
    }

    private static PdfRenderer openPdf(ParcelFileDescriptor fd) throws IOException, PasswordException {
        try {
            return new PdfRenderer(fd);
        } catch (SecurityException e) {
            // Documented for a PDF that needs a password.
            throw new PasswordException(e);
        }
    }

    private static Bitmap renderPage(PdfRenderer renderer, int index) {
        try (PdfRenderer.Page page = renderer.openPage(index)) {
            Bitmap bitmap = Bitmap.createBitmap(
                Math.round(page.getWidth() * PDF_SCALE),
                Math.round(page.getHeight() * PDF_SCALE),
                Bitmap.Config.ARGB_8888
            );
            // PdfRenderer leaves the page background transparent.
            bitmap.eraseColor(Color.WHITE);
            Matrix scale = new Matrix();
            scale.setScale(PDF_SCALE, PDF_SCALE);
            page.render(bitmap, null, scale, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            return bitmap;
        }
    }

    private JSObject recognizePage(InputImage image) throws Exception {
        Text text = Tasks.await(recognizer().process(image));
        JSArray lines = new JSArray();
        for (Text.TextBlock block : text.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                Rect box = line.getBoundingBox();
                // Without a position the line can't be placed in a row.
                if (box == null) continue;
                JSObject out = new JSObject();
                out.put("text", line.getText());
                out.put("box", toJson(box));
                lines.put(out);
            }
        }
        JSObject page = new JSObject();
        page.put("width", image.getWidth());
        page.put("height", image.getHeight());
        page.put("lines", lines);
        return page;
    }

    private TextRecognizer recognizer() {
        if (recognizer == null) {
            // MlKitInitProvider is removed from the manifest, so nothing runs at app start.
            try {
                MlKit.initialize(getContext());
            } catch (IllegalStateException e) {
                // Already initialised in this process by an earlier activity.
            }
            recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        }
        return recognizer;
    }

    private static JSObject toJson(Rect rect) {
        JSObject box = new JSObject();
        box.put("left", rect.left);
        box.put("top", rect.top);
        box.put("right", rect.right);
        box.put("bottom", rect.bottom);
        return box;
    }

    private static class PasswordException extends Exception {

        PasswordException(Throwable cause) {
            super(cause);
        }
    }
}
