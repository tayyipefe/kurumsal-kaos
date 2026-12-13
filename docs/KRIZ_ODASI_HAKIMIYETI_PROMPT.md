# Oyun Konsepti: Kriz Odası Hakimiyeti

> **Önemli:** Bu bir tasarım önerisidir. Kullanıcıdan sahne/kamera/kontrol onayı almadan oyun kodu yazma.

## Oyuncuya görünen fikir

**Toplantı odasında sırayla aktifleşen sunum alanını ele geçir, rakiplerini dışarı it ve kontrolü mümkün olduğunca uzun tut.**

## Ana oyun döngüsü

- Üçgen veya dikdörtgen planlı büyük 3B toplantı odasında karakterler birbirine karşı oynar.
- Her 8–10 saniyede farklı sunum alanı aktifleşir; TV zemindeki şekil ve ışıkla hedefi gösterir.
- Alanda birkaç saniye kalınca kontrol puanı kazanılır.
- Oyuncu yön joystick'iyle konum alır; tek aksiyon tuşu omuz hamlesidir.
- Çarpışma fizik tabanlı ve kısa olmalıdır; kimse uzun süre kontrolsüz kalmamalı.
- Taşınabilir masa, sandalyeler veya rastgele fırlayan dekor ana mekanik yapılmaz.
- Son 15 saniyede hedef alan kısa aralıklarla değişir, böylece son oyuncu tek noktada saklanamaz.

## Neden önceki fikirlerden daha sağlam?

- Eşya toplama ve teslim döngüsü yok.
- Oyuncuların konum, zamanlama ve rakibin hamlesini tahmin etme becerisi ödüllendirilir.
- Tam 3B arenada karakterler sürekli görünür, hareket ve çarpışma oyunun kendisidir.
- Ofis toplantısı teması oyun alanına ve "sunum kontrolüne" doğrudan bağlanır.
- İzlemesi kolaydır: aktif alan, süre ve puan TV'de büyük gösterilir.

## 3B sahne

- Masanın çevresinde dolaşılabilen, duvar ve kapıları olan geniş toplantı odası.
- Üç hedef alan yere yansıtılan geometrik halka/şerit ile gösterilir; yalnızca renge dayanılmaz.
- Arka planda cam duvar, projeksiyon, tahta, sandalyeler ve ofis eşyaları görsel derinlik verir.
- Hedef değişmeden 2 saniye önce ışık ve ses uyarısı gelir.
- Kamera 16:9 TV'de tüm karakterleri olabildiğince tutar; en yakın oyuncu görüşü kapatamaz.
- Karakter animasyonları: koşu, omuz hamlesi, sendeleme, toparlanma, kontrol tutma, galibiyet.

## Puan ve anti-frustrasyon

- Aktif alanda kalma puanı saniye bazında, küçük aralıklarla verilir.
- Omuz hamlesi alan kontrolünü değiştirebilir; tek hamle maçı bitiremez.
- Kenara çıkan karakter kısa bir geri dönüş noktasıyla maça geri gelir.
- İki oyuncu aynı anda alanı tutuyorsa puan paylaşılır veya mücadele çubuğu ilerlemez.
- Sonuçta önce toplam kontrol süresi, sonra hamle başarısı ile sıralama yapılır.
- 2 kişide iki hedef alan; 3–4 kişide üç hedef alan kullanılır.

## Kontrol ve input

- Sol yarı: 360° yön joystick'i.
- Sağ yarı: omuz hamlesi.
- Aynı tuş tekrarında cooldown ve görsel/duyusal geri bildirim.
- Kısa dokunuş sadece tek hamle üretir; uzun basmak tekrar tekrar hamle yağdırmaz.
- Kullanıcı telefona bakmadan oynayabilmelidir.

## Teknik

Önerilen mantık dosyası:

`public/logic/kriz-odasi.js`

Pure logic, fixed timestep, seeded RNG, aynı input'ta aynı sonuç, geçersiz input temizliği ve 2/3/4 oyuncu desteği zorunludur. Görsel/Three.js dosyası mantıktan ayrı olmalı.

Uygulama öncesi `public/logic/asansor.js`, telefon protokolü, mevcut animasyonlar, kamera ve test yaklaşımını araştır; paylaşılan fiziği tekrar yazma.

## Prototipten önce

Tek SVG storyboard'da şunları çiz:

1. toplantı odasının 3B perspektifi
2. hedef alan göstergesi
3. karakterlerin numara/sembol işaretleri
4. joystick + omuz hamlesi kontrol görünümü
5. 2 oyuncu ve 4 oyuncu kamera kadrajı

Bu storyboard kullanıcı onayından önce oyun koduna çevrilmez.

## Test/kabul

- Çarpışma simetrisi ve oyuncu slot avantajı test edilir.
- Aynı seed/input tekrar edilebilir.
- 50 bot karşılaşmasında aktif alan başına puan ve oyuncu kazanma oranı raporlanır.
- 2, 3 ve 4 oyuncu kamera/alan ölçeği test edilir.
- Gerçek telefon ve gerçek kişi doğrulaması ayrı raporlanır.
- Gerçek insan testi yoksa "dengeli/mükemmel" iddiası kullanılmaz.
