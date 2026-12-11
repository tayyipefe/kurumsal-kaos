# Nasıl kurulur?

Kurumsal Kaos bir bilgisayarda çalışır. Oyunu bilgisayar ekranından (ya da bilgisayara HDMI ile bağlı TV'den) izlersiniz, telefonlar kumanda olur. Telefona uygulama indirilmez.

## Gerekenler

- Windows bilgisayar.
- **Node.js** (22 veya üstü). Kurulu değilse [nodejs.org](https://nodejs.org) adresinden "LTS" sürümünü indirip kur.
- **Chrome** (TV ekranı için önerilir).
- Bilgisayar ve telefonlar **aynı Wi-Fi ağında** olmalı.

## Başlatma

1. `BASLAT.bat` dosyasına çift tıkla.
2. Siyah bir pencere açılır ve TV ekranı tarayıcıda kendiliğinden açılır.
   - Siyah pencere oyunun sunucusudur. Oyun boyunca **açık kalmalı**.
   - Windows "erişime izin ver" diye sorarsa **İzin ver** de. Yoksa telefonlar bağlanamaz.
3. TV ekranında **Tam ekran** düğmesine bas.
4. Telefonlar ekrandaki **QR kodu** kamerayla okutur ya da ekranda yazan adresi tarayıcıya yazar, sonra oda kodunu girer.

Oyunu kapatmak için siyah pencereyi kapat.

## Sorun çıkarsa

| Sorun | Çözüm |
|---|---|
| Telefon sayfayı açamıyor | Telefon aynı Wi-Fi'de mi? Mobil veriyi kapatıp dene. Siyah pencerede "olmazsa bunu dene" diye yazan diğer adresi dene. |
| Windows izin penceresini kaçırdım | Windows Güvenliği → Güvenlik duvarı → "Bir uygulamaya izin ver" → Node.js için "Özel" ağı işaretle. |
| "TV ekranı yalnızca oyunun çalıştığı bilgisayarda açılabilir" | TV ekranı başka bir cihazda ya da Wi-Fi adresiyle açılmış. Oyunu başlatan bilgisayarda, siyah pencerede yazan "TV / bilgisayar ekranı" adresini aç (`http://localhost:...` ile başlar). TV'ye görüntüyü HDMI ile ver. |
| "Node.js bulunamadı" | Node.js'i kur, sonra `BASLAT.bat`'a tekrar çift tıkla. |
| Bağlantı koptu | Telefonun ekranı kilitlenmiş olabilir. Sayfayı yenile; oyun kaldığı yerden devam eder. |

## Telefonu eğerek oynamak (ileride, isteğe bağlı)

Telefonlar eğme sensörünü yalnızca güvenli (HTTPS) sayfalarda verir. Şimdiki oyunlar eğme kullanmıyor. Gerekirse:

1. Bir kez sertifika üret: proje klasöründe `npm run cert`.
2. `npm run start:https` ile başlat.
3. Her telefon ilk girişte bir kez "bağlantı güvenli değil" der: **Gelişmiş → Devam et**.

## Geliştirici için

- Testler: `npm test`.
- Tek başına denemek: TV'de oda kodunu gör, sonra `node tools/bots.js ODAKODU 3 3000` ile 3 bot ekle.
- 3B görünüm testi: tarayıcıda `http://localhost:3001/gorunum-testi`.
- Fizik testi (Asansör Kavgası kuralları, 2B): tarayıcıda `http://localhost:3001/fizik-testi`. Belirli bir maçı tekrar görmek için sonuna `?tohum=7` gibi bir sayı ekle.
- Asansör Kavgası 3B (botlarla): tarayıcıda `http://localhost:3001/asansor-testi`. Klavye: WASD veya oklar yürür, Boşluk omuz atar, R yeni maç. Tam ekran için F11. Aynı maçı tekrar görmek için `?tohum=7`.
- Anlık kumandayı görmek: tarayıcıda `http://localhost:3001/kumanda-testi` aç, sonra `node tools/bots.js ODAKODU 3 3000 --kumanda`.
