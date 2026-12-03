# 🎬 George Video Paneli

Referans videoları yüklediğin, George'un (Claude Code + OpenMontage) bunlardan özgün videolar ürettiği,
üretimi canlı izlediğin, sonuçları izleyip indirdiğin ve onayladıklarını YouTube kanalına attığın şifreli web paneli.
Panel senin Windows bilgisayarında çalışır.

## Kurulum (bir kez, yaklaşık 15 dakika)

1. Depoyu bilgisayarına indir (GitHub → Code → Download ZIP ya da `git clone`).
2. **`Panel-Kur.bat`** dosyasına çift tıkla. Kurulum sırasıyla şunları yapar:
   - Eksik programları kurar: Python, Node.js, Git, FFmpeg, Tailscale.
   - Claude Code'u kurar ve bir kez giriş yapmanı ister. Bunun için Claude Pro/Max aboneliği ya da Anthropic API anahtarı gerekir.
   - Panel şifresini sorar.
   - Gemini anahtarını sorar (isteğe bağlı ama önerilir). Bu anahtar görsel, müzik ve ses üretimini açar.
   - Paneli Windows'ta oturum açılınca **kendiliğinden başlayacak** şekilde kaydeder. Panel çökerse 5 saniye içinde yeniden açılır.
   - Bilgisayar prizdeyken uykuya geçmeyi kapatır.
   - Tailscale Funnel ile panele **sabit bir https linki** verir. İlk seferde Tailscale'e (ücretsiz) giriş yaparsın; Funnel'ı açman için bir link çıkarsa onu da onaylarsın.
3. Kurulumun sonunda link ekrana yazılır ve `panel_data\link.txt` dosyasına kaydedilir. Bu link
   `https://<bilgisayar-adı>.<...>.ts.net` biçimindedir. Telefondan da açılır.

> Panel yalnızca bilgisayar **açık ve oturum açık** olduğu sürece erişilebilir. Bilgisayar yeniden başlayınca
> oturum açılır açılmaz panel kendiliğinden geri gelir. Şifresiz otomatik oturum açmak istersen:
> Win+R → `netplwiz` → "Kullanıcıların bu bilgisayarı kullanmak için…" kutusunun işaretini kaldır.

## YouTube bağlantısı (bir kez)

1. https://console.cloud.google.com adresinde yeni bir proje oluştur.
2. **APIs & Services → Library** bölümünde **YouTube Data API v3**'ü bul ve **Enable** de.
3. **OAuth consent screen** ekranında:
   - Tür olarak *External* seç.
   - Uygulama adı ve e-posta alanlarını doldur.
   - *Test users* listesine kanalının Google hesabını ekle.
4. **Credentials → Create credentials → OAuth client ID** yolunu izle. Tür olarak **Desktop app** seç, oluştur ve JSON dosyasını indir.
5. İndirdiğin dosyayı `panel_data\client_secret.json` adıyla kaydet.
6. **`Panel-YouTube-Bagla.bat`**'a çift tıkla. Açılan tarayıcıda kanalını seç ve izin ver.

Panelin üst köşesinde "▶ Kanal adın" görünür. Bundan sonra her videonun altındaki
**"✔ Onayla ve YouTube'a at"** düğmesi çalışır.

Notlar:
- OAuth uygulaması "Testing" durumundayken Google, bağlantıyı 7 günde bir yenilemeni isteyebilir. Bunu önlemek için consent screen'de **Publish app** de; yalnızca sen kullandığın için incelemeye gerek yoktur.
- Doğrulanmamış uygulamalarla yüklenen videolar YouTube tarafından **özel** olarak kilitlenebilir. Böyle olursa videoyu YouTube Studio'dan herkese açık yap ya da Google'ın API denetim formunu doldur.

## Kullanım

1. **Yeni video gönder** bölümüne bir ya da birkaç referans video sürükle.
2. Bir not yaz (ör. "aynı enerjide ama yemek konusunda, Türkçe, 30 sn"), formatı ve kaç video istediğini seç, gönder.
3. İş sıraya girer. George sırasıyla şu aşamalardan geçer: **video izleniyor → fikir ve senaryo → görsel ve ses üretimi → kurgu ve render → kalite kontrol**. Çubuk ve kayıt akışı canlı güncellenir; "Ayrıntılı kayıt" ile her adımı görebilirsin.
4. İş bitince videolar panelde oynar. **İndir** ile bilgisayarına alabilirsin.
5. Beğenmediğin bir şey varsa "Değişiklik iste" kutusuna yaz. George aynı oturumda kaldığı yerden düzeltir.
6. Beğendiğin videonun başlığını, açıklamasını ve etiketlerini düzenle, görünürlüğü seç ve **Onayla ve YouTube'a at**'a bas.

Aynı anda tek video üretilir; diğer işler sırada bekler. Bilgisayar ya da panel yarıda kapanırsa
iş, açılışta Claude oturumu sürdürülerek kaldığı yerden devam eder.

## Dosyalar

| Yol | Ne |
|---|---|
| `panel/server.py` | Web sunucusu (FastAPI), şifre, API, canlı olay akışı |
| `panel/worker.py` | İş sırası; Claude Code'u `claude -p` ile çalıştırır |
| `panel/prompt.md` | George'a verilen üretim talimatı |
| `panel/progress.py` | Claude'un panele aşama bildirdiği komut |
| `panel/youtube.py` | YouTube yükleme |
| `panel/run.py` | Bekçi: sunucu çökerse yeniden başlatır |
| `panel_data/` | İşler, videolar, şifre özeti, YouTube belirteci (git'e girmez) |

Şifreyi değiştirmek için: `panel\.venv\Scripts\python panel\server.py --sifre` (eski oturumlar kapanır).
Kayıtlar: `panel_data\panel.log`.

## Güvenlik

- Şifre PBKDF2 ile özetlenip saklanır. Oturum çerezi 30 gün geçerlidir ve HttpOnly + SameSite=Strict'tir.
- 15 dakikada 6 hatalı denemeden sonra o adres kilitlenir.
- Sunucu yalnızca `127.0.0.1`'i dinler; dışarıya sadece Tailscale Funnel üzerinden https ile açılır.
- George işleri onay sormadan çalıştırır (`--dangerously-skip-permissions`), çünkü başında kimse yoktur. Paneli yalnızca senin bilgisayarında, kendi deponla kullan; şifreyi kimseyle paylaşma.
