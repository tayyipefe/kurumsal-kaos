# Evrak Kapışması — seeded bot raporu (Aşama 1)

Bu rapor botlarla üretildi, insan testi değildir. Botlar telefonla aynı girdiyi (çubuk + basış sayacı) kullanır.
Komut: `node tools/evrak-bot-raporu.js 150 --md`. Tohumlar: 2 kişi 2001-2150, 3 kişi 3001-3150, 4 kişi 4001-4150.
Bot tarzları: kisa (ortadaki kayan camdan), guvenli (yan koridordan), avci (taşıyanı kovalar), bekci (arşivde bekler). Tarz ve beceri (0,4-0,9) her maçta koltuklar arasında döner.

Toplam maç: 450. NaN/sonsuz konum: 0.

| Oyuncu | Maç | Berabere 1.lik | Hiç puan yok | Teslim/maç | El değişimi/maç (min-ort-maks) | Hamle/maç | İsabet | Düşürme/maç | İlk teslim (ort sn) |
|---|---|---|---|---|---|---|---|---|---|
| 2 | 150 | %0 | %12 | 2.4 | 9-17.1-26 | 50.2 | %96 | 18.2 | 18.6 (132/150 maçta) |
| 3 | 150 | %0 | %0 | 2.6 | 10-17.0-24 | 68.4 | %81 | 17.6 | 16.7 (150/150 maçta) |
| 4 | 150 | %0 | %5 | 2.4 | 9-16.2-24 | 92.8 | %74 | 16.8 | 15.4 (143/150 maçta) |

Maç süresi: her maç sabit 60 sn oyun + 3 sn geri sayım (en kısa 60.0, en uzun 60.0 sn). Erken biten maç yok; süre kuralı böyle.

## Koltuğa göre kazanma (tek başına 1.)

| Oyuncu | Koltuk 1 | Koltuk 2 | Koltuk 3 | Koltuk 4 | Berabere |
|---|---|---|---|---|---|
| 2 | %50 | %50 | - | - | %0 |
| 3 | %34 | %30 | %36 | - | %0 |
| 4 | %22 | %25 | %26 | %27 | %0 |

## Koltuğa göre ortalama teslim puanı

| Oyuncu | Koltuk 1 | Koltuk 2 | Koltuk 3 | Koltuk 4 |
|---|---|---|---|---|
| 2 | 2.1 | 2.0 | - | - |
| 3 | 1.4 | 1.3 | 1.6 | - |
| 4 | 1.0 | 1.1 | 1.0 | 1.1 |

## Bot tarzına göre (bilgi için)

| Tarz | Oyuncu-maç | Tek başına 1. | Ortalama puan |
|---|---|---|---|
| kisa | 336 | %38 | 1.6 |
| guvenli | 337 | %23 | 0.9 |
| avci | 339 | %47 | 1.8 |
| bekci | 338 | %24 | 1.3 |

## Kritik çanta (son 15 sn, 3 + 2 = 5 puan)

| Oyuncu | Çıktı | Teslim edildi | Sonucu değiştirdi (0 sayılsaydı) | Sonucu değiştirdi (1 sayılsaydı) |
|---|---|---|---|---|
| 2 | %100 | %44 | %19 | %11 |
| 3 | %100 | %43 | %28 | %16 |
| 4 | %100 | %44 | %31 | %17 |

Tümü: kritik çanta %100 maçta çıktı, %44 maçta teslim edildi; %26 maçta birinciyi o belirledi (teslim edilmeseydi birinci değişirdi), %15 maçta 1 puanlık olsaydı birinci değişirdi.
Kural: son 15 saniye başlarken (2 sn önce duyurulur) oyundaki normal çanta puansız geri alınır ve kritik çanta ortada çıkar; bu yüzden her maçta tam bir kez çıkar.
