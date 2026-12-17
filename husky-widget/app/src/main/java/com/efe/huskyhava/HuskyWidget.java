package com.efe.huskyhava;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

/**
 * Husky widget'ı: köpek oturup kuyruk sallar. Dokununca iki patisinin
 * üstüne kalkar ve Alanya'nın hava durumunu gösterir; 15 sn sonra (ya da
 * bir dokunuşla daha) yine oturur.
 */
public class HuskyWidget extends AppWidgetProvider {

    static final String ACTION_TAP = "com.efe.huskyhava.TAP";
    static final String ACTION_SIT = "com.efe.huskyhava.SIT";

    private static final String CITY = "Alanya";
    private static final String URL_WEATHER = "https://api.open-meteo.com/v1/forecast"
            + "?latitude=36.5437&longitude=31.9998"
            + "&current=temperature_2m,weather_code,is_day"
            + "&daily=temperature_2m_max,temperature_2m_min"
            + "&timezone=Europe%2FIstanbul&forecast_days=1";
    private static final long STAND_MS = 15_000;

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("husky", Context.MODE_PRIVATE);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context);
        refreshWeatherAsync(context, null);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (ACTION_TAP.equals(action)) {
            boolean standing = !prefs(context).getBoolean("standing", false);
            prefs(context).edit().putBoolean("standing", standing).apply();
            render(context);
            if (standing) {
                scheduleSit(context);
                refreshWeatherAsync(context, goAsync());
            }
        } else if (ACTION_SIT.equals(action)) {
            prefs(context).edit().putBoolean("standing", false).apply();
            render(context);
        }
    }

    private static void scheduleSit(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.set(AlarmManager.RTC, System.currentTimeMillis() + STAND_MS, pending(context, ACTION_SIT, 2));
    }

    private static PendingIntent pending(Context context, String action, int code) {
        Intent i = new Intent(context, HuskyWidget.class).setAction(action);
        return PendingIntent.getBroadcast(context, code, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void render(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, HuskyWidget.class));
        if (ids.length == 0) return;

        SharedPreferences p = prefs(context);
        boolean standing = p.getBoolean("standing", false);

        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.husky_widget);
        v.setViewVisibility(R.id.sit_flipper, standing ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.stand_group, standing ? View.VISIBLE : View.GONE);

        if (p.contains("temp")) {
            int code = p.getInt("code", 0);
            boolean day = p.getBoolean("day", true);
            v.setTextViewText(R.id.w_icon, icon(code, day));
            v.setTextViewText(R.id.w_temp, Math.round(p.getFloat("temp", 0)) + "°");
            v.setTextViewText(R.id.w_desc, describe(code));
            v.setTextViewText(R.id.w_minmax, String.format(Locale.ROOT, "%d° / %d°",
                    Math.round(p.getFloat("min", 0)), Math.round(p.getFloat("max", 0))));
        } else {
            v.setTextViewText(R.id.w_icon, "🐾");
            v.setTextViewText(R.id.w_temp, "…");
            v.setTextViewText(R.id.w_desc, "Bakıyorum");
            v.setTextViewText(R.id.w_minmax, "");
        }
        v.setTextViewText(R.id.w_city, CITY);
        v.setOnClickPendingIntent(R.id.root, pending(context, ACTION_TAP, 1));
        manager.updateAppWidget(ids, v);
    }

    static void refreshWeatherAsync(Context context, PendingResult result) {
        Context app = context.getApplicationContext();
        new Thread(() -> {
            try {
                fetchWeather(app);
                render(app);
            } catch (Exception ignored) {
                // İnternet yoksa son bilinen hava durumu kalır.
            } finally {
                if (result != null) result.finish();
            }
        }).start();
    }

    private static void fetchWeather(Context context) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(URL_WEATHER).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(8000);
        try {
            if (c.getResponseCode() != 200) throw new IllegalStateException("HTTP " + c.getResponseCode());
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
                String line;
                while ((line = r.readLine()) != null) sb.append(line);
            }
            JSONObject json = new JSONObject(sb.toString());
            JSONObject cur = json.getJSONObject("current");
            JSONObject daily = json.getJSONObject("daily");
            prefs(context).edit()
                    .putFloat("temp", (float) cur.getDouble("temperature_2m"))
                    .putInt("code", cur.getInt("weather_code"))
                    .putBoolean("day", cur.optInt("is_day", 1) == 1)
                    .putFloat("max", (float) daily.getJSONArray("temperature_2m_max").getDouble(0))
                    .putFloat("min", (float) daily.getJSONArray("temperature_2m_min").getDouble(0))
                    .apply();
        } finally {
            c.disconnect();
        }
    }

    static String describe(int code) {
        if (code == 0) return "Açık";
        if (code <= 2) return "Az bulutlu";
        if (code == 3) return "Bulutlu";
        if (code == 45 || code == 48) return "Sisli";
        if (code >= 51 && code <= 57) return "Çiseliyor";
        if (code >= 61 && code <= 67) return "Yağmurlu";
        if (code >= 71 && code <= 77) return "Karlı";
        if (code >= 80 && code <= 82) return "Sağanak";
        if (code >= 85 && code <= 86) return "Kar sağanağı";
        if (code >= 95) return "Fırtınalı";
        return "—";
    }

    static String icon(int code, boolean day) {
        if (code == 0) return day ? "☀️" : "🌙";
        if (code <= 2) return day ? "⛅" : "☁️";
        if (code == 3) return "☁️";
        if (code == 45 || code == 48) return "🌫️";
        if (code >= 51 && code <= 67) return "🌧️";
        if (code >= 71 && code <= 77) return "❄️";
        if (code >= 80 && code <= 82) return "🌦️";
        if (code >= 85 && code <= 86) return "🌨️";
        if (code >= 95) return "⛈️";
        return "🐾";
    }
}
