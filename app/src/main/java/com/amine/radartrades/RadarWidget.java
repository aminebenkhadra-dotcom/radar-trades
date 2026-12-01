package com.amine.radartrades;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Home screen widget (1/12/2026): the réglage, the last check, Bitcoin, up to four setups (« Prêt » first) and the Suivi total,
 * as the page last wrote them (Bridge.widget, after every scan, visible or in the background). A tap opens the app.
 */
public class RadarWidget extends AppWidgetProvider {
    static final String KEY = "widget";
    private static final int[] ROWS = {R.id.w_r1, R.id.w_r2, R.id.w_r3, R.id.w_r4};

    /** Called by the page after a scan; stores the summary and redraws every widget. */
    static void save(Context ctx, String json) {
        if (json == null || json.length() > 20000) return;
        ctx.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).commit();
        refresh(ctx);
    }

    /** Redraws every widget, both kinds, from the last summaries (also when the app is opened). */
    static void refresh(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        int[] ids = m.getAppWidgetIds(new ComponentName(ctx, RadarWidget.class));
        if (ids != null && ids.length > 0) for (int id : ids) m.updateAppWidget(id, views(ctx));
        TradesWidget.refresh(ctx);
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, views(ctx));
    }

    private static RemoteViews views(Context ctx) {
        return build(ctx, KEY, R.layout.widget, ROWS, null, 7, "Touche pour ouvrir : le widget se remplit au prochain scan");
    }

    /** One widget drawn from its summary: head, sub, mkt, rows (green, red or orange), alr, foot. tab: the page to open on a tap. */
    static RemoteViews build(Context ctx, String key, int layout, int[] rowIds, String tab, int code, String waiting) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), layout);
        Intent i = new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (tab != null) i.putExtra(MainActivity.EXTRA_TAB, tab);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        String raw = ctx.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).getString(key, null);
        final int[] ROWS = rowIds;
        for (int id : ROWS) v.setViewVisibility(id, android.view.View.GONE);
        if (raw == null) {
            v.setTextViewText(R.id.w_sub, waiting);
            return v;
        }
        try {
            JSONObject o = new JSONObject(raw);
            v.setTextViewText(R.id.w_head, o.optString("head", "Radar Trades"));
            v.setTextViewText(R.id.w_sub, o.optString("sub", ""));
            v.setTextViewText(R.id.w_mkt, o.optString("mkt", ""));
            v.setTextViewText(R.id.w_alr, o.optString("alr", ""));
            JSONArray rows = o.optJSONArray("rows");
            int n = rows == null ? 0 : Math.min(ROWS.length, rows.length());
            for (int k = 0; k < n; k++) {
                JSONObject r = rows.getJSONObject(k);
                v.setViewVisibility(ROWS[k], android.view.View.VISIBLE);
                v.setTextViewText(ROWS[k], r.optString("t", ""));
                String c = r.optString("c", r.optBoolean("ready", false) ? "pos" : "warn");
                v.setTextColor(ROWS[k], "pos".equals(c) ? 0xFF2EBD85 : "neg".equals(c) ? 0xFFF6465D : 0xFFF2B63C);
            }
            if (n == 0) {
                v.setViewVisibility(ROWS[0], android.view.View.VISIBLE);
                v.setTextViewText(ROWS[0], o.optString("empty", "Aucun setup pour l'instant"));
                v.setTextColor(ROWS[0], 0xFF8A9499);
            }
            v.setTextViewText(R.id.w_foot, o.optString("foot", ""));
        } catch (Exception e) {
            v.setTextViewText(R.id.w_sub, "Ouvre l'appli pour mettre à jour");
        }
        return v;
    }
}
