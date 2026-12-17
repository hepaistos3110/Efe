# Husky Hava — Android widget

Ana ekranda kuyruk sallayan, göz kırpan bir husky. Dokununca iki patisinin
üstüne kalkar ve Alanya'nın hava durumunu (Open-Meteo) gösterir; 15 sn sonra
ya da tekrar dokununca oturur.

## Derleme
Android SDK gerekir (platform 34). "Efe" bulut ortamında:

```bash
cd husky-widget
yes | sdkmanager --licenses   # SDK yoksa önce cmdline-tools kur
echo "sdk.dir=$ANDROID_HOME" > local.properties
gradle assembleDebug
# APK: app/build/outputs/apk/debug/app-debug.apk
```

Kareleri yeniden çizmek için: `node art/draw.js`
