# Kurumsal Kaos: Nasıl Oynanır?

2–4 kişilik, ofiste geçen bir parti oyunu. Oyun bilgisayar ekranında (ya da bilgisayara bağlı TV'de) görünür. Herkes kendi telefonuyla oynar. Telefona uygulama indirmek gerekmez.

## 1 dakikada oyun

- **Amaç:** 4 bölümde prim (₺) topla, sonra finalde merdivene ilk sen çık ve **Genel Müdür** ol.
- **Neden prim?** Finalde her 250₺ primin seni 1 basamak önden başlatır (en çok 6).
- **Akış:** ☕ Kahve Krizi → 💸 Bütçe → 🔨 Müzayede → 🛗 Asansör → 🪜 Final. Bu program her bölümden önce TV'de görünür: şu anki bölüm sarıdır, bitenlerin yanında ✔ olur.
- **Kurallar hep önünde:** Her bölümden önce TV'de ve telefonunda "Nasıl oynanır?" kartı çıkar: amaç, 2–3 kısa adım, nasıl kazanılır, sıra ödülü. Okuyunca **HAZIRIM**'a bas. Herkes basınca bölüm başlar.
- **Unuttun mu?** Telefonun sağ üstündeki **?** düğmesine bas. O anki bölümün kuralları açılır.
- **Gizli görevler 2. bölümde başlar.** İlk bölüm sade: sadece oyunu öğrenirsin.

## Başlatma

1. **`BASLAT.bat`** dosyasına çift tıkla. Siyah bir pencere açılır ve tarayıcıda TV ekranı gelir. (Bilgisayarda Node.js kurulu olmalı.)
2. İlk açılışta Windows Güvenlik Duvarı soru sorabilir. **"Özel ağlar"** işaretliyken **"Erişime izin ver"** de. Demezsen telefonlar bağlanamaz.
3. Telefonlar bilgisayarla **aynı Wi-Fi'ye** bağlı olmalı.
4. Telefonla TV'deki **QR kodu okut** ya da ekrandaki adresi tarayıcıya yaz. Oda kodu kendiliğinden gelir. Adını yaz ve **KATIL**'a bas.
5. Karakterini seç. TV'de "BAŞLATAN" yazan kişi telefonundan **OYUNU BAŞLAT**'a basar.
6. TV ekranının köşesindeki **⛶ Tam ekran** düğmesi oyunu tam ekran yapar, **🔇 Ses kapalı** düğmesi sesi açar.

Oyunu kapatmak için siyah pencereyi kapat.

## Oyunun akışı

Oyun 4 bölüm ve bir finalden oluşur. Puanlı bölümlerde sıralamana göre prim (₺) kazanırsın. Birinci 300₺ alır, sonrakiler daha az alır.

- **Gizli görev (2. bölümden itibaren):** Her bölümden önce telefonuna gizli bir görev gelir. İlk bölümde görev yoktur. Örneğin "tam 2. ol" ya da "Mert'ten önde bitir". Görevi yaparsan ek prim alırsın.
- **Köpüklü'nün teklifi (2. bölümden itibaren):** Parası en çok olan oyuncuya görev gelmez. Onun yerine konuşan kahve makinesi Köpüklü ona gizli bir teklif yapar: "Bu turu son bitir, 250₺ senin." Kabul edip etmemek sana kalmış. Görevler ve teklifler tur sonunda TV'de açıklanır.
- **Elenince oyun bitmez, dedikoducu olursun:**
  - Telefonundan kimin kazanacağına gizlice bahse girersin. Bilirsen 150₺ kazanırsın.
  - Hâlâ oyunda olanların ekranına kahve dökebilirsin.
  - Senin ekranına kahve dökülürse lekeleri parmağınla ovalayarak temizle.

### 1. Kahve Krizi ☕
- Düğmeye basılı tut, kahve akar. Parmağını çekince durur.
- TV'deki kırmızı çizgiye ne kadar yakın durursan o kadar puan alırsın. 3 bardak var.
- Bardağı taşırırsan elenirsin.
- Herkesin 1 sabotaj hakkı var: bir rakibin ekranına kahve dök.

### 2. Bütçe Kesintisi 💸
- Herkes gizlice 0–500₺ arası prim ister.
- Toplam istek bütçeyi aşmazsa herkes istediğini alır.
- Aşarsa bütçe patlar: en çok isteyen 100₺ ceza öder, diğerleri isteğinin yarısını alır.
- Süre bitene kadar birbirinize gizlice rüşvet (50₺ ya da 100₺) atabilirsiniz. TV parayı kimin verdiğini göstermez.
- Konuşmak serbest, yalan söylemek de.

### 3. Sessiz Müzayede 🔨
Finalde işe yarayan 3 gizli eşya satılır. Telefondan gizli teklif verirsin. En yüksek teklifi veren eşyayı alır ve parasını öder. TV sadece satış fiyatını gösterir, kimin aldığını göstermez.
- 👔 **Patronun Yeğeni Kartı:** O tur sana kuyu kazılamaz ve +2 basamak çıkarsın.
- ☕ **Fazla Mesai Kahvesi:** O tur hamlene ek +3 basamak.
- 📁 **Dedikodu Dosyası:** Seçtiğin rakibin o turdaki hamlesi iptal olur.

### 4. Asansör Kavgası 🛗
- ◀ ▶ düğmelerine basılı tutarak yürü, **OMUZ AT** ile yanındakini it.
- Zemin gittikçe daralır. Kenardan düşen elenir, en son ayakta kalan kazanır.
- Bu bölümün ödülleri 1,5 kat.

### Final: Terfi Merdiveni 🪜
15. basamağa ilk çıkan Genel Müdür olur. Final en çok 8 tur sürer.

Her 250₺ primin seni 1 basamak önden başlatır (en çok 6 basamak).

Her tur herkes gizlice bir hamle seçer. Hamleler aynı anda açılır:
- 💼 **Çalış:** +2 basamak.
- 🍰 **Yağcılık:** 150₺ öde, +4 basamak.
- 🕳️ **Kuyu Kaz:** Seçtiğin rakip 3 basamak iner. Ama o rakip Savun derse sen 2 basamak inersin.
- 🛡️ **Savun:** +1 basamak ve kuyulara karşı koruma.

İki kişi aynı basamaktaysa parası çok olan kazanır.

## Sorun olursa

- **Telefon bağlanmıyor:**
  - Telefon ve bilgisayar aynı Wi-Fi'de mi?
  - Güvenlik duvarında "İzin ver" dedin mi?
  - Siyah pencerede ikinci bir adres yazıyorsa onu dene.
  - Misafir (guest) Wi-Fi ağları cihazların birbirini görmesini engelleyebilir.
- **Telefon kilitlendi ya da sayfa kapandı:** Aynı adresi yeniden aç. Kaldığın yerden devam edersin.
- **Lobide birinin bağlantısı koptu (🔌):** Oyunu yine başlatabilirsin. Bağlantısı kopan kişi o oyuna alınmaz.
- **Ekranı sallayarak temizleme:** Telefon sensörleri yalnızca HTTPS bağlantıda çalışır. Bu sürümde lekeler parmakla ovalanarak temizlenir.
- **Tek başına denemek için:** Proje klasöründe bir PowerShell penceresi aç ve şunu yaz: `node tools\bots.js ODAKODU 2`. Odaya 2 bot katılır. Sunucu 3000 dışında bir portta açıldıysa portu sona ekle, örneğin `node tools\bots.js ODAKODU 2 3001`.
