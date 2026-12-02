# Video Sistemi — Ev Kuralları (Efe)

Bu depo, video üretimi için **OpenMontage**'ı kullanır. OpenMontage'ın genel kuralları
`AGENT_GUIDE.md` dosyasındadır. Bu dosya, **bu depoya özgü** kararları ve bulut ortamında
öğrenilen pratik çözümleri toplar. Video isteğinde önce `AGENT_GUIDE.md`'yi, sonra bu dosyayı oku.

## Kullanıcı tercihleri

- Dil: Türkçe. Asistanın adı **George**.
- **Bütçe varsayılanı: 0 $.** Kullanıcı açıkça izin vermedikçe ücretli araç (görsel/video/ses
  üretimi, ücretli API) çağırma. Gemini'nin ücretsiz kotası dahil "muhtemelen ücretsiz"
  yolları da önce sor.
- Görüntü kalitesi önceliklidir: hero işler için **Remotion + atelier** (elle yazılmış
  kompozisyon), stok `cut.type` sahneleri değil.
- Ses/müzik genelde sonradan eklenir; sessiz video teslim ederken sahne sürelerine
  bölünmüş bir seslendirme metni de ver.
- Kullanıcı sonucu görmek ister: kısa bir teklif (konsept + motor + maliyet) sun, onay gelince
  sonuna kadar götür ve `decision_log`'a `approval_policy` kaydı düş.

## Teslim yeri

- Çalışma alanı: `projects/<slug>/` (git dışı, geçici).
- Bitmiş her video ve kaynak dosyaları: **`videolar/<slug>/`** altına kopyalanır ve commit edilir
  (`<slug>.mp4`, `Composition.tsx`, `Root.tsx`, `index.tsx`, `art-direction.md`, `render.py`,
  `artifacts/`, `public/`, seslendirme metnini içeren `README.md`).
- Örnek: `videolar/yapay-zeka-tanitim/` — ilk video; yeni işlerde **işleyişini** örnek al,
  görünümünü kopyalama (atelier kuralı: her video yeni bir görsel dil).

## Bulut ortamı için bilinen çözümler

1. **Kurulum** (her yeni oturumda, `.venv` yoksa): `make setup`, sonra
   `.env` içinde `GEMINI_API_KEY=proxy-injected-placeholder` (gerçek anahtarı proxy ekler).
2. **Remotion tarayıcısı:** `remotion.media` engelli. `video_compose`'a şunu ver:
   `"remotion_browser_executable": "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell"`
   (sürüm klasörü değişmişse `ls /opt/pw-browsers/` ile bul).
3. **Concurrency:** makinede 4 çekirdek var → `"concurrency": 4` (8 hata verir).
4. **Yazı tipleri:** render tarayıcısı `fonts.gstatic.com` sertifikasına güvenmez;
   `@remotion/google-fonts` çalışmaz. Woff2 dosyalarını `curl` ile `public/fonts/`'a indir,
   `FontFace` + `staticFile` ile yükle, `delayRender`'a zaman aşımı koy
   (örnek: `videolar/yapay-zeka-tanitim/Composition.tsx` başı).
5. **Engelli hostlar:** `huggingface.co` (Piper Türkçe ses modelleri) ve `pixabay.com`
   (ücretsiz müzik). Ücretsiz ses/müzik gerekirse kullanıcıdan bu iki hosta ağ izni iste.
6. Sessiz videoda `final_review`'ın "effectively silent" uyarısı beklenen durumdur.
7. Render sonrası her sahneden kare çıkarıp (ffmpeg) bak: çakışan metin, erken görünen öğe,
   boş alan.
