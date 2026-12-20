package io.github.jiricmi.carbatterypricing;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.util.Log;
import android.widget.TextView;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Throwaway probe for the on-device checks of the off-phone Backup research.
 * Never merged. Driven by `adb shell am start -n <pkg>/.ProbeActivity --es op <op> ...`;
 * every result goes to logcat with tag "Probe".
 */
public class ProbeActivity extends Activity {

    private static final String TAG = "Probe";
    private static final int REQ_TREE = 1;
    private static final int REQ_CREATE = 2;
    private static final int REQ_OPEN = 3;
    private static final int RW =
        Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;

    private TextView out;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        out = new TextView(this);
        out.setPadding(40, 200, 40, 40);
        setContentView(out);
        run(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        run(intent);
    }

    private SharedPreferences probe() {
        return getSharedPreferences("probe", MODE_PRIVATE);
    }

    private void log(String s) {
        Log.i(TAG, s);
        out.append(s + "\n");
    }

    private void run(Intent intent) {
        String op = intent.getStringExtra("op");
        if (op == null) {
            log("no op");
            return;
        }
        log("op=" + op);
        try {
            switch (op) {
                case "pickTree": {
                    probe().edit().putString("pendingSlot", extra(intent, "slot", "tree")).commit();
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                    i.addFlags(RW | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                    startActivityForResult(i, REQ_TREE);
                    break;
                }
                case "createDoc": {
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("application/json");
                    i.putExtra(Intent.EXTRA_TITLE, extra(intent, "name", "zaloha.json"));
                    startActivityForResult(i, REQ_CREATE);
                    break;
                }
                case "openDoc": {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                    startActivityForResult(i, REQ_OPEN);
                    break;
                }
                case "writeFile":
                    write(Uri.parse(probe().getString("file", "")), intent);
                    break;
                case "readFile":
                    read(Uri.parse(probe().getString("file", "")));
                    break;
                case "writeTree": {
                    Uri tree = Uri.parse(probe().getString(extra(intent, "slot", "tree"), ""));
                    write(childOf(tree, extra(intent, "name", "zaloha.json"), true), intent);
                    break;
                }
                case "readTree": {
                    Uri tree = Uri.parse(probe().getString(extra(intent, "slot", "tree"), ""));
                    read(childOf(tree, extra(intent, "name", "zaloha.json"), false));
                    break;
                }
                case "rewriteTree": {
                    Uri tree = Uri.parse(probe().getString(extra(intent, "slot", "tree"), ""));
                    Uri doc = childOf(tree, extra(intent, "name", "zaloha.json"), false);
                    byte[] same = readBytes(doc);
                    long t0 = System.nanoTime();
                    try (OutputStream os = getContentResolver().openOutputStream(doc, "wt")) {
                        os.write(same);
                    }
                    log("rewrote identical " + same.length + " B in " + (System.nanoTime() - t0) / 1_000_000 + " ms to " + doc);
                    describe(doc);
                    break;
                }
                case "listTree":
                    listTree(Uri.parse(probe().getString(extra(intent, "slot", "tree"), "")));
                    break;
                case "grants":
                    for (UriPermission p : getContentResolver().getPersistedUriPermissions()) {
                        log("grant " + p.getUri() + " r=" + p.isReadPermission() + " w=" + p.isWritePermission());
                    }
                    log("saved file=" + probe().getString("file", null) + " tree=" + probe().getString("tree", null) + " local=" + probe().getString("local", null));
                    break;
                case "marker": {
                    String v = extra(intent, "text", "marker") + " @" + System.currentTimeMillis();
                    getSharedPreferences("CapacitorStorage", MODE_PRIVATE).edit().putString("probe_marker", v).commit();
                    log("marker set: " + v);
                    break;
                }
                case "readMarker":
                    log("marker: " + getSharedPreferences("CapacitorStorage", MODE_PRIVATE).getString("probe_marker", null));
                    break;
                default:
                    log("unknown op");
            }
        } catch (Exception e) {
            log("ERROR " + e);
            Log.e(TAG, "op failed", e);
        }
    }

    private static String extra(Intent i, String key, String def) {
        String v = i.getStringExtra(key);
        return v != null ? v : def;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            log("picker cancelled (req " + requestCode + ")");
            return;
        }
        Uri uri = data.getData();
        try {
            getContentResolver().takePersistableUriPermission(uri, RW);
            log("took persistable grant on " + uri);
        } catch (Exception e) {
            log("ERROR takePersistableUriPermission: " + e);
        }
        String key = requestCode == REQ_TREE ? probe().getString("pendingSlot", "tree") : "file";
        probe().edit().putString(key, uri.toString()).commit();
        log("saved as " + key);
        log("picked (req " + requestCode + "): " + uri + " flags=" + data.getFlags());
        if (requestCode != REQ_TREE) describe(uri);
    }

    private Uri childOf(Uri tree, String name, boolean create) throws Exception {
        ContentResolver cr = getContentResolver();
        String parentId = DocumentsContract.getTreeDocumentId(tree);
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parentId);
        try (Cursor c = cr.query(children, new String[] { Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
            while (c != null && c.moveToNext()) {
                if (name.equals(c.getString(1))) {
                    return DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0));
                }
            }
        }
        if (!create) throw new IllegalStateException("not found: " + name);
        Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree, parentId);
        Uri created = DocumentsContract.createDocument(cr, parent, "application/json", name);
        log("created " + created);
        return created;
    }

    private void listTree(Uri tree) {
        String parentId = DocumentsContract.getTreeDocumentId(tree);
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parentId);
        try (Cursor c = getContentResolver().query(children, new String[] { Document.COLUMN_DISPLAY_NAME, Document.COLUMN_SIZE, Document.COLUMN_FLAGS }, null, null, null)) {
            while (c != null && c.moveToNext()) {
                log("child " + c.getString(0) + " size=" + c.getLong(1) + " flags=" + c.getInt(2));
            }
        }
    }

    private void write(Uri uri, Intent intent) throws Exception {
        String mode = extra(intent, "mode", "wt");
        String text = extra(intent, "text", "{}");
        int repeat = Integer.parseInt(extra(intent, "repeat", "1"));
        StringBuilder sb = new StringBuilder();
        for (int k = 0; k < repeat; k++) sb.append(text);
        byte[] bytes = sb.toString().getBytes(StandardCharsets.UTF_8);
        long t0 = System.nanoTime();
        try (OutputStream os = getContentResolver().openOutputStream(uri, mode)) {
            os.write(bytes);
        }
        log("wrote " + bytes.length + " B mode=" + mode + " in " + (System.nanoTime() - t0) / 1_000_000 + " ms to " + uri);
        describe(uri);
    }

    private byte[] readBytes(Uri uri) throws Exception {
        try (InputStream is = getContentResolver().openInputStream(uri)) {
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) > 0) bo.write(buf, 0, n);
            return bo.toByteArray();
        }
    }

    private void read(Uri uri) throws Exception {
        try (InputStream is = getContentResolver().openInputStream(uri)) {
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) > 0) bo.write(buf, 0, n);
            String s = bo.toString("UTF-8");
            log("read " + s.length() + " chars: " + (s.length() > 200 ? s.substring(0, 200) + "…" : s));
        }
        describe(uri);
    }

    private void describe(Uri uri) {
        try (Cursor c = getContentResolver().query(uri, new String[] { Document.COLUMN_DISPLAY_NAME, Document.COLUMN_SIZE, Document.COLUMN_FLAGS, Document.COLUMN_LAST_MODIFIED }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int flags = c.getInt(2);
                log("doc name=" + c.getString(0) + " size=" + c.getLong(1) + " flags=" + flags
                    + " supportsWrite=" + ((flags & Document.FLAG_SUPPORTS_WRITE) != 0)
                    + " lastModified=" + c.getLong(3));
            }
        } catch (Exception e) {
            log("describe failed: " + e);
        }
    }
}
