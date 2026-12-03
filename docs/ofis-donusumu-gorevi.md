# YTBU Plaza: ofis dönüşümü görevi

Bu metni bilgisayardaki `ytbu` oturumuna (YouTube Shorts üretim sistemi) olduğu gibi yapıştır.

---

Bilgisayar kuralım geçerli: bir dosyayı silmeden, sunucu başlatmadan ya da bilgisayarda herhangi bir işlem yapmadan önce bana sor.

**İstek:** Şu anki ajan ofisimi (AJANLAR.md'deki `/office/`, `server.mjs`, port 5173) aşağıdaki tarzda yeni bir ofise çevir. Eski ofis arayüzünü sil. Ajanlarımı ve biriktirdikleri her şeyi sakla.

## 1. Önce yedekle (hiçbir şey kaybolmayacak)

Silmeden önce şunları tarihli bir `yedek/` klasörüne kopyala:

- `.claude/agents/*.md`: Kerem, Elif, Defne, Mert ve Selin
- Ajanların durum ve kayıt JSON dosyası
- `trends/`, `episodes/` ve hafıza dosyaları
- Eski ofis dosyaları

Ajanların adları, rolleri ve geçmişleri aynen kalacak. `.env` dosyasına dokunma, içeriğini asla ekrana yazdırma.

## 2. Yeni ofisin görünümü

Referans: Instagram'daki @yapayzekaofisi "GÜN 8" videosu.

Genel görünüm: Karanlık arka planda, yukarıdan bakan izometrik bir 3D plaza. Zemin krem ya da açık gri olacak. Ofisin içinde şunlar olacak:

- Her ajan için cam bölmeli bir kabin, içinde masa, monitör ve ofis sandalyesi.
- Her masada ajanın adı ve o an yaptığı işi gösteren küçük bir etiket.
- Saksı bitkileri.
- Cam duvarlı bir toplantı odası ve siyah rafların durduğu bir sunucu odası.
- Lobi koltukları ve bir resepsiyon.
- Mavi ve turuncu yataklı dinlenme odaları.
- Dışarıda çim şeridi ve kaldırım.
- Üstteki koyu duvarda tabela logosu.

Altta bir alt yazı şeridi olacak, köşede de durum renklerini açıklayan küçük bir lejant. Ofis aynı adreste ve aynı sunucuyla açılacak, ajan durumlarını da aynı veri dosyasından okuyacak.

## 3. Ajanlar insan gibi hareket etsin

Ajanlar şunları yapsın:

- Yürüyerek dolaşmak.
- Masaya oturup klavyede yazmak.
- İş devrederken ekip arkadaşının masasına dosya götürmek.
- Kahve ve su molası vermek.
- Toplantı odasında buluşmak.
- Boşta kaldığında esnemek ya da telefona bakmak.

Her hareket ajanın gerçek durumuna (working, done, idle) ve kayıttaki olaylara bağlı olsun. Rastgele dolaşmasınlar.

## 4. Çalışma şekli: ultra seviye

Her ajanın tanım dosyasına şunlar eklenecek:

- **Net bir kontrol listesi:** ajanın her işte tek tek kontrol edeceği adımlar.
- **Teslim formatı:** işin nasıl teslim edileceği. Kim, neyi, hangi dosyaya, hangi kontrollerden geçerek teslim ediyor, açıkça yazsın.
- **Kalite kapısı:** Elif'in kalite kontrolü geçmeden iş Selin'e geçmeyecek.

`CLAUDE.md` içindeki bütün kurallar aynen geçerli kalacak ve her ajanın tanım dosyasında açıkça hatırlatılacak:

- Liste videosu yasak.
- Özgünlük ve kalite kuralları.
- YouTube'a yükleme yalnızca benim onayımla yapılır.
- Parayla ilgili hiçbir işlem yapılmaz.
- Kimseye mesaj gönderilmez.

Her asistan her işini özenle ve tam benim dediğim gibi yapacak.

## 5. Kızıl panda ve sincap

- Ofisin ortasında bir kızıl panda ile bir sincap birlikte gezinsin.
- Bir köşede iki küçük kulübeleri olsun:
  - Pandanın kulübesinin üstünde **"YAYAMAZ"** yazsın.
  - Sincabın kulübesinin üstünde **"PİS SİNCOB"** yazsın.

## 6. Bitirince

- Ofisi açmak için benden izin iste.
- İzin verirsem ofisi aç ve bana bir ekran görüntüsü göster.
- Neyin değiştiğini ve yedeğin nerede olduğunu Türkçe olarak özetle.
