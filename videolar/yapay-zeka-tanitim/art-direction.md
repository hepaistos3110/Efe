# Art Direction — yapay-zeka-tanitim

## Subject
30 saniyelik, SESSİZ, Türkçe yapay zekâ tanıtımı. Türkiye'de üretken YZ kullanımı bir yılda
%19,2 → %37,6 (TÜİK 2026). Görsel problem: ses yokken bir istatistiği ve "YZ nedir"
fikrini yalnızca tipografi ve hareketle okunur kılmak — her metin en az ~1,5 sn ekranda kalmalı.
İleride seslendirme eklenecek; sahne süreleri ~70 kelimelik bir anlatıma uyacak şekilde ayarlandı.

## Palette
- `#060A17` gece mürekkebi (zemin) — karanlık, ekran ışığının parladığı oda hissi
- `#EEF2F8` kâğıt beyazı (ana metin)
- `#38F0DC` elektrik camgöbeği — "yapay zekâ / sinyal"
- `#FFB547` sıcak kehribar — "insan". YZ'yi kullanan insanlar kehribarla yanar
- `#26304D` sönük arduvaz — pasif/kullanmayan, ızgara, ikincil bilgi
İki sıcak/soğuk vurgu bilinçli: soğuk = makine, sıcak = insan. Mor gradyan yok.

## Type personality
- Başlık: **Unbounded** (geniş, geometrik, iddialı) — büyük rakamlar ve slogan
- Gövde: **Inter** — sakin okunurluk
- Veri etiketi: **JetBrains Mono** — kaynak, yıl, "sistem" sesi

## Motion character
Hızlı giriş, sakin tutuş. Girişler `spring` (damping 14-18, hafif aşma); çıkışlar kısa
(8-10 kare) `Easing.in(cubic)`. Sayaç `Easing.out(expo)`. En az 3 farklı yumuşatma.
Hareket yoğunluğu 6/10; bilgi yoğunluğu 3/10 (kare başına tek fikir).

## Layout & rhythm
1920×1080. Sahneler arası düzen değişir: merkez slam → sol hizalı veri → yatay insan dizisi →
ağ diyagramı → bölünmüş mit/gerçek → merkez kapanış. 6 beat, 3-7 sn.

## Signature device
**On insan, dördü yanar.** 10 sade insan figürü yan yana; dördü sırayla kehribar ışıkla
yanar ve üzerlerinden camgöbeği bir sinyal çizgisi geçer. Sahne 3'te tam haliyle, kapanışta
küçük bir yankı olarak (soru: "Sen o dört kişiden biri misin?").

## Anti-references
Stok `text_card`/`stat_card` görünümü; mavi-mor "AI beyni" klişesi; parlayan robot kafası;
her sahnede aynı geçiş; slayt gösterisi hissi.

## Scene plan (30 fps, 900 kare)
| # | Süre | Ana görsel özne | Metin |
|---|------|-----------------|-------|
| 1 | 0.0–4.0 | Dev tipografi slam | "Bir yılda" → "İKİ KAT." |
| 2 | 4.0–10.0 | Sayaç + iki yıl çubuğu | %19,2 → %37,6 · 2025 / 2026 · Kaynak: TÜİK 2026 |
| 3 | 10.0–15.5 | 10 insan figürü, 4'ü yanar (imza) | "Her 10 kişiden yaklaşık 4'ü yapay zekâ kullanıyor." |
| 4 | 15.5–22.5 | Veri → ağ → çıktı diyagramı | "Peki nedir?" / "Veriden örüntü öğrenen yazılım." / Yazar · Çevirir · Çizer · Önerir |
| 5 | 22.5–26.5 | Bölünmüş mit/gerçek | "Düşünür." (üstü çizilir) → "Tahmin eder." |
| 6 | 26.5–30.0 | Merkez kapanış + küçük imza yankısı | "Sen o 4 kişiden biri misin?" |
