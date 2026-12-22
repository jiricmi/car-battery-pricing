package io.github.jiricmi.carbatterypricing;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.UriPermission;
import android.content.pm.PackageManager;
import android.content.pm.ProviderInfo;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * The Backup folder through the Storage Access Framework (docs/spec.md §1,
 * §6): a folder the user picks once in the system picker, kept through a
 * persistable read + write grant on its tree URI. Adds no permission
 * (ADR 0003). The TypeScript side is src/adapters/backup-folder-plugin.ts.
 */
@CapacitorPlugin(name = "BackupFolder")
public class BackupFolderPlugin extends Plugin {

    private static final String PHONE_AUTHORITY = "com.android.externalstorage.documents";
    private static final int GRANT =
        Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;

    /** Opens the folder picker. Resolves `{ cancelled: true }` or `{ cancelled: false, uri, name, where? }`. */
    @PluginMethod
    public void pick(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(GRANT | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "pickResult");
    }

    @ActivityCallback
    private void pickResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        Uri tree = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || tree == null) {
            JSObject cancelled = new JSObject();
            cancelled.put("cancelled", true);
            call.resolve(cancelled);
            return;
        }
        try {
            resolver().takePersistableUriPermission(tree, GRANT);
            JSObject picked = new JSObject();
            picked.put("cancelled", false);
            picked.put("uri", tree.toString());
            String name = displayName(folderDocument(tree));
            picked.put("name", name != null ? name : tree.getLastPathSegment());
            String where = where(tree);
            if (where != null) picked.put("where", where);
            call.resolve(picked);
        } catch (Exception e) {
            call.reject("Picking the folder failed: " + e.getMessage(), e);
        }
    }

    /** `{ available }`: the grant is still persisted, the folder exists and supports creating files. */
    @PluginMethod
    public void check(PluginCall call) {
        String uri = call.getString("uri");
        JSObject out = new JSObject();
        out.put("available", uri != null && isAvailable(Uri.parse(uri)));
        call.resolve(out);
    }

    /** `{ missing: true }` or `{ missing: false, text }`; rejects when reading fails. */
    @PluginMethod
    public void read(PluginCall call) {
        String uri = call.getString("uri");
        String name = call.getString("name");
        if (uri == null || name == null) {
            call.reject("uri and name are required");
            return;
        }
        try {
            Uri tree = Uri.parse(uri);
            Uri file = findChild(tree, name);
            JSObject out = new JSObject();
            if (file == null) {
                out.put("missing", true);
                call.resolve(out);
                return;
            }
            try (InputStream in = resolver().openInputStream(file)) {
                if (in == null) throw new IllegalStateException("No input stream for " + file);
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int n;
                while ((n = in.read(buffer)) != -1) bytes.write(buffer, 0, n);
                out.put("missing", false);
                out.put("text", bytes.toString(StandardCharsets.UTF_8.name()));
            }
            call.resolve(out);
        } catch (Exception e) {
            call.reject("Reading " + name + " failed: " + e.getMessage(), e);
        }
    }

    /** Creates `name` in the folder, or overwrites it in place (`"wt"`) so no `name (1)` appears. */
    @PluginMethod
    public void write(PluginCall call) {
        String uri = call.getString("uri");
        String name = call.getString("name");
        String text = call.getString("text");
        if (uri == null || name == null || text == null) {
            call.reject("uri, name and text are required");
            return;
        }
        try {
            Uri tree = Uri.parse(uri);
            Uri file = findChild(tree, name);
            if (file == null) {
                file = DocumentsContract.createDocument(resolver(), folderDocument(tree), "application/json", name);
                if (file == null) throw new IllegalStateException("Creating " + name + " failed");
            }
            try (OutputStream out = resolver().openOutputStream(file, "wt")) {
                if (out == null) throw new IllegalStateException("No output stream for " + file);
                out.write(text.getBytes(StandardCharsets.UTF_8));
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Writing " + name + " failed: " + e.getMessage(), e);
        }
    }

    /** Gives up the persisted grant. Resolves even when there was none. */
    @PluginMethod
    public void release(PluginCall call) {
        String uri = call.getString("uri");
        if (uri != null) {
            try {
                resolver().releasePersistableUriPermission(Uri.parse(uri), GRANT);
            } catch (SecurityException e) {
                // No such grant (already released or never taken): nothing to do.
            }
        }
        call.resolve();
    }

    private ContentResolver resolver() {
        return getContext().getContentResolver();
    }

    private static Uri folderDocument(Uri tree) {
        return DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    }

    private boolean isAvailable(Uri tree) {
        try {
            boolean granted = false;
            for (UriPermission permission : resolver().getPersistedUriPermissions()) {
                if (permission.getUri().equals(tree) && permission.isReadPermission() && permission.isWritePermission()) {
                    granted = true;
                    break;
                }
            }
            if (!granted) return false;
            try (
                Cursor cursor = resolver()
                    .query(folderDocument(tree), new String[] { Document.COLUMN_MIME_TYPE, Document.COLUMN_FLAGS }, null, null, null)
            ) {
                if (cursor == null || !cursor.moveToFirst()) return false;
                boolean isFolder = Document.MIME_TYPE_DIR.equals(cursor.getString(0));
                boolean writable = (cursor.getInt(1) & Document.FLAG_DIR_SUPPORTS_CREATE) != 0;
                return isFolder && writable;
            }
        } catch (Exception e) {
            return false;
        }
    }

    /** The document URI of the folder's direct child called `name`, or null. */
    private Uri findChild(Uri tree, String name) {
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
        try (
            Cursor cursor = resolver()
                .query(children, new String[] { Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME }, null, null, null)
        ) {
            if (cursor == null) throw new IllegalStateException("Listing the folder failed");
            while (cursor.moveToNext()) {
                if (name.equals(cursor.getString(1))) {
                    return DocumentsContract.buildDocumentUriUsingTree(tree, cursor.getString(0));
                }
            }
        }
        return null;
    }

    private String displayName(Uri document) {
        try (Cursor cursor = resolver().query(document, new String[] { Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
            return cursor != null && cursor.moveToFirst() ? cursor.getString(0) : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** `phone` for local storage, else the provider app's label (e.g. "Disk Google"), null when unknown. */
    private String where(Uri tree) {
        String authority = tree.getAuthority();
        if (authority == null) return null;
        if (PHONE_AUTHORITY.equals(authority)) return "phone";
        try {
            PackageManager pm = getContext().getPackageManager();
            // Visible without a <queries> entry: the app holds a URI grant on this provider.
            ProviderInfo provider = pm.resolveContentProvider(authority, 0);
            if (provider == null) return null;
            CharSequence label = provider.applicationInfo.loadLabel(pm);
            return label == null || label.length() == 0 ? null : label.toString();
        } catch (Exception e) {
            return null;
        }
    }
}
