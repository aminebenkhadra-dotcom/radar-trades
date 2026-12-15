package com.amine.radarspot;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** Radar Spot: follows Amine's spot portfolio. Reads Binance's public prices only: no key, no account, never an order. */
public class MainActivity extends Activity {
    static final String PREFS = "watch";
    private static final int REQ_SAVE = 11, REQ_OPEN = 12;
    private WebView web;
    private byte[] pending;

    static void harden(WebSettings s) {
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setGeolocationEnabled(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= 26) s.setSafeBrowsingEnabled(true);
        WebView.setWebContentsDebuggingEnabled(false);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0F1316);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        harden(s);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return Relay.handle(getApplicationContext(), request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                String sc = u.getScheme();
                if (Relay.HOST.equals(u.getHost()) && "https".equals(sc)) return false;
                // a news headline opens in the phone's browser
                if ("https".equals(sc)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
                    } catch (Exception ignored) {
                    }
                }
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(Relay.HOME);
        if (getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("on", false)) startWatch();
    }

    private void startWatch() {
        try {
            startForegroundService(new Intent(this, WatchService.class));
        } catch (Exception ignored) {
        }
    }

    private void js(String code) {
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript(code, null);
        });
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        Uri u = data == null ? null : data.getData();
        if (req == REQ_SAVE) {
            boolean ok = false;
            if (res == RESULT_OK && u != null && pending != null) {
                try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) {
                    o.write(pending);
                    ok = true;
                } catch (Exception ignored) {
                }
            }
            pending = null;
            js("window.rpSaved&&window.rpSaved(" + ok + ")");
        } else if (req == REQ_OPEN && res == RESULT_OK && u != null) {
            try (InputStream in = getContentResolver().openInputStream(u)) {
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) {
                    b.write(buf, 0, n);
                    if (b.size() > 20 * 1024 * 1024) throw new Exception("too big");
                }
                js("window.rpRestore&&window.rpRestore(" + JSONObject.quote(b.toString("UTF-8")) + ")");
            } catch (Exception e) {
                js("window.rpRestore&&window.rpRestore('')");
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null) web.evaluateJavascript("window.goBack&&window.goBack()", v -> {
            if (!"true".equals(v)) MainActivity.super.onBackPressed();
        });
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private final class Bridge {
        @JavascriptInterface
        public void startWatch(int minutes) {
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("on", true).putInt("minutes", Math.max(15, minutes)).apply();
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !canNotify()) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
                MainActivity.this.startWatch();
            });
        }

        @JavascriptInterface
        public void stopWatch() {
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("on", false).apply();
            runOnUiThread(() -> stopService(new Intent(MainActivity.this, WatchService.class)));
        }

        @JavascriptInterface
        public boolean watching() {
            return getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("on", false);
        }

        @JavascriptInterface
        public boolean canNotify() {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            return nm != null && nm.areNotificationsEnabled();
        }

        @JavascriptInterface
        public String lastCheck() {
            return getSharedPreferences(PREFS, MODE_PRIVATE).getString("last", "");
        }

        @JavascriptInterface
        public void notify(String title, String text, String tag) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !canNotify()) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
                WatchService.alert(getApplicationContext(), title == null ? "Radar Spot" : title, text == null ? "" : text, tag == null ? "rp" : tag);
            });
        }

        @JavascriptInterface
        public void saveFile(String name, String b64, String mime) {
            try {
                pending = Base64.decode(b64, Base64.DEFAULT);
            } catch (Exception e) {
                js("window.rpSaved&&window.rpSaved(false)");
                return;
            }
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime == null ? "application/octet-stream" : mime).putExtra(Intent.EXTRA_TITLE, name);
            runOnUiThread(() -> {
                try {
                    startActivityForResult(i, REQ_SAVE);
                } catch (Exception e) {
                    js("window.rpSaved&&window.rpSaved(false)");
                }
            });
        }

        @JavascriptInterface
        public void openFile() {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            runOnUiThread(() -> {
                try {
                    startActivityForResult(i, REQ_OPEN);
                } catch (Exception ignored) {
                }
            });
        }
    }
}
