# Final Konsepti: Yönetim Kurulu Arenası

> **Önemli:** Terfi Merdiveni'nin yerine önerilen konsepttir. Kodlama onayı değildir. Önce storyboard ve kontrol prototipini göster.

## Tek cümlelik hedef

**Hareket eden yönetim kurulu platformunda CEO koltuğuna ulaş, kısa süre elinde tut ve rakiplerinin hamlesine göre yeniden pozisyon al.**

## Neden merdivenden daha uygun?

- Final de diğer mini oyunlar gibi tam 3B ve karakter merkezlidir.
- Oyuncu yalnızca gizli bir hamle seçmez; hareket, zamanlama ve rakiple mücadele yapar.
- TV'de aynı anda görülen final karşılaşması, önceki turlarda biriken para ve eşyaya bir karşılık verir.
- Sonuç net: oyuncular koltuğu ne kadar kontrol etti ve kuka kim oldu.

## Final maçı

- 75–90 saniye, kesintisiz canlı maç.
- Başlangıçta 3 saniyelik sinematik ve geri sayım.
- CEO koltuğu, yönetim kurulu masasının çevresindeki belirgin ve hareketli platformlarda belirir.
- Oyuncu koltuğun yanındaki kontrol alanına ulaşıp 2 saniye tutarsa kontrol puanı kazanır.
- Koltuk alanı 8–10 saniyede başka bir noktaya geçer; yeni yer TV'de önceden işaretlenir.
- Rakipler omuz hamlesiyle alanı değiştirebilir. Hamle cooldown'ı olur; sürekli vurma kazanma stratejisi değildir.
- Sınırdan çıkan oyuncu kısa animasyonla güvenli noktada geri döner; finalde erken elenme yoktur.
- Son 10 saniyede koltuk platformu sabitlenir ve herkes son mücadeleyi yapar.
- En çok kontrol puanına sahip oyuncu Genel Müdür olur; eşitlikte son kontrol süresi, ardından önceki tur toplamı belirler.

## Önceki turlarla bağlantı

- Para oyuncuya güçlü bir başlangıç avantajı vermemeli; finalde kazanılan önceki primin tek etkisi, en fazla bir kez kullanılabilen küçük bir "acil hamle" hakkı olsun.
- Bu hak her oyuncunun erişebileceği eşit ve görünür sistemle işlenir; satın alınan eşya herkesi otomatik olarak yenmemeli.
- Para/öğe avantajları, kullanıcı onayı olmadan yeni final kuralına eklenmez.
- Gizli görev ve elenen oyuncu bahisleri finalde nasıl puanlanacaksa açıkça tasarlanır; mevcut ödül kuralları sessizce değiştirilmez.

## 3B görsel hedefi

- Yönetim kurulu salonu; derinlik hissi olan masa, cam duvar, projeksiyon ve değişen platformlar.
- Mevcut karakter modelleri ve animasyon rig'i kullanılır.
- Koltuk için yalnızca karakterler yarışır; masa çevresi dekor değildir, rota ve çarpışmaya katılır.
- TV'de aktif alan, kalan süre, oyuncu sembolleri ve kontrol puanı büyük gösterilir.
- Kamera 16:9 kadrajda tüm karakterleri korur; görsel efekt karakterleri kapatmaz.
- CEO koltuğu, marka veya gerçek şirkete ait bir logoyu taklit etmeden özgün tasarlanır.

## Telefon kumandası

- Sol yarı joystick: karakteri hareket ettir.
- Sağ yarı tek düğme: omuz hamlesi.
- Telefon ekranı metin okuma gerektirmez; numara, sembol ve bağlantı göstergesi yeterlidir.

## İlk prototip kapısı

Koddan önce:

1. 3B arena için bir SVG storyboard.
2. Kamera kadrajı ve 4 karakterin görünürlüğü.
3. Koltuk alanı değişim animatiği.
4. Bir oyuncunun alanı alması, rakibin itmesi ve kontrolün değişmesini gösteren kısa animatik.
5. Para/önceki tur avantajını ekleme kararı için açık soru.

## Test ve kabul

- 2, 3 ve 4 oyuncuda final kazanma koşulu, eşitlik, itme, yeniden doğma ve bitiş sıralaması test edilir.
- Seed ve aynı input dizisiyle sonuçlar tekrarlanabilir.
- 50 bot finali ile koltuk geçiş sıklığı, kontrol süresi ve oyuncu kazanma dağılımı raporlanır.
- Bot dengesi gerçek insan testi değildir; ikisi ayrı raporlanır.
- "Mükemmel" veya "dengeli" sonucu, en az bir gerçek 2–4 kişilik denemeden önce iddia edilmez.
