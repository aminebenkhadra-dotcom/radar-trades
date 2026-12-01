package com.amine.radartrades;

import android.app.Activity;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Full-screen alert (1/12/2026, « je rate les notifications »): shown by the notification's full-screen intent, even on the locked
 * screen. Big title and text, « Ouvrir » to go to the trade, « Fermer » to dismiss.
 */
public class AlertActivity extends Activity {
    static final String EX_TITLE = "t", EX_TEXT = "x", EX_TAG = "g", EX_TAB = "b";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        final Intent in = getIntent();
        final String tag = in.getStringExtra(EX_TAG), tab = in.getStringExtra(EX_TAB);
        float d = getResources().getDisplayMetrics().density;
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(0xFF0A1112);
        int pad = (int) (28 * d);
        box.setPadding(pad, pad, pad, pad);
        TextView brand = new TextView(this);
        brand.setText("RADAR TRADES");
        brand.setTextColor(0xFFF2B63C);
        brand.setTextSize(14);
        brand.setLetterSpacing(0.2f);
        brand.setGravity(Gravity.CENTER);
        TextView title = new TextView(this);
        title.setText(in.getStringExtra(EX_TITLE));
        title.setTextColor(0xFFFFFFFF);
        title.setTextSize(30);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        title.setPadding(0, (int) (18 * d), 0, (int) (14 * d));
        TextView text = new TextView(this);
        text.setText(in.getStringExtra(EX_TEXT));
        text.setTextColor(0xFFC9D1D4);
        text.setTextSize(18);
        text.setGravity(Gravity.CENTER);
        text.setLineSpacing(0, 1.15f);
        Button go = button("Ouvrir le trade", 0xFFF2B63C, 0xFF111111, d);
        go.setOnClickListener(v -> {
            Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            if (tab != null) i.putExtra(MainActivity.EXTRA_TAB, tab);
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null && Build.VERSION.SDK_INT >= 26) km.requestDismissKeyguard(this, null);
            startActivity(i);
            cancel(tag);
            finish();
        });
        Button close = button("Fermer", 0xFF1C2629, 0xFFFFFFFF, d);
        close.setOnClickListener(v -> {
            cancel(tag);
            finish();
        });
        box.addView(brand);
        box.addView(title);
        box.addView(text);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (int) (56 * d));
        lp.topMargin = (int) (28 * d);
        box.addView(go, lp);
        LinearLayout.LayoutParams lp2 = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (int) (56 * d));
        lp2.topMargin = (int) (12 * d);
        box.addView(close, lp2);
        setContentView(box);
    }

    private Button button(String label, int bg, int fg, float d) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(17);
        b.setTextColor(fg);
        GradientDrawable g = new GradientDrawable();
        g.setColor(bg);
        g.setCornerRadius(14 * d);
        b.setBackground(g);
        return b;
    }

    /** Closing the screen also stops the alarm sound of the notification. */
    private void cancel(String tag) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && tag != null) nm.cancel(tag, 2);
    }
}
