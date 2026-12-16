package com.amine.radarspot;

import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/** The Excel file « Dashboard Portefeuille CRPT » linked once by the user (a file on the phone or in Google Drive, through the system
 *  file picker). The app keeps the read permission and reads the file again at each opening and at each background check, so a new
 *  version of the file reaches the app by itself. Read only: the app never writes to it. */
final class Linked {
    private static final String KEY = "excel";

    private Linked() {}

    static void set(Context c, Uri u) {
        c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).edit().putString(KEY, u == null ? null : u.toString()).apply();
    }

    static Uri get(Context c) {
        String s = c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).getString(KEY, null);
        return s == null ? null : Uri.parse(s);
    }

    static byte[] bytes(Context c, Uri u) throws Exception {
        try (InputStream in = c.getContentResolver().openInputStream(u)) {
            if (in == null) throw new Exception("no stream");
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) {
                b.write(buf, 0, n);
                if (b.size() > 20 * 1024 * 1024) throw new Exception("too big");
            }
            return b.toByteArray();
        }
    }

    static String name(Context c, Uri u) {
        try (Cursor k = c.getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (k != null && k.moveToFirst()) return k.getString(0);
        } catch (Exception ignored) {
        }
        return "";
    }

    static long modified(Context c, Uri u) {
        try (Cursor k = c.getContentResolver().query(u, new String[]{DocumentsContract.Document.COLUMN_LAST_MODIFIED}, null, null, null)) {
            if (k != null && k.moveToFirst() && !k.isNull(0)) return k.getLong(0);
        } catch (Exception ignored) {
        }
        return 0;
    }

    /** JSON for the page: {ok, name, mod, b64} or {ok:false, err} */
    static String read(Context c, Uri u) {
        JSONObject o = new JSONObject();
        try {
            if (u == null) {
                o.put("ok", false).put("err", "none");
                return o.toString();
            }
            byte[] b = bytes(c, u);
            o.put("ok", true).put("name", name(c, u)).put("mod", modified(c, u)).put("b64", Base64.encodeToString(b, Base64.NO_WRAP));
        } catch (Exception e) {
            try {
                o.put("ok", false).put("err", u == null ? "none" : "read");
            } catch (Exception ignored) {
            }
        }
        return o.toString();
    }
}
