# Yayamaz 🤖: Türkçe Sesli Asistan

Iron Man'deki J.A.R.V.I.S.'ten esinlenen, **Türkçe konuşan** kişisel sesli asistan.
Telefonda ve bilgisayarda çalışır. Söylediğinizi anlar, sesli cevap verir ve komutları yerine getirir.

| | Telefon | Bilgisayar |
|---|:-:|:-:|
| Sesli sohbet, soru-cevap | ✅ | ✅ |
| Saat/tarih, hava durumu, not alma, zamanlayıcı | ✅ | ✅ |
| Google / YouTube / web sitesi açma | ✅ | ✅ |
| Program açma/kapatma, ses ayarı, müzik kontrolü | ❌ | ✅ |
| Klasör açma, dosya oluşturma, ekran görüntüsü, kilitleme, kapatma | ❌ | ✅ |

Beyni Google **Gemini**: anlıyor, karar veriyor ve hangi komutun çalışacağını seçiyor.
Dinleme ve konuşma tarayıcının kendi ses özellikleriyle yapılıyor.

---

## 1. Ücretsiz Gemini API anahtarı alın

1. https://aistudio.google.com/apikey adresine gidin ve Google hesabınızla giriş yapın.
2. **Create API key** düğmesine basın ve `AIza…` ile başlayan anahtarı kopyalayın.
3. Yayamaz'ı ilk açtığınızda **⚙ Ayarlar**'a bu anahtarı yapıştırıp **Kaydet**'e basın.

> ⚠️ Anahtar şifre gibidir: kimseyle paylaşmayın, koda veya GitHub'a yazmayın.
> Yayamaz anahtarı sadece sizin cihazınızda saklar.

## 2. Bilgisayara kurulum (Windows / Mac / Linux)

1. **Python** kurun: https://www.python.org/downloads/
   (Windows'ta kurulum ekranındaki **"Add Python to PATH"** kutusunu işaretleyin.)
2. Bu projeyi indirin: GitHub'da **Code → Download ZIP**, sonra ZIP'i bir klasöre çıkarın.
3. Yayamaz'ı başlatın:
   - **Windows:** `Yayamaz.bat` dosyasına çift tıklayın.
   - **Mac / Linux:** Terminal'de proje klasörüne gidip `python3 pc/george.py` yazın.
4. Tarayıcıda Yayamaz açılır. Sağ üstteki **PC** yazısı yeşilse bilgisayar komutları hazır demektir.
5. **Uygulama gibi yüklemek için:** Chrome veya Edge'de adres çubuğundaki **"Yükle"** simgesine basın.
   Yayamaz, masaüstünde ayrı bir uygulama olarak açılır.

> Siyah pencere (Yayamaz.bat) açık kaldığı sürece bilgisayar komutları çalışır.
> Bilgisayar her açıldığında Yayamaz'ın otomatik başlaması için `Yayamaz.bat` dosyasının kısayolunu
> `Win+R` → `shell:startup` klasörüne koyun.

## 3. Telefona kurulum

Telefonda mikrofonun çalışması için Yayamaz'ın **https** adresinde yayında olması gerekir.

**GitHub Pages ile (ücretsiz, bir kere yapılır):**
1. GitHub'da depo → **Settings → Pages** → *Source* olarak **GitHub Actions**'ı seçin.
2. Kod `main` dalına geldiğinde Yayamaz otomatik olarak şu adreste yayınlanır:
   `https://hepaistos3110.github.io/Efe/`
   (Actions sekmesinden **"Yayamaz'ı yayınla"** işini elle de çalıştırabilirsiniz.)

**Telefona yükleme:**
- **Android (Chrome):** Adresi açın → sağ üst **⋮** → **Ana ekrana ekle / Uygulamayı yükle**.
- **iPhone (Safari):** Adresi açın → **Paylaş** → **Ana Ekrana Ekle**.

Sonra ⚙ Ayarlar'dan API anahtarınızı girin.

## Kullanım

- **Ortadaki çembere dokunun** ve konuşun. Yayamaz dinler, düşünür ve sesli cevap verir.
  Konuşurken tekrar dokunursanız susar.
- **"Sürekli dinle"** açıkken dokunmanıza gerek kalmaz: **"Yayamaz, …"** diye başlayan cümleleri dinler.
  Sadece "Yayamaz" derseniz "Efendim?" diye sorar ve komutu bekler.
- Konuşmak istemezseniz alttaki kutuya yazabilirsiniz.

**Örnek komutlar:**
- "Saat kaç?" / "Bugün günlerden ne?"
- "Ankara'da hava nasıl?"
- "YouTube'da Tarkan aç"
- "Bugün dolar kaç TL?" / "Dün Fenerbahçe maçı kaç kaç bitti?" / "Son dakika haberleri neler?" (internette arar, cevabı sesli söyler)
- "Google'da en iyi pizza tarifi ara" (Google sayfasını açar)
- "5 dakika sonra bana çayı hatırlat"
- "Not al: yarın matematik ödevi var" / "Notlarımı oku"
- "Spotify'ı aç" / "Chrome'u kapat"
- "Sesi yüzde 30 yap" / "Sesi kapat" / "Sonraki şarkı"
- "İndirilenler klasörünü aç"
- "Masaüstüne liste.txt oluştur, içine süt ve ekmek yaz"
- "Ekran görüntüsü al"
- "Bilgisayarı kilitle"
- "Bilgisayarı kapat" (Yayamaz önce onay ister)

## En iyi sonuç için

- **Tarayıcı:** Bilgisayarda Chrome veya Edge, Android'de Chrome, iPhone'da Safari kullanın.
  Firefox sesli dinlemeyi desteklemiyor; orada yazarak kullanabilirsiniz.
- **Ses:** Yayamaz varsayılan olarak Gemini'nin **doğal insan sesiyle** konuşur (ilk ses yaklaşık 1 saniyede başlar).
  ⚙ Ayarlar → **Doğal ses** listesinden erkek/kadın 13 farklı ses seçip **▶ Dinle** ile deneyebilirsiniz.
  Ücretsiz kullanımın günlük bir sınırı vardır; sınır dolarsa veya internet yavaşsa Yayamaz otomatik olarak
  cihazın kendi sesine geçer. Ayarlar'dan "Cihazın kendi sesi"ni de seçebilirsiniz.
- **Model:** Varsayılan `gemini-3.5-flash-lite` çok hızlıdır. Daha akıllı ama daha yavaş cevap için
  Ayarlar'dan `gemini-3.5-flash` yazabilirsiniz.

## Proje yapısı

```
web/           Telefon + bilgisayar uygulaması (HTML/CSS/JavaScript, PWA)
  app.js       Dinleme, konuşma, Gemini bağlantısı ve komutlar
pc/george.py   Bilgisayar modülü: uygulamayı açar, bilgisayar komutlarını yerine getirir
Yayamaz.bat     Windows'ta çift tıklayıp başlatmak için
```

**Yeni komut eklemek:** `web/app.js` içindeki `TOOLS` listesine (tarayıcıda çalışan komutlar) veya
`PC_TOOLS` listesine ve `pc/george.py` içindeki `KOMUTLAR` sözlüğüne (bilgisayar komutları) ekleyin.
Gemini, komutun açıklamasını okuyup ne zaman kullanacağına kendisi karar verir.

## Güvenlik

- Bilgisayar modülü yalnızca bu bilgisayardan (`localhost`) erişilebilir. Başka web sitelerinden gelen komutları reddeder.
- Program adları kontrol edilir; zararlı komut eklenemez.
- Bilgisayarı kapatma/yeniden başlatma için Yayamaz önce sesli onay ister.
