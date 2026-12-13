# Durum ve Devam Promptu: Kurumsal Kaos (Frantics tarzı parti oyunu)

> **Kime:** Bu dosyayı okuyan her Claude'a (sohbet ya da Claude Code).
> **Nasıl kullanılır:** Sahibi bu dosyayı yeni bir konuşmanın ilk mesajı olarak yapıştırır ya da yükler. Sen bu belgeyi okuyarak projenin **bugüne kadar yapılanları, alınan kararları ve sıradaki işi** öğrenirsin. Sahibi baştan anlatmak zorunda kalmamalı.
> **Önemli:** Bu dosya `docs/DURUM_VE_DEVAM_PROMPTU.md` olarak projede durur. **Her adım bitince "Yapılan işlemler günlüğü" bölümüne yeni girdi ekle ve "Şu anki durum" tablosunu güncelle** (Bölüm 10'daki şablonla). Dosyayı güncellemeden adımı bitmiş sayma.

**Son güncelleme:** 13 Aralık 2026 gecesi (Evrak Kapışması Aşama 2: 3B sahne, `evrak-kapismasi-asama2` dalı, `evrak-kapismasi-asama1` üzerine; ADIM 2d yarıda)

---

## 1. Proje özeti (60 saniyede)

- **Ne:** 2-4 kişilik, Frantics'ten ilham alan bir parti oyunu. Oyun **bilgisayar monitöründe/TV'de** görünür (HDMI ile). Oyuncular **telefonlarını kumanda** yapar, uygulama indirilmez, tarayıcıdan oda koduyla/QR ile katılırlar.
- **Tema:** Ofis. Sunucu karakter **Köpüklü** (konuşan kahve makinesi).
- **Sahibinin temel isteği:** Görsel çok zengin olsun, karakterler ve ses efektleri mükemmel olsun, **oyuncu gözünü monitörde tutsun, telefona bakmasın**, Frantics örnek alınsın (başka oyunlar değil), **tek tek ve adım adım** ilerlensin, bir anda proje çıkarılmasın. Sahibi güzel sonuç istiyor.
- **Sahibi Türkçe konuşuyor.** Belgeler ve oyun içi metinler Türkçe, kod yorumları İngilizce.

### Kaynak projeler (birleştirildi)

| Proje | Katkısı | Durum |
|---|---|---|
| **Kurumsal Kaos** (Node + tarayıcı TV + telefon) | Oda/tur akışı, 5 mini oyun kuralı, gizli görev, rüşvet, müzayede, Köpüklü, testler | **Ana proje**, `v1-menu` etiketinde eski hâli saklı |
| **Parti Brawler** (Unity + Node relay) | Anlık kumanda paketi biçimi, gelişmiş WebSocket sunucusu, sertifika aracı, testler | İyi parçaları Kurumsal Kaos'a taşındı. **Unity tarafı rafa kalktı** (karar: TV artık tarayıcıda) |

---

## 2. Şu anki durum

| Adım | Ad | Durum | Commit |
|---|---|---|---|
| Önceki iş | Yarım kalan grafik çalışması (yaka kartları, çizilmiş ikonlar, yeni karakterler) | ✅ Kaydedildi | `02aae88` |
| 0 | Denetim ve kararlar | ✅ Bitti, kararlar onaylandı ("önerilerle devam") | (docs/ARCHITECTURE.md) |
| 1 | Birleştirme ve temizlik | ✅ Bitti | `07f31ca` (eski sürüm: etiket `v1-menu`) |
| 2a | Görünüm testi (toon sahne, 2 karakter tasarımı) | ✅ Bitti, **B seçildi** | `ecb61cb` |
| L | 3B karakter seçimi (lobi), `docs/KARAKTER_SECIMI_GOREVI.md` | ⏳ **Sırada bekliyor, başlanmadı** (2b'den önce istenmişti, yapılmadı; kod yok) | — |
| 2b | Saf oyun mantığı modülü (çizimsiz) | ✅ Bitti | `490a314` |
| 2c | Asansör Kavgası 3D'nin TV sahnesi (+ hissettirmenin ilk kısmı) | ✅ Bitti, **sahibi onayladı** ("2c onaylandı") | `4d437ba` |
| 2c+ | 2c sonrası düzeltmeler: kat sayısı, InstancedMesh, Düşük kalite, bot süre raporu | ✅ Yapıldı, **PR'da, sahibin onayını bekliyor** | dal `gece-13-aralik` |
| **2d** | **Telefon kumandası (canlı maç TV'de)** | 🔶 **Yarıda:** kod 13 Aralık'ta yazıldı, otomatik testler geçiyor, gerçek telefonla denenmedi | `fe75090` |
| E1 | **Evrak Kapışması Aşama 1:** kurallar, sunucu, testler, bot raporu (sahne yok) | ✅ Yapıldı, **PR'da, sahibin onayını bekliyor** | dal `evrak-kapismasi-asama1` |
| E2 | **Evrak Kapışması Aşama 2:** TV'de 3B ofis sahnesi, HUD, telefon kumandası, parti sırasına girdi, `/evrak-testi` | 🔶 **PR'da;** otomatik testler geçiyor, **tarayıcıda/gerçek telefonla denenmedi** (bulutta tarayıcı yoktu) | dal `evrak-kapismasi-asama2` |
| 2e | Ses (web ses sentezi; müzik yok) | ⏳ | — |
| 2f | Hissettirme cilası (2c'de yapılmayanlar) | ⏳ | — |
| 2g | Oynanabilirlik testi + ayar | ⏳ | — |
| 3 | Karakter hattı (6 rol) | ⏳ | — |
| 4 | 2. ve 3. mini oyun | ⏳ | — |
| 5 | Parti kabuğu (lobi, Köpüklü, taç/coin, sosyal anlar) | ⏳ | — |
| 6 | Cilalama ve paketleme | ⏳ | — |

> **Adım numaraları değişti (13 Aralık):** eski planda 2d hissettirme, 2e ses, 2f kumanda idi. 2c sahnesi hissettirmenin bir kısmını zaten içerdiği ve kumanda öne alındığı için şimdi **2d = telefon kumandası, 2e = ses, 2f = kalan hissettirme, 2g = oynanabilirlik testi.**

**Test durumu (son bilinen):** `npm test` → **120/120 geçti** (13 Aralık gecesi, `evrak-kapismasi-asama2` dalında, Node 22; önceki 116 test silinmeden ya da gevşetilmeden geçiyor).

---

## 3. Alınan kararlar (değiştirmeden önce sahibine sor)

1. **TV ekranı tarayıcıda 3B (three.js).** Unity bırakıldı. Gerekçe: her değişikliği oynatıp görebilmek. *Bilinen dezavantaj:* Unity'nin görsel tavanı daha yüksek.
2. **İlk mini oyun: Asansör Kavgası 3D.** Tek cümle kural: *"Asansör daralıyor, rakiplerini omuzla dışarı it, sen düşme."*
3. **Kumanda:** Başparmakla ekranın herhangi bir yerinden **kaydırma + tek büyük tuş**, bakmadan oynanır. Eğme (jiroskop) sonra, isteğe bağlı (HTTPS uyarısı gerektirir).
4. **Karakter tasarımı: B – Ofis eşyaları** seçildi (Kupa/Stajyer, Hesap makinesi/Muhasebeci, Monitör/İT'ci, Telefon/Satışçı). Gerekçe: şekilleri çok farklı, renksiz ve küçük boyutta ayırt ediliyor, Köpüklü temasıyla uyumlu, yüzleri okunuyor.
   - **Şart 1:** Görsel şekiller farklı olabilir ama **çarpışma/fizik gövdesi tüm karakterlerde aynı daire** olsun (adalet). Testle doğrulanacak.
   - **Şart 2:** Beyaz eldiven + lastik bacak **Cuphead'e fazla benziyor** (başka oyundan esinlenme eleştirisi). Eldivenler karakterin kendi renginde yuvarlak ellere dönüşsün, bacaklar farklılaşsın.
   - **Şart 3:** A tasarımındaki aksesuar fikirleri (pervaneli bere, kalem, kulaklık) B karakterleri için **isteğe bağlı aksesuar** olarak saklanır.
   - **Şart 4 (13 Aralık'ta karara bağlandı):** **İK = zımba**, **Güvenlik = güvenlik kamerası** (kart okuyucu değil; kutu gibi, Monitör ve Telefon'a siluet olarak benziyor, çizerken bu benzerliği ayırmaya dikkat). **Şimdilik çizilmeyecek, 4 karakterde kalınıyor.**
5. **Bütçe Kesintisi ve Sessiz Müzayede:** Uzun menü oyunu olarak kalmaz; **mini oyunların arasında kısa sosyal anlara** dönüşür (Frantics'in açık artırma/Fox araması gibi).
6. **TV güvenliği:** TV sayfası yalnızca oyunun çalıştığı bilgisayarda açılır. Akıllı TV'nin tarayıcısı kullanılamaz; görüntü **HDMI ile** verilir.
7. **Fizik basit:** Ragdoll **yok**. Kapsül/daire tabanlı itme fiziği + squash-stretch. Oyun mantığı three.js'ten **bağımsız saf modülde**, testli.
8. **Titreşim yalnızca Android'de bonus** (iPhone Safari'de web titreşimi genelde çalışmaz). Asıl geri bildirim ses ve ekrandaki tepki.
9. **Ses:** **Müzik şimdilik yok** (13 Aralık). 2e'de önce **web ses sentezi** (indirme yok). İndirme gerekirse lisansı sahibine sor.
10. **Her alt adımda ekran görüntüsü** ile öz kontrol, her adım sonunda sahibin onayı.
11. **Grafik kalitesi:** TV'de ve `/asansor-testi`'de "Kalite: Yüksek/Düşük" düğmesi. Düşük = gölge yok, çözünürlük 3/4. Seçim tarayıcıda saklanır, `?kalite=dusuk` ile de açılır (13 Aralık).
12. **Bulutta (Claude Code dışında) yapılan işler** ayrı dalda yapılır ve PR olarak gelir; **master'a birleştirmek sahibin onayıyla.**
13. **İkinci canlı mini oyun: Evrak Kapışması** (şartname: sahibinin `EVRAK_KAPISMASI_GOREVI.md`'si; eski PROMPT dosyasıyla çelişirse GOREVI geçerli). Sahibi 13 Aralık'ta karara bağladı: **kritik çanta toplam 5 puan (3 + 2), üstüne çarpan yok**; hareketin adı her yerde **OMUZ HAMLESİ**. Aşama 2 (3B sahne ve telefon ekranı) sahibi "3B sahneye geç" demeden başlamaz.

> Diğer açık sorular (indirme izni, TV'ye bağlanma, test için 3-4 kişi bulma vb.) `docs/ARCHITECTURE.md` sonundadır; sahibi hepsinde **"önerilerle devam"** dedi.

---

## 4. Yapılan işlemler günlüğü

### ÖNCEKİ İŞ: Grafik çalışması: commit `02aae88`
Yarım kalan yaka kartları, çizilmiş ikonlar ve yeni karakterler kaydedildi.

### ADIM 0: Denetim ve kararlar (kod yok)
- `docs/ARCHITECTURE.md` yazıldı; Frantics notları ve taslak çizimler `docs/referans/` altına kondu.
- Testler: Kurumsal Kaos `npm test` **18/18**; Parti Brawler `npm test` **21/21**, `npm run test:cs` **13/13**, `npm run check:cs` 3 derlemede 0 hata. Unity açılmadı.
- **Bulgular:**
  - Kurumsal Kaos: 5 oyunun 4'ü menü gibi oynanıyor, oyuncu TV yerine telefona bakıyor; sesler yalnızca bip.
  - Parti Brawler: oyun değil, deneme alanı; kumandada 4 ayrı tuş telefona baktırıyor; bez bebek gibi sallanan dövüşçüler Frantics'in değil başka oyunların tarzı.
  - Çift kod: `qr.js` iki projede birebir aynı; `ws.js` Parti Brawler'da daha kapsamlı; `hub.js` iki projede farklı işler yapıyor.

### ADIM 1: Birleştirme ve temizlik: commit `07f31ca`
- **Tek sunucu** (Kurumsal Kaos klasöründe): Parti Brawler'dan WebSocket sunucusu, kumanda paketi biçimi, sertifika aracı ve testler taşındı.
- **Anlık kumanda:** Canlı mini oyunlarda telefon **20 baytlık** paket yollar; sunucu paketi oyuncunun koltuk numarasıyla TV'ye iletir.
  - Saniyede en fazla **240 paket** kabul edilir.
  - Bozuk paket atılır ve sayılır.
  - TV yavaşlarsa paket birikmez, atlanır.
- **Koltuk numarası:** Her oyuncuya **0–3** arası; telefon kopup dönerse aynı numarayı alır.
- **TV güvenliği:** TV ekranı yalnızca oyunun çalıştığı bilgisayarda açılır; Wi-Fi'deki telefon ya da başka site TV olamaz. Reddedilen ekranda açılacak adres yazar.
- **HTTPS (isteğe bağlı):** `npm run cert`, sonra `npm run start:https`.
- **Test sayfası:** `/kumanda-testi`. Botlar için: `node tools/bots.js KOD 3 3000 --kumanda`.
- **Belgeler:** `BASLAT.bat`, `NASIL-KURULUR.md`, `README` güncellendi; ARCHITECTURE kararları "onaylandı".
- **Doğrulanan:**
  - `npm test` **32/32**, eski 18 test bozulmadı; yeni 14 test (paket biçimi, sıra ve koltuk, hız sınırı, 4 telefon × 120 paket/sn kayıpsız, güvenlik, HTTPS).
  - Bilgisayar içi gecikme: ortalama **0,14 ms**, en kötü %1'de **0,39 ms**.
  - Tarayıcıda: 3 botla saniyede ~42 paket/bot, kayıp 0; Wi-Fi adresinde TV reddedildi, `localhost`'ta çalıştı; gerçek oyun (Kahve Krizi) botlarla oynandı.
- **Dürüst sınırlar:** Gerçek telefon ve gerçek kişilerle test **edilmedi**. Telefonda anlık kumanda ekranı henüz **yok**. Gecikme yalnızca yerel ölçüldü (Wi-Fi'de daha yüksek olacak).

### ADIM 2a: Görünüm testi: commit `ecb61cb`
- **three.js 0.187.0** eklendi (MIT, `CREDITS.md`'ye yazıldı). Boyut **2,1 MB** (önceden söylenen 700 KB yanlıştı).
- **Toon görünüm:** 4 basamaklı ışık, karakter kenarında ince ışık (rim), mürekkep çizgisi küçülünce de en az ~1,4 piksel.
- **Ofis sahnesi:** halı karolar, şehir manzaralı pencereler ve güneş, masa-sandalye, bitkiler, su sebili, dolap, "SATIŞ HEDEFİ ?!" tahtası, asansör.
- **İki tasarım (4'er karakter):**
  - **A: Çalışanlar:** Stajyer (pervaneli bere), Muhasebeci (topuzuna kalem, gözlük), İT'ci (kulaklık), Satışçı (kabarık saç, kravat).
  - **B: Ofis eşyaları:** Kupa (buharlı), Hesap makinesi, Monitör (yeşil yüz), Telefon (ahize kafada). **B seçildi.**
- **Hareketler:** zıplama (çömelme, havada uzama, inişte ezilme), itme, yürüme, göz kırpma, dönen pervane.
- **Sayfa:** `/gorunum-testi` (port ortama göre 3000/3001/3101). Tuşlar: 1–5 kamera, Boşluk zıpla, P it, Y yürüt, R renksiz.
- **Yeni dosyalar:** `toon.js`, `characters.js`, `anim.js` ve 5 dosya daha (toplam 8 dosya, ~1.452 satır).
- **Doğrulanan:** `npm test` **35/35** (yeni 3 test: 8 karakter tarayıcısız kuruluyor ve iskeletleri tam; bir tasarımdaki 4 karakterin dış ölçüleri farklı; sayfa ve three.js sunucudan geliyor). Test, A'da Muhasebeci–Satışçı dış hatlarının neredeyse aynı olduğunu yakaladı, vücut şekilleri değiştirildi.
  - Tarayıcıda 1920×1080: **143 FPS** (ekran 144 Hz), kare 5,3 ms, konsolda hata yok. Karakter boyu: genel 209 px, oyundaki boyut 100 px, en küçük 55 px.
  - 9 ekran görüntüsü: `docs/ekran/adim-2a/`.
- **Dürüst sınırlar:** Ekran görüntüleri 800×450 alındı; FPS uygulama içi tarayıcıda ölçüldü, tam ekran Chrome'da ölçülmedi; yalnızca 4 rol var (İK ve Güvenlik sonra); gerçek kişilere gösterilmedi.

### ADIM 2a SONRASI: Sahibinin kendi testi (11 Aralık 2026, ekran kaydı videosu)
Sahibi `localhost:3101/gorunum-testi` sayfasını açıp 23 saniyelik sessiz bir ekran kaydı gönderdi. Başka bir Claude bunu inceledi:
- **İyi:** sayfa sorunsuz açılıyor; FPS çoğunlukla 143 (139'a ve bir anlığına kamera geçişi + yürüme sırasında 117'ye düştü); kamera geçişleri ve yürüme/itme hareketleri çalışıyor; halkalar karakterleri tutarlı ayırıyor.
- **Sorunlar (ADIM 2b'ye girer):**
  1. "Oyundaki boyut" görünümünde kamera çok dik: yüzler kayboluyor, hesap makinesi ince mavi levhaya dönüşüyor. Oyunun asıl kamerası **alçak açılı (≈45°)** olmalı; **16:9 tam ekranda** doğrulanmalı (video dar pencerede çekilmişti).
  2. "Oyundaki boyut"ta **isim etiketleri görünmüyor** ("İsimler" açık olmasına rağmen; önceki ekran görüntüsünde de yoktu). Bilerek mi, hata mı?
  3. **Kırmızı–yeşil yan yana** (İT'ci/Satışçı, Monitör/Telefon): renk körü oyuncular karıştırır. Halkalara **1–4 numara ya da sembol** eklenmeli.
- **Değerlendirilemeyenler:** Zıpla animasyonu videoda yoktu; ses videoda yoktu (kanal sessiz); kareler arası akıcılık.

### ADIM 2b: Saf oyun mantığı: commit `490a314` (11 Aralık)
- `public/logic/`: three.js'e ve sayfaya bağlı olmayan modüller; TV ve Node testleri aynı dosyaları çalıştırır.
  - `physics.js` daire itme fiziği (ragdoll yok), `squash.js` hacmi koruyan squash-stretch yayı.
  - `asansor.js`: 8×6 karoluk zemin dıştan içe halka halka çöker; omuz atma (bekleme süresi, erken basışı tutma, nişan yardımı), kafa kafaya çarpışma, çubuğu tersine tutarak direnme, düşme, iten kişiye puan, beraberlikli sıralama. Sabit 1/60 sn adım; aynı tohum aynı maçı verir.
  - `bot.js`: telefonla aynı girdiyle oynayan bot.
- Omuz gücü ve zemin boyu 200 bot maçıyla ayarlandı: ortalama kavga ~23 sn.
- `/fizik-testi`: yukarıdan bakışlı 2B deneme sayfası. Ekran görüntüleri: `docs/ekran/adim-2b/`.
- Doğrulanan: 21 yeni test, toplam **56/56**.

### ADIM 2c: TV'deki 3B sahne: commit `4d437ba` (11 Aralık)
- Yük asansörü kuyusu: yükselen katlar, kat plakaları, halı karolu zemin; sallanan karolar sarı-siyah yanıp söner, çöken karolar dönerek düşer.
- B karakterleri oyun mantığından sürülür: yürüme, squash, omuz atma, sersemleme yıldızları, düşerken çırpınma. PAT!/ÇAT! patlamaları, toz, küçük kamera sarsıntısı.
- 45° kamera kalan zemini ve ayaktakileri çerçeveler; geri sayımda uzaktan yaklaşır, sonda kazanana döner. Ekran yazıları: geri sayım, halka uyarıları, oyuncu kartları, düşme bildirimleri, kazanan ve sıralama.
- `/asansor-testi`: dört bot, 1 numara klavyeyle (`?ben`), `?tohum=N`, FPS sayacı. Ekran görüntüleri: `docs/ekran/adim-2c/`.
- Doğrulanan: **58/58** (tarayıcısız sahne testi: 4 tam bot maçında ayaktaki oyuncular ekranda).
- Sahibinin geri bildirimi (13 Aralık): "2c onaylandı, ben kendim de oynayıp bakacağım." İstekler: kazanan ekranındaki kat farkı, performans (InstancedMesh, Düşük kalite, 4× CPU yavaşlatma), 20 tohumluk süre raporu.

### ADIM 2d başlangıcı: telefon kumandası: commit `fe75090` (13 Aralık, "13 Aralik durum")
- Claude Code'un haftalık sınırı dolmadan yazılan, commit'lenmemiş iş sahibince kaydedildi.
- Canlı maç artık **TV'de** oynanıyor (`public/tv-asansor.js`): telefonların 20 baytlık paketleri sunucu üzerinden TV'ye gelir, kurallar TV'de adım adım işler, olaylar (`go/hit/fall/end`) sunucuya bildirilir; sunucu (`server/games/asansor.js`) yalnızca yönetici ve puan tutucu.
- Telefonda (`phone.js`) kumanda: sol yarı parmağın değdiği yerde başlayan çubuk, sağ yarıya dokunmak omuz atma; ayaktayken saniyede 60 paket. Android'de itilince titreşim (bonus).
- `test/asansor-tv.test.js` yazılmıştı ama çalıştırılmamıştı (13 Aralık gecesi çalıştırıldı, geçiyor).
- Dürüst sınırlar: gerçek telefonla ve gerçek kişilerle **denenmedi**.

### ADIM 2c+ : 2c sonrası düzeltmeler (13 Aralık gecesi, bulutta Claude): dal `gece-13-aralik`
- `96d10e1` **Uçtan uca test düzeltmesi.** İlk `npm test` **65/66** çıktı: "four phones play a whole game end to end" sunucudan artık gelmeyen `tick` mesajını bekliyordu (2d'de maç TV'ye taşındığı için). Test artık sahte bir TV ile maçı `tv-asansor.js` gibi oynatıyor; dört telefonun paketlerinin TV'ye ulaştığını da kontrol ediyor. `asansor-tv.test.js` ilk kez çalıştırıldı ve geçti.
- `89195cb` **Kat sayısı farkı.** Sağ üstteki "Kat N" en üst duvar parçasından hesaplanıyordu (`topFloor - 3`); kazanan çekiminde "Kat 10" yazarken arkada "KAT 9" plakası görünüyordu (Node'da sayısal olarak doğrulandı). Sahneye `currentFloor()` eklendi (asansör zemininin altındaki en üst plaka). Test: 4 maçın sonunda gösterilen katın plakası kazanan çekiminde ekranda.
- `a835e6c` **InstancedMesh.** 48 karo dört instanced mesh'le (iki halı tonu, sallanan, düşen), kat parçaları tek birleşik geometrinin 6 kopyasıyla çiziliyor; mürekkep çizgisi kabuğu kopyaların matrisini paylaşıyor. Node'da sahte tuvalle yapılan **tahmini** çizim çağrısı (kavganın 3. sn'si, 3 tohum ortalaması): **~744 → ~299** (ana geçiş ~625 → ~224, gölge geçişi ~119 → ~75). Karakter modellerine dokunulmadı; kalan çağrıların çoğu karakterler (~90/karakter) ve konturları.
- `3921ded` **Düşük kalite ayarı** (`public/3d/quality.js`): gölge kapalı + piksel oranı ×0,75. TV'de sağ alttaki "Kalite" düğmesi, test sayfasında "Kalite" düğmesi; test sayfasında FPS'in yanında son karenin çizim çağrısı sayısı. Düşük'te tahmini **~224** çağrı (gölge geçişi yok).
- `88c515c` **Bot süre raporu** (`node tools/bot-raporu.js [tohum] [oyuncu]`). 20 tohum, 4 bot: kavga **en kısa 14,1 / ortalama 23,0 / en uzun 32,7 sn**; ilk düşüş **en erken 6,9 / ortalama 14,9 / en geç 23,0 sn**; süre dolan maç 0/20; 61 düşüşün 61'i itilerek. Ekranda geri sayımla birlikte ortalama ~26 sn. 3 bot: ortalama 20,3 sn; 2 bot: ortalama 23,2 sn.
  - Değerlendirme: ortalama 2b'deki ayar hedefiyle (~23 sn) aynı; maçlar çoğunlukla 2. halka düşerken (~22,5 sn) bitiyor. **Ayar uygulanmadı.** Öneri (sahibi oynayıp kısa bulursa): halkalar 10/21 → **12/24**, merkez 31 → **34** sn: aynı 20 tohumda ortalama **26,4 sn** (en kısa 15,4, en uzun 36,9). İtme 7 → 6,5 tek başına ortalamayı az değiştiriyor (23,7 sn).
- Bu dosya ve `docs/KARAKTER_SECIMI_GOREVI.md` + `docs/karakter-secimi-sablon.svg` depoya eklendi (önceden yalnızca sahibin bilgisayarındaydı).
- Doğrulanan: `npm test` **69/69** (yeni: kat plakası, karo/kat kopyaları, `test/kalite.test.js` 3 test). Logic + sahne güncellemesi Node'da kare başına ortalama ~0,07 ms (öncesi ~0,08 ms); asıl kazanç GPU'ya giden çağrı sayısında.
- **Dürüst sınırlar:** Bulutta tarayıcı yoktu: **ekran görüntüsü alınmadı, gerçek FPS ölçülmedi, 4× CPU yavaşlatma ve tam ekran Chrome denenmedi.** Çizim çağrısı sayıları sahte tuvalle yapılan tahmindir, `renderer.info` değil. InstancedMesh'e geçen karo ve katların ekranda eskisi gibi göründüğü (renk, kontur, yanıp sönme) gözle kontrol edilmedi. Bot süreleri insan oyuncuların süresi değildir.
- Sahibinden istenen: `/asansor-testi`'de kat yazısı ile plakayı, karoların ve katların görünüşünü, Kalite düğmesini ve FPS/çizim sayısını kontrol etmek; Chrome DevTools > Performance > CPU 4× slowdown ile Yüksek ve Düşük'te FPS'e bakmak; PR'ı onaylamak.

### ADIM E1: Evrak Kapışması Aşama 1 (kurallar + sunucu + testler + bot raporu): dal `evrak-kapismasi-asama1` (13 Aralık gecesi, bulutta Claude)
- Taban: PR #1'in dalı `gece-13-aralik` (`436e2a9`). Ayrı PR; master'a dokunulmadı.
- İncelenen mimari: telefonun 20 baytlık canlı paketi `room.onPhoneBinary` ile `[0x81, koltuk]` başlığıyla TV'ye gidiyor; sıra/puan `Room.nextRound → beginPlay → finishGame → scoreRound`; yalnız lider TV (ilk bağlanan) dinleniyor, kopunca `onLeadTvGone` ve maç numarası artıyor; testler `public/logic` ESM dosyalarını `import(pathToFileURL)` ile yüklüyor. **Paket biçimi yeterli, protokol değişmedi.**
- Yeni dosyalar: `public/logic/evrak-kapismasi.js` (saf kurallar: 1/60 sabit adım, tohumlu rastgele, hareket, çanta, düşürme, teslim sayacı, bekleme süresi, puan, bitiş, bozuk girdiyi temizleme), `public/logic/evrak-bot.js` (4 tarz bot: kisa, guvenli, avci, bekci), `server/games/evrak.js` (oda akışı, TV raporlarından puan, sıralama, lider TV, eski maç raporlarını yok sayma), `tools/evrak-bot-raporu.js`, `docs/EVRAK_BOT_RAPORU.md`, `test/evrak-mantik.test.js` (35), `test/evrak-tv.test.js` (11), `test/full-game.test.js`'e uçtan uca 1 test.
- Değişen: `server/room.js` `GAMES`'e `evrak` eklendi ama **`DEFAULT_SCHEDULE`'a eklenmedi** (TV'de sahne yok; eklenirse maç güvenlik süresiyle herkes berabere biterdi). `test/full-game.test.js`'teki bot kumandası `evrak` ekranında da paket gönderiyor.
- Kesinleştirilen kurallar (kodda `RULES`): 3 sn geri sayım (yürünür, hamle yok, çanta yok) + 60 sn; 2-4 kişi, kimse elenmez. Çanta ortadaki başlangıç noktasında çıkar; taşıyan %80 hızda yürür. OMUZ HAMLESİ: 0,22 sn görünür hazırlık, sonra kısa atılma; 1 sn bekleme; bir basış = bir hamle (basılı tutmak tekrar etmez; bekleme bitmeden 0,12 sn içindeki basış sayılır). Taşıyana isabet eden ve onu sersemleten hamle çantayı %60 olasılıkla (tohumlu) düşürür; yeni alınan çanta 0,5 sn düşmez; düşüren 1 sn geri alamaz; sersemleme 0,35 sn, ardından 0,5 sn tekrar sersemlemez (kilitleme yok). Teslim: aktif arşivde 1 sn kalmak; dışarı itilirse sayaç sıfırlanır. Aktif arşiv 12-15 sn'de bir değişir, yenisi 2 sn önce duyurulur. Çanta teslimden sonra 2 kişide 2 sn, 3-4 kişide 1,5 sn içinde aynı yerde çıkar. Normal teslim 1, kritik 5 (3 + 2). **Kritik çanta: son 15 sn başlarken (2 sn önce duyurulur) oyundaki normal çanta puansız geri alınır, kritik çanta ortada çıkar; her maçta tam bir kez.** Hamle puan vermez. Sıralama: puan, teslim sayısı, çantayı taşıma süresi, sonra beraberlik (koltuk/ad sırası yok). Aynı adımdaki çarpışma ve alma önceliği her adım tohumla karışan sırayla çözülür. Duvara sert çarpan 0,25 sn sendeler. 2 kişide alan küçük ve açık (2 masa), 3-4 kişide geniş (4 masa, geniş kapı ve koridor). Kısa yol: ortadaki kayan cam panelli kapı; güvenli yol: yan koridorlar. Koltuk numarası + işaret (●■▲◆) + renk birlikte.
- Lider TV değişirse: o ana kadar teslim edilen puanlar korunur, yeni maç tam süre başlar, kritik çanta yeni maçta yine bir kez.
- Doğrulanan: `npm test` **116/116** (69 eski + 47 yeni). Sunucunun yalnız TV raporlarından tuttuğu puan/teslim/taşıma süresi 24 tohumda kuralların kendi sayımıyla birebir. 450 tohumlu bot maçı (her oyuncu sayısı için 150): NaN yok; koltuklara göre tek başına 1.lik 2 kişide %50/%50, 3 kişide %34/%30/%36, 4 kişide %22/%25/%26/%27. Ayrıntı `docs/EVRAK_BOT_RAPORU.md`.
- Denge uyarısı (değiştirilmedi): kritik çanta maçların ~%44'ünde teslim ediliyor ve ~%26'sında birinciyi o belirliyor (1 puan olsaydı ~%15). 5 puan sahibinin kararı; onaysız değiştirilmedi.
- **Dürüst sınırlar:** 3B sahne, TV sayfası ve telefon ekranı **yok** (telefon `evrak` ekranını tanımıyor, bekleme ekranı gösterir). Gerçek telefonla ve insanlarla **denenmedi**; bot sonuçları insan testi değildir (botların isabeti %74-96, insanlar daha az isabet ettirir). Bulutta tarayıcı yoktu, ekran görüntüsü yok.
- Sahibinin geri bildirimi: (bekleniyor)
- Açık sorular: kritik çanta kuralı (normal çantanın geri alınması) uygun mu; depodaki işaret sırası ●■▲◆ şartname taslağındaki ●▲■◆ ile farklı (depodaki kullanıldı); Aşama 2 için "3B sahneye geç" onayı.

### ADIM E2: Evrak Kapışması Aşama 2 (3B sahne + HUD + telefon): dal `evrak-kapismasi-asama2` (13 Aralık gecesi, bulutta Claude)
- Sahibi "3B sahneye geç" dedi. Taban: `evrak-kapismasi-asama1`. Ayrı PR; birleştirme yok, master'a dokunulmadı. Protokol değişmedi, yeni bağımlılık ve indirilmiş varlık yok, three.js'e dokunulmadı.
- Yeni: `public/3d/evrak-scene.js` (EvrakScene, AsansorScene ile aynı arayüz): önde halı ofis, arkada parke arşiv; alçak cam bölme ve kapıda kuralların sürgülü cam paneli (sarı-siyah kenar, zeminde ray); masalar kuralların kutularından; 3 arşiv noktası zeminde halka + arka duvarda tabela (ARŞİV A/B/C); aktif nokta yeşil + ışık sütunu + "TESLİM ET" etiketi + ok, sıradaki turuncu yanıp söner, teslim sayacı zeminde dolan halka; zeminde "KISA · RİSKLİ" (kapı) ve "UZUN · GÜVENLİ" (koridorlar) okları; çanta modeli (normal kahverengi "GİZLİ", kritik altın "+5"), taşınırken başın üstünde (kollar yukarı), yerdeyken dönerek yatar + işaret halkası, düşünce kısa yay çizer; hamle hazırlığı yerde oyuncu renginde ok, sersemleme yıldızları, PAT!/ÇAT!/HOP!/KAPTI!/+1/+5 patlamaları. Kamera 45° (3/4 görünüm), tüm alanı, kenar oyuncuları ve başta taşınan çantayı HUD'un boş bıraktığı banda sığdıracak uzaklığı ekran oranına göre kendisi hesaplar; sarsıntı yok.
- Yeni: `public/tv-evrak.js` (`KK3D.evrak`): maçı TV'de koşturur, raporları testlerin denetlediği `toReports()` ile yollar; HUD: sol üst süre (son 10 sn kırmızı), sağ üst HEDEF → ARŞİV X + sıradaki + TAŞIYAN: numara işaret ad + teslim çubuğu ("TESLİM x/1.0 sn · HAMLE İLE KESİLEBİLİR"), altta kartlar (rozet, işaret+ad, puan, durum: ÇANTA SENDE / sersemledi / telefon bağlı değil / n. oldu), ortada duyurular (geri sayım, BAŞLA!, arşiv değişiyor, KRİTİK ÇANTA GELİYOR! +5, teslim +n), bitiş kartı. Gösterilen puan = sunucunun önceki maçlardan bildiği + bu maçtaki.
- Yeni: `public/phone.js` `SCREENS.evrak` (Asansör kumandasının ayrı kopyası, Asansör'e dokunulmadı): sol yarı "SOL BAŞPARMAK · HAREKET" çubuk, sağ yarı "OMUZ HAMLESİ" dokunma; dokununca 1 sn sönük, sonra parlar (TV'deki gerçek bekleme ile aynı süre, telefonda sayılır); üstte numara + işaret, "BAĞLI · ÇANTA TAŞIYOR" / "BAĞLI" / "BAĞLANTI YOK"; taşırken üst şerit çanta rengine döner. Sunucu `phoneView`'a `carrying` eklendi, alma/düşürme/geri almada ekran yenilenir.
- Değişen: `server/room.js` `DEFAULT_SCHEDULE` = kahve, butce, **evrak**, muzayede, asansor, final (iki canlı oyun arka arkaya değil; geri almak tek satır). `tv.html`, `tv.js` (`BUILDERS.evrak`), `tv.css` (HUD), `art.js` (evrak simgesi: evrak çantası), `server/hub.js` (`/evrak-testi`).
- Yeni deneme sayfası: `/evrak-testi` (gerçek TV ekranı, sahte oda, botlar; `?kisi=2|3|4`, `?ben` ile 1 numarayı WASD + Boşluk ile oynarsın, `?kalite=dusuk`; altta canlı FPS / çizim çağrısı / üçgen sayısı, H gizler).
- Testler: `test/evrak-sahne.test.js` (3 test): 2-3-4 kişi bot maçlarında her oyuncunun ayağı ve başı, çanta, 3 arşiv noktası ve tabelası 16:9 ekranda ve HUD panellerinin dışında; çanta kurallardaki yerinde; aktif nokta ışığı kuralların arşivinde; panel kuralların yerinde; tüm TV ekranı Node'da sahte DOM ile telefon paketlerinden (0x81 başlıklı) bir maç oynar, HUD metinleri, rapor sayıları, bitiş kartı, telefon susunca "telefon bağlı değil", yeni maç numarasıyla yeni maç; sayfa ve modüller sunuluyor. `evrak-tv.test.js`: `carrying` denetimi eklendi, "varsayılan sırada değil" testi "sırada ve Asansör'le arka arkaya değil" oldu. `full-game.test.js`: varsayılan tam oyun artık Evrak'ı da oynuyor; bot kumandasının her canlı oyunda yeniden başlaması düzeltildi (anahtar tura bağlandı).
- **Dürüst sınırlar:** Bulutta tarayıcı kurulamadı (Playwright Chromium indirmesi başarısız, ikinci deneme otomatik izin kontrolünce engellendi), bu yüzden **ekran görüntüsü yok, FPS/çizim çağrısı ölçülmedi**; WebGL'de hiç çizilmedi. Yerleşim ve "herkes ekranda" ölçümleri Node'da kamera izdüşümüyle yapıldı, gözle bakılmadı. Gerçek telefonla, gerçek TV'de ve insanlarla **denenmedi**. Lider TV değişimi ve kopma tarayıcıda denenmedi (yalnız Node testinde maç numarası).
- Bilinen not: 4 kişi 4 saldırgan (`kisa`) bot ile bir tohumda 60 sn'de hiç teslim olmadı (karışık tarzlarla oluyor). İnsanlarda da böyle olursa denge ayarı gerekebilir.
- Sahibinin geri bildirimi: (bekleniyor)
- Açık sorular: kamera uzaklığı (4 kişide karakterler 1080p'de yaklaşık 70 piksel boy; yakın takip istenirse oyuncuları izleyen kamera yapılabilir); Evrak'ın parti sırasındaki yeri.

---

## 5. SIRADAKİ İŞ: ADIM 2d telefon kumandasını bitir (sahibi onaylayınca)

> **Evrak Kapışması:** Aşama 1 ve Aşama 2 (3B sahne, HUD, telefon) ayrı PR'larda. Sıradaki: sahibinin PC'de `/evrak-testi` ve `/tv` + telefonlarla denemesi, sonra geri bildirime göre düzeltme.

Önce: `gece-13-aralik` PR'ı sahibince incelenip birleştirilsin (ya da düzeltme istensin).

**Amaç:** 13 Aralık'ta yazılan kumandayı (`phone.js`, `tv-asansor.js`, `server/games/asansor.js`) gözden geçirip bitirmek.

**Yapılacaklar (öneri, başlamadan sahibine sor):**
1. Telefon ekranını gözden geçir: sol yarı çubuk, sağ yarı omuz; bakmadan oynanıyor mu, ölü bölge, dikey/yatay ekran.
2. Bağlantı kopması: telefon kilitlenince/Wi-Fi gidince çubuk bırakılıyor (300 ms), 2,5 sn sonra kartta "gönderilmiyor"; geri dönünce aynı koltuk.
3. TV sekmesi arkaya düşerse ya da kapanırsa maçın durumu (TV maçı oynattığı için).
4. Testler: kumanda paketi → TV → olaylar → puan akışı (var olanları genişlet).
5. **Gerçek telefon denemesini sahibi yapar.** Rapor, neyin gerçek telefonla denenmediğini açıkça yazar.

**Kapsam dışı:** Ses (2e), yeni karakter, lobi (ADIM L).

**ADIM L (karakter seçimi) durumu:** Görev `docs/KARAKTER_SECIMI_GOREVI.md`'de, yapılmadı. 2b'den önce istenmişti ama 2b ve 2c önce yapıldı. **Ne zaman yapılacağını sahibi seçer** (öneri: 2d bittikten sonra, çünkü L5 aynı telefon kumandası altyapısını kullanır).

---

## 6. Sonraki adımların planı (üç.js kararına göre güncellendi)

### ADIM 2d–2g: Asansör Kavgası 3D'yi mükemmelleştir (yeni numaralar)
- ~~2c Çizim~~ ✅ (`4d437ba`; kamera alçak açı, halka numaraları ve şekiller, PAT!/ÇAT!, toz, sarsıntı dahil).
- **2d Telefon kumandası:** Ekranın herhangi bir yerinde kaydırma + tek büyük tuş; bakmadan oynanır; bağlantı kopunca kaldığı yerden devam; titreşim yalnızca Android bonusu. (Yarıda, Bölüm 5.)
- **2e Ses:** Web ses sentezi ile minimum set: adım, zıplama, omuz atma, vuruş (hafif/ağır), düşme, geri sayım bipleri, tur kazanma, kalabalık/ortam. **Müzik yok** (sahibinin kararı). Ses seviyesi ayarı.
- **2f Kalan hissettirme:** vuruşta kısa donma (30–60 ms), düşüşte kısa slow-motion, sarsıntıyı kapatma ayarı ve 2c'de olmayanlar.
- **2g Oynanabilirlik testi + ayar:** Bölüm 8'e bak. Maç süresi ayarı burada kararlaştırılır (bot raporu ve öneri: Bölüm 4, ADIM 2c+).

### ADIM L: 3B karakter seçimi (lobi)
`docs/KARAKTER_SECIMI_GOREVI.md` ve `docs/karakter-secimi-sablon.svg`. Alt adımlar L1–L6. Sırası sahibine sorulacak.

**Bitti sayılır:** Oyunu hiç görmemiş 3 kişi 30 saniyede kuralı anlıyor; 60 FPS (hedef makinede, tam ekran Chrome'da ölçülür); tüm testler yeşil.

### ADIM 3: Karakter hattı (three.js)
Tek iskelet, **6 rol** (Kupa/Stajyer, Hesap makinesi/Muhasebeci, Monitör/İT'ci, Telefon/Satışçı + İK ve Güvenlik için eşya önerileri, **önce sorulacak**). İsteğe bağlı aksesuarlar, yüz durumları (normal, şaşkın, bayılmış, sevinçli, sinirli), kısa emote'lar, karakter başına ses karakteri. Yeni karakter eklemek **veri işi** olmalı. Lobide karakter önizleme.

### ADIM 4: 2. ve 3. mini oyun
Aday: **Ofis Sandalyesi Yarışı** (telefonu eğerek yönlendir, eğme için HTTPS gerekir), **Toplantı Odası Kapışması** (tek koltuk için itiş). Her biri: kendi arenası, kendi müziği, 1 cümlelik kural. Adım 2'deki aynı kalite ölçütleri.

### ADIM 5: Parti kabuğu
3B lobi (QR, karakter seçimi, "BAŞLATAN" oyuncu). Köpüklü sunucu (kısa, esprili, mırıltı sesleri + altyazı). Taç ve coin ekonomisi, final. **Bütçe ve Müzayede mini oyun arası kısa sosyal anlar** (gizli görev, Köpüklü'nün zengine gizli teklifi, gizli rüşvet, "kime hangi parça" sabotajı). Elenenler dedikoducu.

### ADIM 6: Cilalama ve paketleme
Performans, ses karışımı, erişilebilirlik (ses seviyesi, sarsıntı kapatma, renk körlüğü), hata durumları (telefon koptu, kimse hamle yapmadı), tek tıkla başlatma, `CREDITS.md`, ayrıntılı kullanıcı kılavuzu.

---

## 7. Tasarım ilkeleri (her adımda geçerli)

1. **Göz monitörde.** Aksiyon sırasında telefon bakmadan kullanılır; metin okutma yok. Gizli bilgi turlar **arasında**, kısa gelir.
2. **Bir cümlelik kural,** 5 saniyelik tanıtımla anlaşılır.
3. **Okunaklı siluet:** karakterler TV'de 3 metreden de ayırt edilir (renk + şekil + numara).
4. **Her oyun kendi dünyası:** kendi paleti, müziği, arenası. Çatı tema ofis.
5. **Hissettir (juice).**
6. **Sevimli kaos, şiddet yok.** Kan yok, "pofla/itme" tadı.
7. **Renk körlüğü:** yalnızca renkle ayırma; şekil/numara ekle (kırmızı-yeşil uyarısı).
8. **Erişilebilirlik:** ses seviyesi, ekran sarsıntısı kapatma.
9. **Başka oyunlardan örnek alma.** Frantics ilkelerinden esinlen ama **adını, karakterini, görselini, müziğini kopyalama.** Cuphead benzeri unsurlardan kaçın.

**Frantics ilkeleri (kısaca):** Telefon 1–2 girdili basit kumanda; her mini oyun ayrı dünya; kısa ve net oyunlar; sosyal katman (gizli arama/görev, ittifak ve ihanet); ekonomi (coin, açık artırma, taç = can); sabotaj anları. Ayrıntı için `docs/referans/frantics_oyunlari.md`.

---

## 8. Oynanabilirlik testi (her büyük adımdan sonra)

1. Oyunu hiç görmemiş **3–4 kişi** aynı odada; kural anlatma, yalnızca QR'ı göster.
2. İlk 30 saniye not al: kuralı anladılar mı, **telefona mı ekrana mı** baktılar?
3. Sonunda: Bir daha oynar mıydın? En komik an? Ne zaman sıkıldın/kafan karıştı? Telefonu rahat kullandın mı?
4. Sonucu `docs/playtest-YYYY-MM-DD.md` dosyasına yaz. **Sahibi onaylamadan adımı kapatma.**

---

## 9. Çalışma kuralları (kesin)

1. **Acele etme.** Her adım başında kısa plan, sonunda ne yapıldığı ve nasıl doğrulanacağı.
2. **Büyük karardan önce sor** (mimari, kapsam, yeni bağımlılık, indirme, müzik, yeni karakter çizimi).
3. **Dürüst raporla.** Çalıştırmadığını "test ettim" deme. Gerçek telefonla/kişiyle denenmediyse açıkça yaz.
4. **Kapsamı büyütme.** Fazla fikir sonraki adımların notuna gider.
5. **Mevcut sağlam kısmı koru** (WebSocket sunucusu, paket biçimi, testler). Eski testler bozulmasın.
6. **Her adım sonunda `npm test` yeşil** olmalı. Yeni kurala test ekle.
7. **Ekran görüntüsüyle öz kontrol:** her görsel alt adımın sonunda tarayıcıdan ekran görüntüsü al, rapora ekle. **16:9 tam ekranda** ve gerçek boyutta kontrol et.
8. **Sanat/ses uydurma yok.** Dışarıdan varlık gerekiyorsa lisansını kontrol et, sahibine sor, `CREDITS.md`'ye yaz.
9. **Bu dosyayı her adım sonunda güncelle** (Bölüm 10).
10. **Git:** Her adım ayrı commit, anlamlı mesaj. Yeni değişiklikleri (docs dahil) kaydetmeyi unutma; `ARCHITECTURE.md` bir ara kaydedilmemiş kalmıştı.

### Rapor formatı (her adım sonunda)

```
ADIM N: <ad>   (commit: ...)
Yapılanlar: ...
Çalıştırıp doğruladıklarım: ...   (komut + sonuç)
Sadece derleme kontrolünden geçenler: ...
Bilinen eksikler / dürüst sınırlar: ...
Sahibinden istediklerim (model, ses, karar, test): ...
Sonraki adım önerisi: ...
```

---

## 10. Bu dosyayı güncelleme şablonu

Her adım bitince şunları yap:
1. Bölüm 2 tablosunda adımın durumunu ve commit kısa kodunu güncelle.
2. Bölüm 3'e yeni kararları ekle (varsa).
3. Bölüm 4'ün sonuna şu şablonla yeni girdi ekle:

```
### ADIM <no>: <ad>: commit `<kod>`
- Yapılanlar: ...
- Doğrulanan: ... (komut + sonuç, test sayısı)
- Dürüst sınırlar: ...
- Sahibinin geri bildirimi: ...
- Açık sorular: ...
```

4. Bölüm 5'i (SIRADAKİ İŞ) bir sonraki adımla değiştir.
5. "Son güncelleme" tarihini ve `npm test` sayısını yaz.

---

## 11. Bu dosyayı sohbet eden Claude'a (kod yazmayan) yapıştırırsan

- Claude'un senin bilgisayarına (`localhost`) **erişimi yoktur**; sayfayı açıp test edemez. Ekran görüntüsü ya da **ekran kaydı videosu** gönder, kareleri çıkarıp inceler. Ses kanalı varsa ses seviyesini de ölçebilir (içerik değerlendirmesi sınırlı).
- Projeyi `.rar`/`.zip` olarak yüklersen kodu okuyabilir, `npm test` çalıştırabilir ve sunucunun sayfaları doğru servis ettiğini kontrol edebilir. **Gerçek tarayıcı kurulumunu ve Unity'yi çalıştıramayabilir;** bunu baştan söyler.
- Cevap verirken bu dosyadaki kararları ve sıradaki adımı bilir; senden bir şeyi tekrar anlatmanı istemez.

---

## 12. Yeni konuşmayı başlatacak mesaj (kopyala-yapıştır)

```
Bu dosyayı oku (docs/DURUM_VE_DEVAM_PROMPTU.md). Projenin durumunu, alınan kararları
ve sıradaki işi buradan öğren. Şu an ADIM 2d'desin (telefon kumandası, yarıda):
başlamadan planını söyle, yalnızca bu adımı yap. Bitince raporla (Bölüm 9 formatı),
dosyayı güncelle (Bölüm 10), onayımı bekle. Gerçek telefon denemesini ben yaparım.
```
