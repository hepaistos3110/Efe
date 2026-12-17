package com.efe.huskyhava;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.os.Bundle;
import android.widget.Button;
import android.widget.Toast;

/** Uygulama açılınca tek bir ekran: widget'ı ana ekrana ekleme düğmesi. */
public class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        Button add = findViewById(R.id.add_widget);
        add.setOnClickListener(v -> {
            AppWidgetManager m = AppWidgetManager.getInstance(this);
            if (m.isRequestPinAppWidgetSupported()) {
                m.requestPinAppWidget(new ComponentName(this, HuskyWidget.class), null, null);
            } else {
                Toast.makeText(this, R.string.manual_hint, Toast.LENGTH_LONG).show();
            }
        });
    }
}
