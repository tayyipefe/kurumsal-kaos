# Kurumsal Kaos

Telefonların kumanda olduğu, ofiste geçen bir parti oyunu. 2–4 kişi oynar. Bilgisayar ya da TV tarayıcısı oyunu gösterir, oyuncular aynı Wi-Fi'deki telefonlarından oda koduyla katılır. Telefona uygulama indirilmez.

- **Oynamak için:** `BASLAT.bat` dosyasına çift tıkla. Kurulum [NASIL-KURULUR.md](NASIL-KURULUR.md), kurallar [NASIL-OYNANIR.md](NASIL-OYNANIR.md) dosyasında.
- **Araştırma:** Telefonla oynanan PS4/PS5 parti oyunlarının listesi [ARASTIRMA.md](ARASTIRMA.md) dosyasında.

## Neler var

- Lobi, QR ile katılma ve karakter seçimi.
- Dört mini oyun: Kahve Krizi, Bütçe Kesintisi, Sessiz Müzayede, Asansör Kavgası.
- Final: Terfi Merdiveni.
- Telefona gelen gizli bilgiler:
  - gizli görevler
  - Köpüklü'nün rüşvet teklifi
  - gizli rüşvet
  - kapalı zarf teklif
  - sabotaj
- Elenenler dedikoducu olur: bahse girer ve kahve döker.

## Teknik

- Sadece Node.js (22 veya üstü) gerekir. **Hiç paket indirilmez**: WebSocket sunucusu ve QR üreticisi projenin içinde yazılı.
- `server/`: tek sunucu.
  - `hub.js`: web sayfaları ve bağlantılar.
  - `room.js`: oda ve bölüm akışı, gizli görevler.
  - `games/`: mini oyunların kuralları.
  - TV ekranı yalnızca oyunun çalıştığı bilgisayarda açılabilir; başka web siteleri ve Wi-Fi'deki telefonlar TV olamaz.
- **Anlık kumanda:** canlı mini oyunlarda telefon saniyede 60 kez 20 baytlık bir kumanda paketi yollar. Sunucu paketi oyuncunun koltuk numarasıyla TV'ye iletir (biçim: `public/shared/protocol.js`; ölçülen gecikme bu bilgisayarda p50 0,14 ms).
- `public/`:
  - `tv.html`: TV ekranı.
  - `phone.html`: telefon ekranı.
  - `kumanda-testi.html`: geliştirici sayfası; gelen kumanda verisini canlı gösterir.
  - `gorunum-testi.html`: 3B görünüm testi; ofis sahnesi ve iki karakter tasarımı yan yana.
  - `fizik-testi.html`: Asansör Kavgası kurallarının yukarıdan bakışlı 2B denemesi; dört bot oynar, 1 numarayı klavyeyle sen alabilirsin.
  - `asansor-testi.html`: Asansör Kavgası'nın TV'deki 3B hâli (ofis eşyaları, yük asansörü); dört bot oynar, 1 numarayı klavyeyle sen alabilirsin. Telefonla oynamak henüz bağlı değil.
  - `logic/`: oyun mantığı (itme fiziği, squash-stretch, asansör kuralları, bot). three.js'e ve sayfaya bağlı değil; TV de testler de aynı dosyaları çalıştırır.
  - `3d/`: 3B parçalar (toon ışık ve çizgi, karakterler, ofis, hareket, Asansör Kavgası sahnesi). `vendor/three/`: three.js, lisansı [CREDITS.md](CREDITS.md) içinde.
- `test/`: sahte TV ve telefon istemcileriyle uçtan uca bir oyun; kural, lobi, WebSocket, anlık kumanda, gecikme, güvenlik ve HTTPS testleri.
- `tools/bots.js`: tek başına denemek için odaya bot katar (`--kumanda` ile botlar anlık kumanda da yollar).
- `tools/make-cert.js`: HTTPS için bu bilgisayara özel sertifika üretir. HTTPS yalnızca telefonu eğerek oynamak için gerekir.
- `docs/ARCHITECTURE.md`: birleştirme planı ve kararlar.
- Unity'li Parti Brawler (`D:\parti-brawler`) arşivde duruyor. Sunucu parçaları ve testleri buraya taşındı.

```powershell
npm test
```

```powershell
npm start
```

```powershell
npm run cert
```

```powershell
npm run start:https
```

Lisans: MIT
