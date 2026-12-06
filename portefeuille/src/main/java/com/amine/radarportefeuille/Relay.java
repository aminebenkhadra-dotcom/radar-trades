package com.amine.radarportefeuille;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

/** Serves the bundled page and relays three kinds of public data: Binance spot prices and candles (no key), the fear and greed
 *  index (alternative.me) and the dollar to dirham rate (open.er-api.com). Nothing else leaves the phone. */
final class Relay {
    static final String HOST = "radar.local";
    static final String HOME = "https://" + HOST + "/";
    private static final String BINANCE = "https://api.binance.com";

    private Relay() {}

    static WebResourceResponse handle(Context ctx, WebResourceRequest request) {
        Uri u = request.getUrl();
        if (!HOST.equals(u.getHost())) return null;
        String path = u.getPath() == null ? "/" : u.getPath();
        if (path.equals("/api/v3/ticker/price") || path.equals("/api/v3/klines")) {
            String sym = u.getQueryParameter("symbol"), syms = u.getQueryParameter("symbols");
            if (sym != null && !sym.matches("[A-Z0-9]{2,20}USDT")) return deny();
            if (syms != null && !syms.matches("\\[(\"[A-Z0-9]{2,20}USDT\",?){1,60}\\]")) return deny();
            String q = u.getEncodedQuery();
            return get(BINANCE + path + (q == null ? "" : "?" + q));
        }
        if (path.equals("/fng")) return get("https://api.alternative.me/fng/?limit=30");
        if (path.equals("/fx")) return get("https://open.er-api.com/v6/latest/USD");
        if (!path.equals("/") && !path.equals("/index.html")) return reply(404, "Not Found", "text/plain", new ByteArrayInputStream(new byte[0]));
        try {
            return new WebResourceResponse("text/html", "utf-8", ctx.getAssets().open("index.html"));
        } catch (Exception e) {
            return reply(404, "Not Found", "text/plain", new ByteArrayInputStream(new byte[0]));
        }
    }

    private static WebResourceResponse deny() {
        return reply(403, "Forbidden", "application/json", new ByteArrayInputStream("{}".getBytes()));
    }

    private static WebResourceResponse get(String address) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(address).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setInstanceFollowRedirects(false);
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) RadarPortefeuille");
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            if (in == null) in = new ByteArrayInputStream(new byte[0]);
            if (code >= 300 && code < 400) code = 502;
            String reason = c.getResponseMessage();
            return reply(code, reason == null || reason.isEmpty() ? "Status" : reason, "application/json", in);
        } catch (Exception e) {
            if (c != null) c.disconnect();
            return reply(502, "Bad Gateway", "application/json", new ByteArrayInputStream("{}".getBytes()));
        }
    }

    private static WebResourceResponse reply(int code, String reason, String mime, InputStream body) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        return new WebResourceResponse(mime, "utf-8", code, reason, h, body);
    }
}
