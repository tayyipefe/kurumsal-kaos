# Oyun Konsepti: Plaza Tahliyesi

> **Önemli:** Bu dosya bir tasarım önerisidir; uygulamaya geçme izni değildir. Önce TV'deki 3B storyboard ve telefon kumandası prototipini göster, kullanıcı onayı olmadan kodlama yapma.

## Oyuncuya görünen fikir

**Ofis alarmı başlayınca karakterini değişen plaza katlarından geçir, güvenli çıkış kapılarına önce ulaş ve rakiplerine kestirme bırakma.**

## Bu neden tam bir oyun?

- Beceri: yön bulma, zamanlama, kısa kestirme/uzun güvenli rota seçimi.
- TV'de oyuncuların karakterleri sürekli koşar, zıplar, kayar, engellerden sıyrılır.
- Amaç "bir eşyayı alıp bırakmak" değil; değişen 3B rotada süre ve konum yarışı yapmaktır.
- Ofis teması, dekor değil; koridorlar, toplantı odaları, turnikeler ve servis asansörü oynanışı belirler.

## 3B tur akışı

1. 3 saniyelik kamera tanıtımı ve geri sayım.
2. 60–75 saniyelik tek kesintisiz yarış.
3. Oyuncular, TV'de açıkça gösterilen 3 kontrol kapısından sırayla geçer.
4. Her bölümde iki rota vardır: kısa ve riskli ya da uzun ve güvenli.
5. Kapılar sırayla açılır; oyuncular çarpışabilir ve birbirlerinin hızını kesebilir.
6. Son bölümde kaçış kapısı açılır. İlk bitiren kazanır; bitiremeyenler ulaştıkları kapı sayısı ve süreyle sıralanır.

## Sahne

- Tam 3B, üçüncü şahıs veya hafif izometrik kamera.
- Mevcut karakter modelleri/rig/renk sistemini kullan; yeni karakter veya düşük ayrıntılı 2B sprite ekleme.
- Tek plaza içinde üç görsel olarak ayrılan bölüm:
  - açık ofis: hareketli bölme ve masalar
  - toplantı katı: açılıp kapanan kapılar
  - giriş lobisi: turnikeler ve son çıkış
- Çevre değişimleri önceden anlaşılır ses/ışık uyarısı verir.
- Kamera tüm oyuncuları mümkün olduğu kadar aynı kadrajda tutar; yakınlaştırma oyuncu hareketini gizlemez.
- Numara, şekil sembolü ve oyuncu adı 1080p TV'de okunur.

## Telefon kumandası

- Sol yarı: 360 derece hareket joystick'i.
- Sağ yarı: tek büyük **HAMLE** tuşu; kısa, öngörülebilir atılma/zıplama.
- Hamle kapalı kapıları açmaz ve gizli kuralları çözmez.
- Hamle 1 saniye cooldown; engel atlama ve rakibin yanından sıyrılma için kullanılır.
- Yatay ve dikey telefon düzeni desteklenir; telefona metin okumak gerekmez.

## Adalet ve oyuncu sayısı

- 2, 3 ve 4 kişide aynı rota mantığı; oyuncu sayısına göre paralel rota genişliği ölçeklenir.
- Oyuncular düştüğünde kısa bir geri dönüş animasyonuyla yakın güvenli noktada doğar; maçtan erken elenmez.
- Kontrol noktası sıralaması görünür ve herkes için aynıdır.
- Son oyuncu için haksız hız bonusu yoktur; alternatif kısa rota herkese açık olur.
- Eşitlikte ulaşılan kapı ve ardından süre belirleyicidir.

## Oyun mantığı ve dosya planı

Önce şu pure-logic dosyasını tasarla:

`public/logic/plaza-tahliyesi.js`

Three.js, DOM ve WebSocket'e bağımlı olmamalı. Sabit 1/60 saniye adım, seeded RNG, geçersiz input sınırlandırması, rota/kapı durumları, çarpışma ve tekrarlanabilir sonuç üretmelidir.

TV ve server entegrasyonunu mevcut Asansör Kavgası akışını inceleyip, kopya modül üretmeden tasarla. Kesin dosya planını uygulamadan önce onaya çıkar.

## Önce yapılacak prototip — kodlamaya başlamadan

1. Tek 16:9 SVG/çizimle 3 bölümlü rotayı göster.
2. Kamera açısını ve dört karakterin TV üzerindeki boyunu göster.
3. Telefon için joystick + HAMLE prototipini göster.
4. Oyuncudan şu kararı bekle: tema, kamera ve hareket hissi doğru mu?

## Test ve kabul

- 2/3/4 oyuncu ile aynı seed tekrarlanabilir.
- Kapı sıralaması, zamanlama, çarpışma, yeniden doğma ve bitiş sıralaması test edilir.
- Farklı koltuk numaraları için en az 50 bot yarışı çalıştır; rota ve kazanma dağılımını raporla.
- Gerçek telefon ve insan testi yapılmadıysa yapılmış gibi yazma.
- `npm test` çalıştır; sadece ilgili sonuçları rapora yaz.
- Herhangi bir ekran görüntüsüne dayanmadan "3B sahne tamam" veya "60 FPS" deme.
