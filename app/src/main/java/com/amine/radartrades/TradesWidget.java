package com.amine.radartrades;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;

/**
 * Second home screen widget (1/12/2026, « un autre widget pour les trades actifs »): the open positions read on Binance and the
 * trades followed by hand, each with its result in $ and R, its stop and TP, a warning when the stop is missing; the total on top.
 * Drawn from the summary the page writes after each read of the positions. A tap opens « Mes trades ».
 */
public class TradesWidget extends AppWidgetProvider {
    static final String KEY = "widget_trades";
    private static final int[] ROWS = {R.id.w_r1, R.id.w_r2, R.id.w_r3, R.id.w_r4, R.id.w_r5};

    static void save(Context ctx, String json) {
        if (json == null || json.length() > 20000) return;
        ctx.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).commit();
        refresh(ctx);
    }

    static void refresh(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        int[] ids = m.getAppWidgetIds(new ComponentName(ctx, TradesWidget.class));
        if (ids != null && ids.length > 0) for (int id : ids) m.updateAppWidget(id, views(ctx));
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, views(ctx));
    }

    private static android.widget.RemoteViews views(Context ctx) {
        return RadarWidget.build(ctx, KEY, R.layout.widget_trades, ROWS, "trades", 8,
                "Touche pour ouvrir : le widget se remplit à la prochaine lecture de tes positions");
    }
}
