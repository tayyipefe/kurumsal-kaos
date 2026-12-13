# Uygulama Görevi: Evrak Kapışması

> **Gönderim:** Bu dosyayı kod yazan ajana ve yanındaki `EVRAK_KAPISMASI_STORYBOARD.svg` görselini birlikte gönder.  
> **Önemli:** SVG, istenen oynanış ve kadrajın tasarım referansıdır; bitmiş ekran görüntüsü değildir. Bu görev iki aşamalıdır. Aşama 1 bitince ajan durup sahibinin onayını beklemelidir.

---

## 0. Görevin amacı ve ürün kararı

Kurumsal Kaos'a karakterlerin yalnızca dekor olmadığı, oyuncuların TV'ye bakarak gerçek zamanlı oynadığı, tam 3B bir rekabetçi mini oyun ekle.

**Oyun adı:** Evrak Kapışması  
**Oyuncuya görünen hedef:** *Gizli sözleşme çantasını kap, değişen güvenli teslim noktasına götür ve rakiplerine kaptırma.*  
**Oyun süresi:** 60 saniye + 3 saniye geri sayım  
**Oyuncu sayısı:** 2–4  
**Görsel biçim:** Gerçek 3B Three.js sahnesi; mevcut 3B karakterler, rig, toon görünümü ve ofis sanat yönü kullanılacak.

Bu bir kahve doldurma, sayı seçme, menü, kâğıt toplama veya görev listesi oyunu değildir. Oyunun ana gövdesi hareket, konum seçimi, taşıma riski, kısa fiziksel hamle ve rakiple mücadeledir. Klasör/evrak yalnızca tek bir önemli “gizli sözleşme çantası” olarak kullanılır; yerde çok sayıda dağınık eşya toplanmaz.

## 1. Kullanıcının kesin gereksinimleri

- Bütün oynanış tam 3B olur; 2B oyun alanı, Canvas 2D çizimi veya statik sahne kabul edilmez.
- Her oyuncunun 3B karakteri maç boyunca görünür, hareket eder ve oyunun sonucunu etkiler.
- Mevcut karakter modelleri/rig'leri ve ofis sanat yönü yeniden kullanılır. Yeni karakter, farklı gövde veya rol istatistiği eklenmez.
- Telefon kumandası bakmadan kullanılabilir: sol alan yön, sağ alan tek büyük **OMUZ HAMLESİ** eylemi.
- Kahve dökme, merdiven çıkma, rastgele görev listesi, uzun telefon metni ve pasif bekleme bu oyunda yoktur.
- Telefon paket protokolü, oda akışı ve ortak oyun davranışları incelenmeden değiştirilmez.
- Oyun mantığı testleri aynı kuralları gerçek TV sahnesinin kullanacağı şekilde yürütür.
- İlk teslimde yalnızca Aşama 1 yapılır. Aşama 2 görsel koduna, kullanıcının açık onayı olmadan geçilmez.

## 2. Başlamadan önce incele

Dosyaları değiştirmeden önce şu kaynakları okuyup mevcut akışa kısa bir özet çıkar:

- `docs/ARCHITECTURE.md`
- `README.md`
- `NASIL-OYNANIR.md`
- `server/room.js`
- `server/games/asansor.js`
- ilgili diğer `server/games/*.js` dosyaları
- `public/logic/asansor.js`
- `public/tv-asansor.js`
- `public/phone.js`
- `public/shared/protocol.js`
- `public/3d/asansor-scene.js`
- `public/3d/characters.js`
- `public/3d/anim.js`
- `test/asansor-mantik.test.js`
- `test/asansor-tv.test.js`
- `test/full-game.test.js`

Şunları doğrula:

1. Asansör Kavgası'nda canlı telefon input'u TV'ye gerçekten gidiyor mu?
2. Oyun sırası ve sonuç puanlaması `Room` içinden nasıl ilerliyor?
3. Ekran/oda bağlantısı koptuğunda mevcut lead TV ve maç numarası nasıl davranıyor?
4. `public/logic/` dosyaları testlerde nasıl içe aktarılıyor?
5. Hangi ortak parçalar tekrar kullanılabilir, hangileri bu yeni oyuna özel?

Bu kontrolleri yapmadan paralel, kopya `Room` akışı veya ikinci bir telefon protokolü yazma. Depodaki gerçek duruma aykırı varsayım bulursan önce bunu raporla.

## 3. Net oyun kuralları

### 3.1 Arena

- Bir adet kompakt, tamamen 3B ofis katı: açık ofis ile yönetici arşivi arasında kesintisiz bir oynanabilir alan.
- Ortada tek önemli eşya bulunur: numaralı, mühürlü **gizli sözleşme çantası**.
- Üç teslim noktası vardır. Aktif teslim noktası her 12–15 saniyede değişir; yeni hedef değişimden 2 saniye önce TV'de ve sahnede gösterilir.
- İki rota okunabilir biçimde farklıdır:
  - kısa ama hareketli bölme/masa geçişi yüzünden riskli rota
  - uzun ama daha güvenli koridor rotası
- Hareketli ofis bölmeleri, sandalyeler, cam kapılar ve masalar rota/çarpışma alanı oluşturur. Engeller oyuncuyu haksız biçimde kilitlemez, görüşü kapatmaz ve rastgele ölüm yaratmaz.
- Oyuncu arena dışına itilip oyundan elenmez. Sınır çarpışması kısa sendeleme veya güvenli noktaya geri dönüş üretir.

### 3.2 Tur akışı

1. Kamera arenayı ve oyuncu numaralarını kısa bir girişte tanıtır.
2. 3-2-1 geri sayımı başlar; oyuncular geri sayım sırasında hareket edebilir ama hamle yapamaz.
3. Çanta merkezi başlangıç alanında belirir.
4. Çantayı alan oyuncu, TV'de işaretlenen aktif teslim noktasına taşır.
5. Taşıyıcı yavaşlar, ancak tamamen savunmasız kalmaz; kısa mesafe manevra yapabilir.
6. Diğer oyuncular omuz hamlesiyle taşıyıcıya temas ederse çanta düşebilir.
7. Çanta düşünce oyuncular onu tekrar almak için yarışabilir. Son sahibi otomatik yeniden alamaz; en yakındaki oyuncu avantajlı olabilir ama öncelik kurala göre deterministiktir.
8. Teslim alanında oyuncu 1 saniye boyunca alanı korursa teslim tamamlanır. Hamle veya çarpışmayla alan dışına çıkarılırsa sayaç sıfırlanır.
9. Teslimden sonra çanta 2 saniye içinde, oyuncu grubundan uzak olmayan sabit ve adil bir başlangıç noktasında yeniden belirir.
10. 60 saniye bittiğinde oyun durur ve sıralama gösterilir.

### 3.3 Puan — çelişkiyi önleyen kesin karar

- Tamamlanan normal çanta teslimi: **1 puan**.
- Son 15 saniyede çıkacak tek kritik çanta: **3 temel puan + 2 son-bölüm bonusu = toplam 5 puan**.
- Bu 5 puan toplamdır; 3+2'nin üzerine başka çarpan veya ek bonus eklenmez.
- Son çanta yalnızca bir kez çıkar. Süre içinde teslim edilmezse puan verilmez.
- Omuz hamlesi tek başına puan vermez. Başarılı hamle yalnızca taşıyıcının çantasını düşürebilir veya teslim alanını bozabilir.
- Eşitlik sırası: yüksek puan, sonra başarılı teslim sayısı, sonra çanta üzerinde geçirilen toplam süre. Hâlâ eşitse berabere ilan et; keyfi isim/koltuk sırası kullanma.

**Denge kapısı:** Bot testlerinde son çantanın maçı tek başına çok sık çevirdiği görülürse Aşama 1 raporunda uyarı ver ve kullanıcı onayı olmadan 5 puanı değiştirme.

### 3.4 Omuz hamlesi

- Aksiyonun adı her yerde **OMUZ HAMLESİ** olsun.
- "KAFA ÇARP", "SÜRAT DARBESİ", "ÇAĞRI" veya başka ad kullanma.
- Hamle kısa mesafe ve belirgin başlangıç animasyonuna sahip olsun; TV'de karşı oyuncu kaçabilir.
- Başarılı hamle, hedefin konumunu kısa süre bozar. Çanta taşıyan oyuncuda çantayı düşürme olasılığı doğurur.
- Cooldown başlangıçta 1 saniye olarak test edilsin.
- Hamle spam'i, kilitlenme, sonsuz stun veya sırf temasla sürekli puan kazanma olmasın.
- Aynı karedeki çarpışmalar oyuncu id/koltuk bağımsız, deterministik sırayla çözülsün.

### 3.5 Oyuncu sayısı

- 2 kişide arena daha açık, taşıma ve yeniden ortaya çıkış aralığı daha uzun olur; oyuncular boş alanda birbirini bulabilir.
- 3–4 kişide rota/çarpışma alanı genişletilir veya simetrik paralel koridorlar eklenir.
- Oyuncu sayısına göre kazanma kuralı değişmez.
- Oyuncular maç içinde elenmez ve son saniyeye kadar kumandayı kullanabilir.
- Koltuk numarası, sembol ve renk birlikte gösterilir. Renk tek ayırt edici sinyal olamaz.

## 4. Telefon kumandası ve input

- Mevcut 20 baytlık canlı kumanda frame'ini kullan.
- Mevcut 0–3 koltuk/slot eşlemesini kullan.
- Sol yarı joystick: x/y yön vektörü, ölü bölge ve mevcut clamp kurallarıyla.
- Sağ yarı dokunma: omuz hamlesinin tek tetik girdisi.
- Mevcut protokolün press counter/sequence alanını inceleyip basılı tutmanın tekrar tekrar hamle üretmediğini doğrula.
- Telefon bağlantısı kesilirse karakter hareket girdisini bırakır; yeniden bağlanınca aynı oyuncu/slot devam eder.
- Telefon arayüzünde büyük renkli/simge alanları dışında okunması gereken oyun metni bulunmasın.
- Protokol yetmiyorsa, değişiklik yapmadan önce durup kullanıcıdan açık onay iste.

## 5. Aşama 1 — şimdi yapılacak işler

Bu aşamada **3B sahneyi, renderer'ı, yeni SVG dışında oyun varlığını veya phone UI görünümünü kodlama**. Aşağıdakileri tamamla:

### 5.1 Mantık modülü

Depo kalıplarını inceledikten sonra, gerekliyse `public/logic/evrak-kapismasi.js` oluştur.

Modül:

- Three.js/DOM/WebSocket olmadan çalışır.
- Node testlerinde ve sonradan tarayıcı TV modülünde aynı dosya olarak kullanılır.
- 1/60 saniye sabit zaman adımı kullanır.
- Seeded RNG alır ve aynı seed/input ile aynı simülasyonu üretir.
- Hareket, çanta sahipliği, düşürme, teslim sayacı, hamle cooldown'ı, skor ve tur sonunu yönetir.
- Eksik, NaN, Infinity, sınır dışı ve tekrarlı input'u temizler.
- Oyuncu/koltuk numarasına göre gizli avantaj üretmez.
- Maçın bittiği anda girdileri ve yeni puan üretimini durdurur.

### 5.2 Sunucu oyunu

Depodaki mevcut server modüllerine uyan tek bir oyun modülü ekle; örnek isim `server/games/evrak.js`.

- Oda akışına, schedule kaydına, phone view'e, TV view'e ve sonuç sıralamasına gereken tüm bağlantıları mevcut kalıplarla yap.
- Puanlama, ranking ve gizli görev sonuçları yalnızca bir kez uygulansın.
- Lead TV ve match id kontrolü mevcut asansör modelini izlesin.
- Eski/yeniden bağlanan TV'den gelen stale raporlar yeni maçın durumunu değiştirmesin.
- TV'ye gizli görev/teklif gibi gizli phone bilgilerini ekleme.
- Gereksiz global state, ikinci oda yöneticisi veya duplicate websocket katmanı oluşturma.

### 5.3 Testler

Mevcut Node test runner ve test helper'larını kullan. Uygunsa şu test dosyalarını ekle:

- `test/evrak-mantik.test.js`
- `test/evrak-tv.test.js`
- E2E kapsamı mevcut `test/full-game.test.js` içine eklenebilir.

Zorunlu test başlıkları:

1. 2/3/4 oyuncu başlatma ve tam ranking.
2. Sabit adım, seed tekrarı, sınır dışı/NaN input.
3. Çantanın boşta olması, alınması, taşıyanın yavaşlaması, düşmesi ve yeniden alınması.
4. Aynı anda çanta alımında deterministic tie-break.
5. Teslim alanında 1 saniyelik kesilebilir sayaç; alan dışına itilince sıfırlanması.
6. 1 saniyelik hamle cooldown ve tek basışta tek hamle.
7. Son çantanın tam olarak 3+2=5 puan vermesi ve yalnız bir kez çıkması.
8. Omuz hamlesinin puan vermemesi.
9. Eşitlik sıralaması ve maç bittikten sonra puan/girdi üretiminin kesilmesi.
10. Sunucu tarafında gizli bilgilerin TV'ye sızmaması.
11. Lead TV değişimi, stale match raporlarının reddi ve phone reconnect/slot devamlılığı.
12. Normal oyun sırası, sonuç ekranı, sonraki oyun ve lobby restart davranışının bozulmaması.

### 5.4 50 seeded bot maçı

En az 50 maçta 2, 3 ve 4 oyuncu sayılarının her biri için makul sayıda senaryo çalıştır. Raporla:

- oyuncu sayısı başına örnek sayısı
- oyuncu slotlarına göre kazanma oranı
- her oyuncunun teslim puanları
- çantanın kaç kez el değiştirdiği
- omuz hamlesi denemesi/başarısı
- ortalama, en kısa ve en uzun maç süresi
- son çantanın teslim edilme ve sonucu değiştirme oranı
- tie oranı

Bot stratejileri aynı rotayı ve aynı zamanlamayı kopyalamasın; en azından hedefe giden kısa/güvenli rota, çanta taşıma, savunma ve hamle kullanımı arasında farklı kararlar versin. Bot sonuçlarını gerçek insan testi gibi sunma.

## 6. Aşama 2 — yalnızca onaydan sonra 3B görsel oyun

**Aşama 1 raporunu sun ve burada dur. Kullanıcı "3B sahneye geç" demeden bu bölümü uygulama.**

Onay sonrası, `EVRAK_KAPISMASI_STORYBOARD.svg` dosyasını görsel referans alarak:

- `public/3d/` altında mevcut sahne bileşenlerini tekrar kullanan gerçek 3B ofis arena sahnesi oluştur.
- Sahne perspektifli/izometrik 3B olsun; 2B üstten çizim gibi görünmesin.
- Mevcut karakter tasarımlarını koru; karakter yüzlerini, rol nesnelerini ve oyuncu sembollerini okunaklı tut.
- Koridor, cam bölmeler, açık ofis masaları, hareketli bölme, çanta, aktif teslim alanı ve iki rotayı 3B geometriyle oluştur.
- Kamera 16:9 TV'de tüm oyuncuları tutmaya çalışsın. Aşırı üstten bakış, oyuncuları kapatan UI, sık kamera sarsıntısı ve yoğun parçacık kullanma.
- Çanta taşıma, alma, düşürme, omuz hamlesi, sendeleme, teslim başlangıcı, kesinti ve başarı durumları görünür olsun.
- Skor, kalan süre, aktif teslim alanı, çanta taşıyan oyuncu ve numara/sembol HUD'da belli olsun.
- Mobil input'un gerçek frame'leri TV'deki aynı pure logic simülasyonuna gitsin.
- Bağlantı kopması, yeni lead TV ve maç numarası davranışlarını gerçek tarayıcı akışında doğrula.
- Ekran görüntüsü al ve FPS/çizim çağrısı gibi ölçümleri gerçekten çalıştırmadan iddia etme.

## 7. Kalite, güvenlik ve kapsam

- Üçüncü taraf görsel/ses/model indirme veya kopyalama yok.
- Three.js vendor kodunu değiştirme.
- Yalnızca bu oyunla doğrudan ilgili dosyaları değiştir.
- Eski testleri silme, gevşetme veya sahte olaylarla başarıya çevirme.
- Hata saklama, test atlama veya bot testini görsel/insan testi gibi gösterme.
- `npm test` çalıştır; başarısızlık varsa nedenini düzeltmeden başarı bildirme.
- Tamamlanmayan aşama veya ölçülmeyen özellik için "hazır" deme.

## 8. Aşama 1 sonunda rapor

Şu biçimde rapor ver:

```text
EVRAK KAPIŞMASI — AŞAMA 1
İncelenen mevcut mimari:
Eklenen/değiştirilen dosyalar:
Kesinleştirilen kurallar:
Test sonucu (geçti/kaldı):
50 seeded bot maçı:
Bilinen riskler:
Gerçek telefon/insan testi:
3B sahne: Kullanıcı onayı bekliyor
```

Raporu verdikten sonra dur. 3B sahneye otomatik devam etme.
