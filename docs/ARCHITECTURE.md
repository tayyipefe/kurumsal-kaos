# Mimari ve kararlar (ADIM 0)

**Durum:** onaylandı. Efe 11 Aralık 2026'da "Önerilerle devam" dedi: Bölüm 13'teki bütün öneriler kabul.
**Tarih:** 11 Aralık 2026

Bu belge iki yarım projeyi (Kurumsal Kaos ve Parti Brawler) tek bir oyunda nasıl birleştireceğimizi anlatır. Hedef: monitörde (TV'de) izlenen, telefonların kumanda olduğu, görseli ve sesi güçlü bir parti oyunu. Frantics'in ilkelerini örnek alıyoruz ama adını, karakterlerini, görsellerini, müziğini ve mini oyunlarını kopyalamıyoruz.

Referans notlar: [referans/frantics_oyunlari.md](referans/frantics_oyunlari.md)

---

## 1. Kısa özet

- İki projenin de testleri geçiyor. Sağlam kısımlar: Node sunucusu, telefon bağlantısı, Kurumsal Kaos'un oda/tur/puan ve gizli görev kodu.
- Asıl sorun motor değil, **oyun tasarımı ve sanat**: Kurumsal Kaos'ta oyunların çoğu form doldurmaya benziyor, Parti Brawler ise oyun değil, bir deneme alanı.
- **Önerim:** TV ekranını tarayıcıda gerçek zamanlı 3B olarak yapalım (three.js). Unity'yi bırakalım. Gerekçesi aşağıda, son karar senin.
- **İlk mini oyun önerisi:** Asansör Kavgası 3D.
- Bu adımda karar vermen gereken 9 soru en sonda (Bölüm 13).

---

## 2. Bugünkü durum (denetim)

Bu adımda ikisini de çalıştırdım ve testlerini koştum:

| | Kurumsal Kaos (`D:\kurumsal-kaos`) | Parti Brawler (`D:\parti-brawler`) |
|---|---|---|
| Ne | Tarayıcıda TV ekranı + telefon, 5 bölümlük parti | Node relay + Unity'de fizik dövüşü |
| Testler | `npm test`: **18/18 geçti** | `npm test`: **21/21 geçti**; `npm run test:cs`: **13/13 geçti**; `npm run check:cs`: **3 derleme, 0 hata** |
| Tarayıcıda oynandı mı | Evet, baştan sona (4 kişi: 1 telefon + 3 bot), 10 Aralık'taki yeni grafiklerle | Unity sahnesinde daha önce denendi; bu adımda Unity açılmadı |
| Son değişiklik | `02aae88` yeni grafikler (yaka kartları, çizilmiş ikonlar) | `35a1088` BAŞLAT düzeltmesi |

### Kurumsal Kaos'un eksikleri

1. **5 oyunun 4'ü menü mantığında:** basılı tut, sayı seç, teklif ver, hamle seç. Gözler telefonda kalıyor. Frantics'in tersi.
2. **Kahve Krizi** bardak dolduran tek bir düğme. TV'de olan biten az.
3. Canlı aksiyon sadece Asansör Kavgası'nda var ve o da tek boyutlu (sağa-sola), 2B çizim.
4. **Ses** yalnızca bilgisayarın ürettiği bip sesleri. Müzik, ortam sesi, karakter sesi yok.
5. Karakterler düz 2B çizim; koşamıyor, düşemiyor, sevinemiyor.

**Güçlü yanı:** sosyal katman (gizli görev, Köpüklü'nün gizli teklifi, rüşvet, kapalı zarf müzayede, elenenlerin dedikoducu olması) ve testli kural kodu. Bunu yeni oyunun kabuğu yapıyoruz.

### Parti Brawler'ın eksikleri

1. **Oyun değil, deneme alanı:** kazanma şartı, tur, puan, sonuç ekranı yok.
2. Karakter kapsül ve kürelerden bir test mankeni. Arena birkaç kutu, kenarında duvar yok.
3. Ses, efekt, özel malzeme ve animasyon yok.
4. **Kumanda telefona baktırıyor:** joystick + TUT / VUR / ZIPLA, dört ayrı şey. Frantics'te 1-2 girdi var.
5. **Başka bir oyunun tarzı:** "aktif ragdoll" (sallanan, kendi dengesini tutan bez bebek) dövüşü, Frantics'in değil başka oyunların türüne ait. Frantics'te karakterler basit fizikli, animasyonlu, sevimli figürler. Senin "başka oyunlardan örnek alıyorsun" eleştirin bence tam buraya oturuyor.

---

## 3. Çift kod

| Dosya | Durum | Birleştirince |
|---|---|---|
| `server/qr.js` | İki projede **birebir aynı** (296 satır) | Tek kopya kalır |
| `server/ws.js` | Brawler'daki **daha geniş**: ikili çerçeve (anlık kumanda verisi), ayarlanabilir sınırlar, daha sık bağlantı kontrolü | Brawler'ınki alınır, Kaos testleriyle doğrulanır |
| `server/hub.js` | **Farklı işler:** Brawler'da HTTPS, sadece bu bilgisayardan "ev sahibi" olabilme kontrolü, relay; Kaos'ta oda ve oyun akışı | İkisi tek sunucuda birleşir |
| `server/index.js` | Komut satırı ayarları farklı | Tek giriş noktası |

Ayrıca: `BASLAT.bat` iki projede ayrı; tek dosya olacak.

---

## 4. Motor seçenekleri

### A) Unity (ekteki plandaki öneri)

Telefon → Node (relay + yönetmen) → Unity TV'de oyunu çizer, sonucu yönetmene bildirir.

### B) Tarayıcıda 3B (benim önerim)

Telefon → Node (relay + yönetmen) → TV sayfası Chrome'da tam ekran açılır, 3B sahneyi **three.js** ile çizer.
three.js ücretsiz (MIT lisansı), birkaç dosyalık bir çizim kütüphanesi; npm gerekmez, `public/vendor/` içine kopyalanır.

### C) Yönetmeni de Unity'ye taşımak

Testli Node kodunu C#'a yeniden yazmak demek. **Önermiyorum:** risk var, kazanç yok.

### A ile B karşılaştırması

| | A) Unity | B) Tarayıcı 3B |
|---|---|---|
| Görsel tavan | **Daha yüksek** (ışık, gölge, efekt editörü hazır) | Oyuncak/kil stili için yeterli (tahmin; Adım 2'de ölçülür) |
| Fizik | Hazır motor + mevcut ragdoll | Her mini oyuna basit, sağlam "arcade" fiziği yazılır |
| Senin için başlatma | Unity Editor'ü açmak ya da her seferinde exe derlemek | `BASLAT.bat` → TV sayfası açılır |
| **Benim doğrulama gücüm** | Unity'siz sadece derleme kontrolü; sahneyi görmek için ekran görüntüsüyle yavaş deneme | Oyunu baştan sona botlarla oynatıp ekran görüntüsü alabiliyorum, FPS ölçebiliyorum |
| Dil | C# + JavaScript | Tek dil: JavaScript |
| Kural kodu | Node'da kalır, Unity ile ikili konuşur | Aynı kural kodu hem testte hem TV'de çalışır |
| Kurulum | Unity (birkaç GB, hesap) zaten kurulu | Node + Chrome yeterli |
| Önceki deneyim | İlk deneme "saçma" bulundu, kurulumu zahmetliydi | Kurumsal Kaos zaten bu yolda çalışıyor |

**Neden B'yi öneriyorum:** önceki kötü sonucun ana sebebi, benim sonucu göremeden çalışmamdı. Tarayıcıda her değişikliği kendim oynatıp görebiliyorum; "çalışıyor" dediğim şeyi gerçekten görmüş olurum. Görsel tavanı biraz düşük ama hedeflediğimiz oyuncak stilinde fark küçük.

**B'de neyi kaybediyoruz (dürüstçe):** Unity'deki aktif ragdoll kodu (~30 KB) ve C# tarafı kullanılmaz. Telefon bağlantısı, ikili kumanda protokolü ve relay ise kullanılmaya devam eder. Unity projesi silinmez, arşivde kalır.

**A'yı seçersen:** ekteki plan olduğu gibi uygulanır. Ama ragdoll'u bırakıp animasyonlu karakterlere geçmeyi yine öneririm (Frantics ilkesi).

---

## 5. Önerilen mimari (B)

```
Telefonlar (tarayıcı, uygulama yok)
  - aksiyon sırasında: bakmadan kullanılan kumanda
  - turlar arasında: gizli görev / teklif / rüşvet ekranları
        │  WebSocket: 20 baytlık kumanda çerçevesi + kısa JSON mesajlar
        ▼
Node sunucusu (tek süreç, sıfır npm paketi)
  - hub: web sayfaları, QR, HTTPS (isteğe bağlı)
  - relay: telefondan gelen kumandayı TV'ye iletir (ölçülmüş gecikme p50 0,17 ms)
  - yönetmen: lobi, bölüm sırası, prim, gizli görevler, Köpüklü (bugünkü room.js)
        │  WebSocket (aynı bilgisayar içinde)
        ▼
TV sayfası (Chrome, tam ekran, 1920x1080)
  - mini oyun sahnesi: 3B arena, karakterler, efektler, ses, müzik
  - oyunun anlık fiziğini çalıştırır, bitince sıralamayı yönetmene bildirir
```

**Kural:** her mini oyunun fiziği ve kuralı, ekrandan bağımsız tek bir JavaScript dosyasında durur. Aynı dosya hem TV'de hem Node testlerinde çalışır. Böylece "testten geçti" ile "ekranda çalışıyor" aynı kod olur.

| Parça | Nereden gelir | Ne olur |
|---|---|---|
| `qr.js`, `ws.js`, relay, protokol | Parti Brawler | Ortak sunucuya taşınır |
| `room.js`, `content.js`, sosyal sistemler | Kurumsal Kaos | Yönetmen olur |
| `art.js` (karakter çizimleri, ikonlar) | Kurumsal Kaos | Telefon ve TV arayüzünde kalır; 3B karakterlerin tasarım kaynağı olur |
| Kahve, Bütçe, Müzayede, Final | Kurumsal Kaos | Bütçe ve Müzayede mini oyunlar **arası** kısa etkinliğe dönüşür (Bölüm 8); Kahve ve Final ileride canlı aksiyonla yeniden tasarlanır |
| Unity, ragdoll, C# testleri | Parti Brawler | Arşiv |

---

## 6. Kumanda (göz monitörde)

- **Aksiyon sırasında:** ekranın herhangi bir yerine başparmağını koy ve kaydır: bastığın yer merkez olur, bakmana gerek yok. Sağ yarıda tek büyük eylem alanı (ör. omuz at). Vurulunca ya da düşünce telefon titrer.
- **Eğme (gyro):** isteğe bağlı. Telefonlar eğme sensörünü yalnızca HTTPS'te veriyor; bu da her telefonda bir kez "güvenli değil" uyarısı demek (Parti Brawler'ın README'si de bunu söylüyor). Bu yüzden varsayılan kaydırma, eğme sonra.
- **Turlar arasında:** gizli bilgi kısa ve tek bakışta okunur gelir (gizli görev, teklif). Bugünkü telefon ekranları burada yaşamaya devam eder.

---

## 7. Görsel ve ses yönü

- **Stil:** oyuncak/kil hissi, yuvarlak hatlar, canlı ama uyumlu renkler. Çatı tema ofis; her mini oyunun kendi mekânı (asansör, koridor, toplantı odası, çatı katı), kendi rengi ve müziği.
- **Karakterler:** bugünkü 6 rol (Stajyer, Muhasebeci, IT'ci, Satışçı, İK, Güvenlik). Aynı gövde; kafa, saç, aksesuar ve renk farklı. Yüz ifadeleri: normal, şaşkın, sersem, sevinçli, sinirli. Uzaktan ayırt edilmek için renk + şekil + aksesuar birlikte (renk körlüğü).
- **İki yol var (Soru 3):**
  1. *Kendi tasarımımız* (önerim): 2B çizimlerimizin 3B oyuncak hali, kodla kurulur, kodla canlandırılır (zıplama, ezilip uzama, sendeleme). Tamamen bize ait, uyumlu.
  2. *Hazır ücretsiz model* (ör. Kenney, Quaternius; CC0 lisanslı): animasyonu daha akıcı olabilir ama başka oyunlarda da görülen, genel bir görünüm.

  Adım 2'de ikisinden birer örnek yan yana gösterip seçtiririm.
- **Köpüklü:** konuşan kahve makinesi. Gerçek konuşma yerine kısa "mırıltı" sesleri + altyazı; sesler kodla üretilir, dosya gerekmez.
- **Ses efektleri:** CC0 ses paketlerinden (ör. Kenney): adım, zıplama, çarpma, düşme, geri sayım, kazanma.
- **Müzik:** her mini oyuna bir CC0 döngü. Çarpma anında müzik kısa süre kısılır. Ses seviyesi ve ekran sarsıntısı ayarlanabilir.
- **Hissettirme:** vuruşta kısa donma (30-60 ms), kamera sarsıntısı, toz ve yıldız parçacıkları, düşüşte kısa ağır çekim.
- Her dış dosyanın lisansı indirirken sayfasından kontrol edilir ve `CREDITS.md`'ye yazılır. Frantics'ten hiçbir isim, karakter, görsel ya da ses alınmaz.

---

## 8. Oyun yapısı (Frantics ilkeleri, bizim tarzımızla)

- Mini oyunlar **canlı aksiyon**, her biri 1-3 dakika, kuralı tek cümle.
- Mini oyunların **arasında** kısa sosyal anlar: Köpüklü'nün gizli teklifi, kapalı zarf müzayede, ortak bütçe ikilemi. Bugünkü Bütçe ve Müzayede bu role çok uygun.
- Ekonomi: mini oyunda prim kazanılır, müzayedede final için eşya alınır.
- Final: bugünkü Terfi Merdiveni menüyle oynanıyor; ileride canlı aksiyonlu bir finale dönüşmeli (Adım 5).

---

## 9. İlk mini oyun: 3 aday

| Aday | Fikir | Artı | Eksi |
|---|---|---|---|
| **Asansör Kavgası 3D** | Daralan asansör zemininde omuz atıp rakipleri düşür; son kalan kazanır | Kuralı ve testli fizik mantığı hazır; kumanda 2 girdi; en düşük risk | Sadece "son kalan" türü; çeşitlilik sonraki oyunlarla gelir |
| Ofis Sandalyesi Yarışı | Tekerlekli sandalyelerle koridorda yarış, dolaplara çarp | Görsel olarak çok canlı | Pist, kamera ve yön kontrolü daha zor; kaydırma kumandasıyla denenmedi |
| Toplantı Odası Kapışması | Tek koltuk için itiş; koltukta en uzun duran kazanır | İttifak/ihanet doğurur | Kuralı sıfırdan; denge ayarı belirsiz |

**Önerim: Asansör Kavgası 3D.** Tek cümlelik kural: *"Asansör daralıyor, rakiplerini omuzla dışarı it, sen düşme."*
Bugünkü 1 boyutlu oyun 2 boyutlu zemine açılır: kabin 3B, kapılar katlarda açılıp kapanır, ışıklar yanıp söner, zemin kenarları parçalanır. Kumanda: kaydırarak yürü, sağ tarafa dokununca omuz at.
Not: "daralan zeminde son kalan" genel bir oyun türü; isim, mekân, karakter ve görsel bize ait.

---

## 10. Teknik hedefler

| Konu | Öneri |
|---|---|
| Çözünürlük | 1920x1080 (TV/monitör tam ekran) |
| Kare hızı | 60 FPS |
| Hedef bilgisayar | Bu laptop: NVIDIA RTX 4060 Laptop, AMD Ryzen 7 7435HS, 16 GB bellek, 1920x1080 144 Hz ekran |
| Tarayıcı | Chrome (TV ekranı), telefonlarda Chrome / Safari |
| Bağımlılık | Node 22+, three.js (dosya olarak). npm paketi yok |
| Testler | `npm test` her adım sonunda yeşil. Yeni kural koduna test eklenir. (A seçilirse ayrıca `test:cs` ve `check:cs`) |

---

## 11. Adım 1 (onaydan sonra) neye benzer

- Tek klasör: `server/` (hub + relay + yönetmen), `public/` (telefon ve TV), `docs/`, `test/`, `tools/`.
- Çift kodun birleşmesi (Bölüm 3), tek `BASLAT.bat`.
- Bugünkü Kurumsal Kaos hiç bozulmadan çalışmaya devam eder; bütün testler yeşil kalır.
- Yeni oyun mantığı ve sanat bu adımda yok.

---

## 12. Riskler

| Risk | Ne yapacağız |
|---|---|
| Sanat/ses darboğazı: kod hazır ama karakter ve ses sönük kalır | Karakter yolu Adım 2'de erken, yan yana örnekle seçilir |
| Wi-Fi gecikmesi | Kumandada kısa yumuşatma, titreşimle geri bildirim |
| Eğme için HTTPS uyarısı | Varsayılan kaydırma kumandası |
| Tarayıcıda görsel tavan | Adım 2 sonunda ekran görüntüleriyle sana gösterilir; beğenmezsen motor kararı yeniden açılır |
| Kapsam şişmesi | Her yeni fikir bir sonraki adımın listesine yazılır, mevcut adıma eklenmez |
| Gerçek kişilerle test | Botlarla test benim elimde; insanlı test için senin 3-4 kişi bulman gerekiyor |

---

## 13. Kararlar

11 Aralık 2026'da önerilerle onaylandı (parantez içindekiler). 5. ve 7. sorunun cevabı henüz yok; varsayılanlar geçerli: 1080p / 60 FPS, insanlı test olmazsa raporda açıkça yazılır.

1. **Motor:** tarayıcıda 3B mi, Unity mi? *(Tarayıcıda 3B)*
2. **İlk mini oyun:** Asansör Kavgası 3D olsun mu? *(Evet)*
3. **Karakterler:** kendi tasarımımız mı, hazır ücretsiz model mi? *(Kendi tasarımımız. Adım 2a'da iki örnek yan yana gösterildi; seçilen: **B, Ofis eşyaları**)*
4. **İndirme izni:** three.js (MIT), CC0 ses paketleri ve gerekirse CC0 3B eşya paketleri. Her indirmeden önce sana tek cümleyle yine söylerim. *(İzin ver)*
5. **Ekran:** oyunu bu laptopta mı oynayacaksın, yoksa laptopu HDMI ile TV'ye mi bağlayacaksın? *(1080p, 60 FPS hedefi ikisinde de aynı)*
6. **Kumanda:** varsayılan kaydırma, eğme sonra isteğe bağlı olsun mu? *(Evet)*
7. **Oynanabilirlik testi:** her adım sonunda 3-4 kişi bulabilir misin? Bulamazsan ben botlarla, sen tek başına denersin ve raporda "gerçek kişilerle test edilmedi" yazar.
8. **Eski projeler:** bugünkü Kurumsal Kaos sürümü etiketlenip çalışır halde kalsın, Unity projesi silinmeden arşivde dursun. *(Evet)*
9. **Ad:** oyunun adı "Kurumsal Kaos" kalsın mı? *(Evet)*
