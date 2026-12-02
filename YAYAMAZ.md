# 🐾 Yayamaz: Kızıl Panda Sesli Asistan

Ormanın içinde, bacasından duman tüten tatlı bir evin önünde yaşayan 3D bir kızıl panda.
Türkçe konuşur, sesini duyar, sorularını yanıtlar ve senin onayınla işler yapar.

- **Gece/gündüz döngüsü gerçek saatle çalışır:**
  - Sabah gün doğumu olur.
  - Öğlen sıcak ve güneşlidir.
  - Akşamüstü gün batımı olur.
  - Gece ay, yıldızlar ve ateş böcekleri çıkar, evin pencereleri yanar.
- **Konuşurken ağzı sesle birlikte oynar.** Dinlerken kulaklarını diker, düşünürken patisini çenesine koyar. Ona dokunursan kollarını kaldırıp sevinir.
- **Yetenekleri:**
  - Sohbet eder ve internette arar.
  - Hava durumunu söyler.
  - Zamanlayıcı ve not tutar.
  - Bilgisayarda program açar.
  - Google Takvim, Gmail ve YouTube'u kullanır.
  - WhatsApp mesajı hazırlar.

## 🔒 Onay kuralı: Yayamaz sana sormadan hiçbir şey yapmaz

Aşağıdaki işlemlerden önce ekranda bir onay kartı çıkar. Kart sesli olarak da sorulur, sen **"evet"** ya da **"hayır"** diyebilirsin:

- WhatsApp mesajı
- E-posta gönderme
- Takvime ekleme
- Notları silme
- Program kapatma, dosya oluşturma
- Bilgisayarı kilitleme veya kapatma

"Hayır" dersen işlem yapılmaz. Bu kontrol uygulamanın kendisindedir, yapay zekâ onu atlayamaz.

**WhatsApp:** Yayamaz mesajı hazırlar ve sana gösterir. Onaylarsan WhatsApp açılır, mesaj yazılı gelir. **Gönder tuşuna sen basarsın.** Yayamaz mesajlarını okuyamaz.

## Başlarken

1. Uygulamayı aç:
   - Telefonda: https://hepaistos3110.github.io/Efe/ adresine gir, sonra menüden "Ana ekrana ekle"yi seç.
   - Bilgisayarda: `Yayamaz.bat` dosyasını çift tıkla. Python gerekir. Bu yol program açma ve sistem bilgisi gibi bilgisayar yeteneklerini de açar.
2. ⚙️ **Ayarlar**'ı aç ve **Gemini API anahtarı**nı gir. Ücretsiz anahtarı https://aistudio.google.com/apikey adresinden alabilirsin.
3. Mikrofona ya da pandaya dokun ve konuş. 👂 düğmesini açarsan "Yayamaz, …" deyince seni dinler.

## Google bağlantısı (Takvim, Gmail, YouTube)

Google bunun için senin kendi "istemci kimliğini" (Client ID) istiyor. Bir kere yapman yeterli:

1. https://console.cloud.google.com adresine gir ve yeni bir proje oluştur (örn. "Yayamaz").
2. **APIs & Services → Library** bölümünde şu üçünü etkinleştir:
   - **Google Calendar API**
   - **Gmail API**
   - **YouTube Data API v3**
3. **OAuth consent screen** ekranını doldur:
   - Tür: **External**.
   - Uygulama adı: Yayamaz.
   - Durum: **Testing** olarak kalsın.
   - **Test users** kısmına kendi Gmail adresini ekle.
4. **Credentials → Create credentials → OAuth client ID** adımında şunları seç:
   - Application type: **Web application**.
   - **Authorized JavaScript origins** kısmına şu ikisini ekle:
     - `https://hepaistos3110.github.io`
     - `http://localhost:8765`
5. Oluşan `…apps.googleusercontent.com` kimliğini kopyala. Yayamaz'da **Ayarlar → Google** bölümüne yapıştır ve **Google ile bağlan**'a bas.
6. Google "Bu uygulama doğrulanmadı" uyarısı gösterebilir. Bu normaldir, çünkü uygulama senin kendi uygulaman. **Gelişmiş → Yayamaz'a git** ile devam et.

Bağlantı güvenlik için yaklaşık 1 saat geçerlidir, sonra tekrar "Google ile bağlan" demek gerekir. Erişim anahtarı yalnızca o cihazda kalır.

Örnek komutlar:
- "Bugün takvimimde ne var?"
- "Yarın saat 3'e dişçi randevusu ekle."
- "Okunmamış e-postalarımı oku."
- "YouTube'da Barış Manço aç."

## WhatsApp rehberi

**Ayarlar → WhatsApp rehberi** kısmına her satıra bir kişi yaz. Numarayı ülke koduyla ve boşluksuz yaz:

```
Annem: 905551112233
Ahmet: 905321234567
```

Sonra şöyle diyebilirsin: "Anneme akşama geliyorum diye WhatsApp'tan yaz."

## Dosyalar

| Dosya | Ne işe yarar |
|---|---|
| `web/index.html`, `style.css`, `ui.js` | Arayüz |
| `web/scene.js` | 3D orman, ev, gökyüzü döngüsü ve kızıl panda (three.js) |
| `web/app.js` | Ses tanıma, Gemini, araçlar, onay sistemi |
| `web/google.js` | Takvim, Gmail, YouTube |
| `pc/yayamaz.py` | Bilgisayar modülü (yerel sunucu, `localhost:8765`) |

Deneme için **Ayarlar → Gökyüzü saati** ile sabahı, öğleni, gün batımını veya geceyi hemen görebilirsin.
