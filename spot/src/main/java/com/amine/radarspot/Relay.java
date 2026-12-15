package com.amine.radarspot;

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

/** Serves the bundled page and relays public, read-only data: Binance spot prices, candles and pair list (no key, never an order,
 *  no futures host), CoinGecko, DefiLlama, OKX's public Earn rates, five news feeds, the fear and greed index and the dollar to dirham
 *  rate. Nothing else leaves the phone. */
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
        if (path.equals("/api/v3/ticker/24hr") || path.equals("/api/v3/exchangeInfo")) {
            String q = u.getEncodedQuery();
            return get(BINANCE + path + (q == null ? "" : "?" + q));
        }
        if (path.equals("/fng")) return get("https://api.alternative.me/fng/?limit=30");
        if (path.equals("/fx")) return get("https://open.er-api.com/v6/latest/USD");
        if (path.startsWith("/cg/")) return pass("https://api.coingecko.com/api/v3/" + u.getEncodedPath().substring(4), u);
        if (path.startsWith("/llama/")) return pass("https://api.llama.fi/" + u.getEncodedPath().substring(7), u);
        if (path.equals("/yields/pools")) return get("https://yields.llama.fi/pools");
        if (path.equals("/okx/api/v5/finance/savings/lending-rate-summary")
                || path.matches("/okx/api/v5/finance/staking-defi/(eth|sol)/apy-history")) {
            return pass("https://www.okx.com/" + u.getEncodedPath().substring(5), u);
        }
        if (path.startsWith("/news/")) {
            String feed = feed(path.substring(6));
            if (feed != null) return get(feed);
        }
        if (!path.equals("/") && !path.equals("/index.html")) return reply(404, "Not Found", "text/plain", new ByteArrayInputStream(new byte[0]));
        try {
            return new WebResourceResponse("text/html", "utf-8", ctx.getAssets().open("index.html"));
        } catch (Exception e) {
            return reply(404, "Not Found", "text/plain", new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String feed(String key) {
        switch (key) {
            case "cryptoast": return "https://cryptoast.fr/feed/";
            case "jdc": return "https://journalducoin.com/feed/";
            case "cointribune": return "https://www.cointribune.com/feed/";
            case "cointelegraph": return "https://cointelegraph.com/rss";
            case "coindesk": return "https://www.coindesk.com/arc/outboundfeeds/rss/";
            case "fng": return "https://api.alternative.me/fng/?limit=30";
            default: return null;
        }
    }

    private static WebResourceResponse pass(String target, Uri u) {
        String q = u.getEncodedQuery();
        return get(target + (q == null ? "" : "?" + q));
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
            c.setRequestProperty("Accept", "*/*");
            c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) RadarSpot");
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            if (in == null) in = new ByteArrayInputStream(new byte[0]);
            if (code >= 300 && code < 400) code = 502;
            String reason = c.getResponseMessage();
            String ct = c.getContentType();
            String mime = ct != null && (ct.contains("xml") || ct.contains("rss")) ? "text/xml" : "application/json";
            return reply(code, reason == null || reason.isEmpty() ? "Status" : reason, mime, in);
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
