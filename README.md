# Kurumsal Kaos

Telefonların kumanda olduğu, ofiste geçen bir parti oyunu. 2–4 kişi oynar. Bilgisayar ya da TV tarayıcısı oyunu gösterir, oyuncular aynı Wi-Fi'deki telefonlarından oda koduyla katılır. Telefona uygulama indirilmez.

- **Oynamak için:** `BASLAT.bat` dosyasına çift tıkla. Kurallar [NASIL-OYNANIR.md](NASIL-OYNANIR.md) dosyasında.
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
- `server/`: HTTP ve WebSocket sunucusu, oda ve tur akışı, mini oyunların kuralları (`server/games/`).
- `public/`: TV ekranı (`tv.html`) ve telefon ekranı (`phone.html`).
- `test/`: Sahte TV ve telefon istemcileriyle uçtan uca bir oyun, kural testleri, lobi ve WebSocket testleri.
- `tools/bots.js`: Tek başına denemek için odaya bot katar.

```powershell
npm test
```

```powershell
node server/index.js --open --port 3000
```

Lisans: MIT
