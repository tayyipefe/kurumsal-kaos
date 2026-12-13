# Oyun Konsepti: Sunucu Odası Krizi

> **Önemli:** Tasarım prototipidir, uygulama izni değildir. Önce oyuncu akışını ve 3B TV tasarımını onaya sun.

## Oyuncuya görünen fikir

**Sunucu odası aşırı yüklenmeden üç soğutma hattını doğru sırayla çalıştır ve rakiplerinden önce sistemi dengede tut.**

## Neden ilginç?

- Yarıştan farklı olarak rota ezberlemek yerine anlık karar ve baskı yönetimi ister.
- Oyuncunun karakteri sürekli 3B mekânda hareket eder; terminal etkileşimi kısa bir eylemdir, oyunun tamamı menü değildir.
- Sahnedeki fanlar, ışıklar, kapılar ve sıcaklık seviyesi oynanışı görünür biçimde etkiler.
- Başka oyuncuyla aynı terminale gitmek zaman kaybettirir; rota seçmek önemlidir.

## 3B oynanış

1. Haritada üç soğutma terminali vardır; TV sırası ve sembolü gösterir.
2. Oyuncu aktif terminale ulaşır, kısa süre etkileşim tuşunu basılı tutar.
3. Eşzamanlı olarak koridor fanları, hareketli server rafları ve güvenli olmayan sıcak bölgeler rotayı değiştirir.
4. Tamamlanan terminal oyuncuya puan ve sıradaki hedefi verir.
5. Herkes aynı anda yarışır; bir terminale birden çok oyuncu gelirse kısa itiş/alan paylaşımı olur, fakat tek oyuncu rakibini tamamen kilitleyemez.
6. Aşırı yük seviyesi dolmadan sıradaki hedef tamamlanmalıdır.
7. Son 15 saniyede iki alternatif terminal açılır; gerideki oyuncu daha riskli ama kısa bir rotadan dönebilir.

## 3B sanat ve kamera

- Sürekli görünür ve animasyonlu mevcut karakter rig'leri.
- Kamera sunucu raflarının üstünden çapraz bakar; karakter yüzü ve gideceği yön kaybolmaz.
- Üç terminalin numara/sembolleri büyük ve renk körlüğü için farklı şekildedir.
- Sunucu rafı açılıp kapanır, fanlar döner, alarm ışığı yük seviyesiyle senkron yanar.
- Karakter terminale uzanır, aşırı sıcak bölgede sendeleyip geri kaçar, puan kazanınca sevinir.
- Düşük performanslı bilgisayar için gölge/efekt azaltma seçeneği eklenir; prototip olmadan performans iddiası verilmez.

## Telefon kontrolü

- Sol yarı: yön joystick'i.
- Sağ yarı: tek büyük **ETKİLEŞİM** tuşu.
- Terminal yakınında basılı tutunca işlem çubuğu ilerler.
- Terminalden uzakta kullanılırsa kısa enerji atılması yapar; bu başka oyuncuya hasar vermez ve gerekli olmamalı. Bunu eklemek yeni bir karmaşıklık getiriyorsa kaldır.
- Telefon ekranı sadece oyuncu numarası, sembol, bağlantı ve eylem alanını gösterir.

## Denge

- Aynı anda tek bir "aktif hedef" olabilir; tüm oyuncular TV'de aynı hedefi görür.
- Terminal etkileşimi 1,2 saniyeyi geçmez.
- Rakibe temas kısa ve geri alınabilir; stun zinciri veya uzun süre kontrol kaybı yok.
- 2 kişide aktif terminal konumları birbirinden uzaklaşır; 3–4 kişide yakın alternatif yollar açılır.
- Hedefte hata olursa tur bitmez; oyuncu bir sonraki rotayı deneyebilir.
- Son 15 saniyedeki kısa rota herkese açık olur, oyuncu geride kaldı diye otomatik kazanma verilmez.

## Saf mantık ve teknik ön çalışma

Önerilen mantık modülü:

`public/logic/sunucu-odasi-krizi.js`

Three.js/DOM bağımsız, fixed-step 1/60, seeded RNG ve bozuk input korumalı olmalı. Mantık; oyuncu konumu, terminal sırası, işlem süresi, yük seviyesi, çarpışma ve sonuç sıralamasını yönetmeli.

Uygulamadan önce mevcut protokolün 20 baytlık frame'ine bak; değişiklik gerekiyorsa kullanıcı onayı olmadan değiştirme.

## Önce gösterilecekler

1. Üç boyutlu oda planı ve kamera kadrajı.
2. Terminal sırası ile aşırı yük seviyesinin TV tasarımı.
3. Joystick ve ETKİLEŞİM telefon prototipi.
4. Bir animatik: karakter terminale yetişiyor, kısa etkileşim yapıyor, oda tehlikesi değişiyor.

## Test ve kabul

- 2/3/4 oyuncu, terminal sırası, işlem iptali, aşırı yük ve eşitlik testleri.
- Seed tekrar edilebilir.
- 50 bot maçında rota, kazanma oranı ve terminal başına bekleme süresi raporlanır.
- Simülasyon testleri gerçek insan oynanışı yerine geçmez; test farkı açıkça yazılır.
- Uygulamaya ancak kullanıcı 3B prototip hissini onayladıktan sonra geçilir.
