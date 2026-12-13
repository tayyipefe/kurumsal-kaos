# Görev: 3B Karakter Seçimi (Lobi) – Kurumsal Kaos

> **Kime:** Kod yazan Claude. Önce `docs/DURUM_VE_DEVAM_PROMPTU.md` dosyasını oku, kararları ve çalışma kurallarını oradan al.
> **Yerleşim şablonu:** `karakter-secimi-sablon.svg` (aynı klasörde). Bu görevin görsel referansıdır; **karakterleri bu şablon çizmiyor**, senin three.js modellerin gelecek.

![Şablon](karakter-secimi-sablon.svg)

---

## 0. Önemli notlar

- **Sahibi 3B istiyor, 2B değil.** Motor three.js (Unity bırakıldı). Mevcut ofis sahnesini, toon görünümü (`toon.js`), karakterleri (`characters.js`) ve animasyonları (`anim.js`) **yeniden kullan.** Yeni karakter çizme.
- **Tasarım beğenildi, "mükemmel" olması isteniyor:** elde edilenlerin üstüne parlatma yap (yerleşim, kamera, geçişler, ışık, ses, his). Karakter modellerini sahibi onaylamadan değiştirme.
- **Karakterler B tasarımı:** Kupa/Stajyer, Hesap makinesi/Muhasebeci, Monitör/İT’ci, Telefon/Satışçı. Önceki şartlar geçerli: **çarpışma gövdesi hepsinde aynı daire**, eldiven/bacak Cuphead’e benzemesin (kendi renginde yuvarlak eller), aksesuarlar isteğe bağlı. İK ve Güvenlik eşyalarını **önce sahibine sor.**
- **Sıra:** Sahibi bunu **ADIM 2b’den önce** istiyor. Bitirince DURUM dosyasında bu görevi “ADIM L” olarak ekle, **sonra ADIM 2b’ye dön.**
- Eski bir 2B deneme sayfası (claude.ai’da yayınlanan `karakter-secimi.html`) yalnızca **etkileşim fikri** içindi. Görsel olarak kullanma.

---

## 1. Ekran: TV (monitör) – 3B lobi sahnesi

Şablondaki Panel 1’i uygula:

1. **Sahne:** Aynı ofis. Arkada asansör ve “SATIŞ HEDEFİ ?!” tahtası, solda **Köpüklü** (konuşan kahve makinesi) ve bir konuşma balonu: “Kim kimdir? Seçin!”
2. **4 podyum:** Yer seviyesinde alçak, yuvarlak podyumlar; her birinin halkası **karakterin rengi** (sarı, mavi, yeşil, kırmızı). Karakterler podyumda yan yana durur, yüzleri kameraya döner.
3. **Kamera:** **Alçak açı (~15–20°)**, hafif geniş lens. Karakter ekran yüksekliğinin **~%35’i** kadar olmalı; **yüzler okunmalı** (önceki videoda üstten bakışta yüzler kayboluyordu). Çok yavaş bir süzülme (dolly sway) olabilir, “Hareketi azalt” ayarında kapanır.
4. **Rozet:** Her karakterin üstünde yüzen **oyuncu rozeti**: numara + sembol (**● ▲ ■ ◆**). Boşken kesik çizgili “?”, seçilince “pop” ile dolar. Renk körü oyuncular için sembol şart (kırmızı–yeşil sorunu).
5. **İsim tabelası:** Karakterin önünde **yerde**; büyük (1080p’de ≥28 px), **isim + küçük rol** (örn. “Kupa · Stajyer”). Önceki ekran görüntüsünde isimler küçük kalıyordu, düzelt.
6. **Alt şerit (HUD):** 4 oyuncu yuvası (sembol, “Oyuncu N”, durum: *Boş (QR)*, *Seçiyor…*, *Hazır ✓*). TV güvenli kenarı **%5**.
7. **Odak göstergesi:** İmleç hangi karakterde ise halkası parlar, karakter kameraya bakar, yavaşça el sallar.

## 2. Durumlar (şablondaki Panel 2)

| Durum | Görünüm |
|---|---|
| **Boşta / imleç** | Halka nabız gibi parlar, karakter göz kırpar (`anim.js`), rozet “?” |
| **Seçildi** | Squash-stretch **zıplama** (mevcut zıplama animasyonu), **kâğıt konfeti** parçacığı, **“ding”** sesi, rozet pop, kamera ~0,4 sn yaklaşıp geri döner |
| **Başkası aldı** | Karakter soluk (~%40), üstünde kilit, rozet “Oyuncu N”. Tıklayan oyuncunun imleci sarsılır, ekranda “Oyuncu 1’de” kısa yazı |
| **Hazır** | Halka tam ışıldar, karakter selam verir; alt şeritte “Hazır ✓” |

**Hepsi hazır olunca:** Köpüklü bir cümle söyler, **“3-2-1”** geri sayımı, ardından oyun (şimdilik prototipte bir yer tutucu).

## 3. Telefon kumandası (şablondaki Panel 3)

Bu ekranda da ilke: **göz TV’de**.
- Telefonda: büyük **sembol + “Oyuncu N”**, **ekranın herhangi bir yerinde sağa/sola kaydır** (imleç TV’de gezer), **tek büyük “SEÇ” tuşu**. Okunacak metin yok.
- Seçilen karakter telefona **yazı olarak** gelmez; sadece tuşun rengi o karakterin rengine döner (ve Android’de kısa titreşim, **yalnızca bonus**).
- Mevcut **20 baytlık kumanda paketi** ve **0–3 koltuk numarası** kullanılır; protokol değişikliği gerekiyorsa önce sor.

## 4. Kurallar (saf mantık modülü, three.js’ten bağımsız)

`karakter-secimi` mantığını **çizimden bağımsız, testli** bir modül yap:

1. **Katıl:** Koltuk (0–3) oyuncuya bağlanır; kopup dönen telefon **aynı koltuğu ve seçimi** geri alır.
2. **İmleç:** Sağ/sol kaydırma imleci döndürür (4 karakter, çevrim).
3. **Seç:** Aynı karakteri iki kişi **alamaz** (önce gelen alır); başkasında olana basan sarsılır.
4. **Geri al:** Kendi seçtiğine tekrar basarsa seçimi bırakır.
5. **Hazır:** Her oyuncu seçip onaylayınca hazır olur.
6. **Başla:** **En az 2** oyuncu hazırsa ve tüm bağlı oyuncular hazırsa geri sayım başlar; biri seçimini geri alırsa sayım iptal olur.
7. **Adalet:** Seçim yalnızca görünüş; **çarpışma dairesi tüm karakterlerde aynı** (test: dört karakterin fizik yarıçapı eşit).

**Testler (görüntüsüz çalışmalı):** katılma, yeniden bağlanma, çakışma, geri alma, hazır/başla/iptal, 4 oyunculu tam akış, bozuk/geç paket. Mevcut 35 test bozulmamalı.

## 5. Ses (web ses sentezi; indirme yok)

Gezinme “tık”, seçim “ding”, çakışma “bzzt”, hazır “whoosh”, geri sayım bipleri, Köpüklü mırıltısı. Ses seviyesi ayarı var. **Müzik için önce sahibine sor.**

## 6. Performans ve erişilebilirlik

- Tam ekran 1080p’de **60 FPS** (hedef bilgisayarda; **tam ekran Chrome’da ölç**).
- “Hareketi azalt” ayarı: kamera süzülmesi, sarsıntı, konfeti kapanır.
- Renk körlüğü: sembol + isim her zaman var.
- İsim tabelaları 3 metreden okunur (kontrol et: ekran görüntüsünü küçült).

## 7. Alt adımlar (her birinde dur, ekran görüntüsüyle göster)

1. **L1 – Mantık modülü + testler** (çizim yok).
2. **L2 – Sahne ve kamera:** podyumlar, karakter yerleşimi, alçak kamera, isim tabelaları, alt şerit. **16:9 tam ekran ekran görüntüsü** ver.
3. **L3 – Etkileşim durumları:** imleç, seçim, çakışma, geri alma, hazır, geri sayım.
4. **L4 – Hissettirme ve ses:** zıplama, konfeti, kamera yaklaşması, rozet pop, sesler.
5. **L5 – Telefon ekranı** ve gerçek telefon denemesi (sahibi test eder).
6. **L6 – Cilalama:** ışık, gölge, geçişler, performans ölçümü.

## 8. Bitti sayılır

- Hiç görmemiş 3 kişi, anlatılmadan kendi karakterini seçebiliyor ve **TV’ye bakıyor, telefona değil.**
- Dört karakter 3 metreden, küçültülmüş ekran görüntüsünde de ayırt ediliyor (renk + şekil + sembol).
- 2, 3 ve 4 oyuncuyla akış hatasız; telefon kopup dönünce seçim korunuyor.
- `npm test` yeşil, eski testler bozulmadı; 60 FPS ölçümü rapora yazıldı.

## 9. Kapsam dışı

Yeni karakter çizimi, İK/Güvenlik, aksesuar özelleştirme, mini oyunun kendisi, müzik indirme. (Notla, sonraki adımlara bırak.)

## 10. Rapor ve dosya güncelleme

Her alt adımda `DURUM_VE_DEVAM_PROMPTU.md` Bölüm 9’daki rapor formatını kullan; gerçek telefon/kişiyle denenmeyenleri açıkça yaz. Görev bitince DURUM dosyasının Bölüm 2, 3 ve 4’ünü güncelle ve **sonraki iş olarak ADIM 2b’yi** yaz.
