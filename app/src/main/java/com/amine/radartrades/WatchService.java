package com.amine.radartrades;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Keeps a hidden copy of the scanner page alive, asks it to rescan on a timer and turns the
 * "ready" setups it reports into notifications.
 */
public class WatchService extends Service {
    private static final String CH_RUN = "watch";
    private static final String CH_ALERT = "setups";
    private static final String CH_PROTECT = "protect";
    /* 1/12/2026: big alerts (pop-up at the top, shown on the locked screen, full screen when locked) with the usual notification sound:
       the alarm sound of the first version was too harsh. A channel's sound cannot change once created, hence new ids */
    private static final String CH_ALERT_LOUD = "setups_big";
    private static final String CH_PROTECT_LOUD = "protect_big";
    private static final String ACTION_TICK = "com.amine.radartrades.TICK";
    private static final int RUN_ID = 1;

    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private PowerManager.WakeLock lock;
    private boolean pageReady;
    private boolean scanPending;

    static void channels(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel run = new NotificationChannel(CH_RUN, "Surveillance en cours", NotificationManager.IMPORTANCE_LOW);
        run.setShowBadge(false);
        nm.createNotificationChannel(run);
        nm.createNotificationChannel(new NotificationChannel(CH_ALERT, "Setups prêts selon les règles", NotificationManager.IMPORTANCE_HIGH));
        NotificationChannel pr = new NotificationChannel(CH_PROTECT, "Protection de mes positions", NotificationManager.IMPORTANCE_HIGH);
        pr.setDescription("Stop absent ou partiel, protection illisible, liquidation proche, sortie à envisager");
        nm.createNotificationChannel(pr);
        nm.deleteNotificationChannel("setups_loud");
        nm.deleteNotificationChannel("protect_loud");
        AudioAttributes aa = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        long[] vib = {0, 300, 200, 300};
        NotificationChannel la = new NotificationChannel(CH_ALERT_LOUD, "Trade prêt · grande alerte", NotificationManager.IMPORTANCE_HIGH);
        la.setDescription("Pop-up en haut de l'écran, plein écran si le téléphone est verrouillé, son habituel des notifications");
        la.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), aa);
        la.enableVibration(true);
        la.setVibrationPattern(vib);
        la.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(la);
        NotificationChannel lp = new NotificationChannel(CH_PROTECT_LOUD, "Protection de mes positions · grande alerte", NotificationManager.IMPORTANCE_HIGH);
        lp.setDescription("Pop-up et plein écran : stop absent, liquidation proche, sortie à envisager");
        lp.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), aa);
        lp.enableVibration(true);
        lp.setVibrationPattern(vib);
        lp.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(lp);
    }

    /** Alert settings of the page (Réglages › Alertes): loud sound and full screen, both on by default. */
    static boolean loud(Context ctx) {
        return ctx.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).getBoolean("loud", true);
    }

    static boolean full(Context ctx) {
        return ctx.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).getBoolean("full", true);
    }

    /** Android 14 asks the user to allow full-screen alerts; before, they are allowed by the manifest. */
    static boolean fullOk(Context ctx) {
        if (Build.VERSION.SDK_INT < 34) return true;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        return nm != null && nm.canUseFullScreenIntent();
    }

    private static PendingIntent open(Context ctx, String tab, int code) {
        Intent i = new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (tab != null) i.putExtra(MainActivity.EXTRA_TAB, tab);
        return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void alert(Context ctx, String title, String text, String tag, String tab) {
        alertOn(ctx, CH_ALERT, title, text, tag, tab);
    }

    /** Position protection alerts go to their own channel, separate from new setups. */
    static void alertOn(Context ctx, String channel, String title, String text, String tag, String tab) {
        channels(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        boolean big = loud(ctx);
        String ch = !big ? channel : CH_PROTECT.equals(channel) ? CH_PROTECT_LOUD : CH_ALERT_LOUD;
        int code = 100 + Math.abs(tag.hashCode() % 1000);
        Notification.Builder b = new Notification.Builder(ctx, ch)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setAutoCancel(true)
                .setColor(0xFFF2B63C)
                .setContentIntent(open(ctx, tab, code));
        if (big) {
            b.setCategory(Notification.CATEGORY_REMINDER).setVisibility(Notification.VISIBILITY_PUBLIC);
            if (full(ctx) && fullOk(ctx)) {
                Intent fi = new Intent(ctx, AlertActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION)
                        .putExtra(AlertActivity.EX_TITLE, title).putExtra(AlertActivity.EX_TEXT, text)
                        .putExtra(AlertActivity.EX_TAG, tag).putExtra(AlertActivity.EX_TAB, tab);
                b.setFullScreenIntent(PendingIntent.getActivity(ctx, 3000 + code, fi, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE), true);
            }
        }
        nm.notify(tag, 2, b.build());
    }

    private Notification running(String text) {
        return new Notification.Builder(this, CH_RUN)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("Radar Trades surveille le marché")
                .setContentText(text)
                .setOngoing(true)
                .setContentIntent(open(this, null, 1))
                .build();
    }

    private boolean foreground(String text) {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(RUN_ID, running(text), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            } else {
                startForeground(RUN_ID, running(text));
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        channels(this);
        if (!foreground("Démarrage…")) {
            stopSelf();
            return;
        }
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "radartrades:scan");
            lock.setReferenceCounted(false);
        }
        web = new WebView(getApplicationContext());
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        MainActivity.harden(s);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return Relay.handle(getApplicationContext(), request);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                if (scanPending) scan();
            }
        });
        web.loadUrl(Relay.HOME + "?bg=1");
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (web == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE).getBoolean("on", false)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        scheduleNext();
        scan();
        return START_STICKY;
    }

    private PendingIntent tick() {
        Intent i = new Intent(this, WatchService.class).setAction(ACTION_TICK);
        return PendingIntent.getForegroundService(this, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /**
     * The next check falls 75 seconds after the close of a candle of the chosen length (15, 30 or 60 minutes, on Binance's UTC
     * grid), so each check reads a candle that has just closed: a setup ready for a single 15-minute candle is still caught.
     * Exact alarm when allowed (USE_EXACT_ALARM, or SCHEDULE_EXACT_ALARM up to Android 12L): an inexact one may come up to
     * 75 % of the wait late, a 30-minute check then running every 30 to 52 minutes (19/11/2026, ready setups never notified).
     */
    static long nextCheck(long now, int minutes) {
        long p = Math.max(15, minutes) * 60000L;
        return (now / p + 1) * p + 75000L;
    }

    /** Same grid, any length: the 5-minute checks of the price alerts. */
    static long nextCheckMin(long now, int minutes) {
        long p = Math.max(1, minutes) * 60000L;
        return (now / p + 1) * p + 20000L;
    }

    static boolean exactOk(Context ctx) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    private void scheduleNext() {
        AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        SharedPreferences p = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE);
        /* price alerts (mémo 4): every 5 minutes while a price is less than 5 % from a threshold, reported by the page at each check */
        boolean soon = p.getLong("palSoon", 0) > System.currentTimeMillis() - 30 * 60000L;
        long at = soon ? nextCheckMin(System.currentTimeMillis(), 5) : nextCheck(System.currentTimeMillis(), p.getInt("minutes", 15));
        boolean exact = exactOk(this);
        try {
            if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, tick());
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, tick());
        } catch (SecurityException e) {
            exact = false;
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, tick());
        }
        p.edit().putLong("next", at).putBoolean("exact", exact).apply();
    }

    private void scan() {
        if (!pageReady) {
            scanPending = true;
            return;
        }
        scanPending = false;
        /* released by done(); a scan of several Levels (up to 1000 cryptos) can take more than 4 minutes */
        if (lock != null) lock.acquire(8 * 60 * 1000L);
        SharedPreferences p = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE);
        web.evaluateJavascript("window.bgScan&&window.bgScan(" + p.getBoolean("top10", false) + ","
                + p.getBoolean("top50", false) + ")", null);
    }

    private final class Bridge {
        @JavascriptInterface
        public void notify(String title, String text, String tag, String tab) {
            alert(getApplicationContext(), title, text, tag == null ? "setup" : tag, tab);
        }

        /** Price alerts: true while a price is less than 5 % from a threshold, for checks every 5 minutes. */
        @JavascriptInterface
        public void palSoon(boolean near) {
            getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE).edit().putLong("palSoon", near ? System.currentTimeMillis() : 0).apply();
        }

        @JavascriptInterface
        public void protect(String title, String text, String tag, String tab) {
            alertOn(getApplicationContext(), CH_PROTECT, title, text, tag == null ? "protect" : tag, tab);
        }

        /** Same fixed read-only account queries as the visible page, so open positions can be checked in the background. */
        @JavascriptInterface
        public void api(final int id, final String exchange, final String name) {
            new Thread(() -> {
                final String[] r = Exchanges.call(getApplicationContext(), String.valueOf(exchange), String.valueOf(name));
                final String status = r[0].matches("\\d{1,3}") ? r[0] : "0";
                main.post(() -> {
                    if (web != null) {
                        web.evaluateJavascript("window.onApi&&window.onApi(" + id + "," + status + ","
                                + JSONObject.quote(r[1]) + ")", null);
                    }
                });
            }).start();
        }

        @JavascriptInterface
        public boolean hasKeys(String exchange) {
            return exchange != null && Vault.has(getApplicationContext(), exchange);
        }

        /** Home screen widget: the page's summary after a background scan. */
        @JavascriptInterface
        public void widget(String json) {
            RadarWidget.save(getApplicationContext(), json);
        }

        /** Widget of the active trades: the page's summary after each read of the positions. */
        @JavascriptInterface
        public void widgetTrades(String json) {
            TradesWidget.save(getApplicationContext(), json);
        }

        @JavascriptInterface
        public void done(String summary) {
            final String line = new SimpleDateFormat("HH:mm", Locale.FRANCE).format(new Date())
                    + " · " + (summary == null ? "" : summary);
            getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE).edit().putString("last", line).apply();
            main.post(() -> {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.notify(RUN_ID, running("Dernier contrôle " + line));
                if (lock != null && lock.isHeld()) lock.release();
            });
        }
    }

    @Override
    public void onDestroy() {
        AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(tick());
        if (lock != null && lock.isHeld()) lock.release();
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
