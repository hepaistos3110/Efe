# Yapay Zekâ — 30 sn Tanıtım (sessiz)

- Video: `yapay-zeka-tanitim.mp4` (1920×1080, 30 fps, 30 sn, ses yok)
- Kurgu: OpenMontage `animated-explainer` hattı, Remotion atelier (elle yazılmış) kompozisyon
- Maliyet: 0 $ (her şey bu makinede üretildi)
- Kaynak veri: TÜİK 2026 — üretken yapay zekâ kullanımı %19,2 (2025) → %37,6 (2026), 16–74 yaş

## Seslendirme için önerilen metin (sahne sürelerine göre)

| Süre | Ekranda | Anlatım (~70 kelime) |
|------|---------|----------------------|
| 0–4 sn | Bir yılda İKİ KAT. | "Bir yılda iki kat." |
| 4–10 sn | %19,2 → %37,6 | "Türkiye'de üretken yapay zekâ kullananların oranı bir yılda yüzde on dokuzdan yüzde otuz yediye çıktı." |
| 10–15,5 sn | 10 insan, 4'ü yanıyor | "Yani her on kişiden yaklaşık dördü artık yapay zekâ kullanıyor." |
| 15,5–22,5 sn | Veri → ağ → Yazar/Çevirir/Çizer/Önerir | "Peki yapay zekâ nedir? Veriden örüntü öğrenen bir yazılım. Yazar, çevirir, çizer, önerir." |
| 22,5–26,5 sn | Düşünür. → Tahmin eder. | "Ama düşünmez; milyonlarca örnekten en olası cevabı tahmin eder." |
| 26,5–30 sn | Sen o 4 kişiden biri misin? | "Peki sen, o dört kişiden biri misin?" |

## Yeniden render

Kaynak dosyaları `projects/yapay-zeka-tanitim/` altına kopyalayıp (`make setup` sonrası):

```bash
.venv/bin/python projects/yapay-zeka-tanitim/render.py final
```

Yazı tipleri (Unbounded, Inter, JetBrains Mono — SIL OFL) `public/fonts/` içinde yerel olarak durur.
