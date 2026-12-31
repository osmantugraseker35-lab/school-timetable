# çizelge

Okulun haftalık ders programını çıkaran araç. Dersleri Excel'den yapıştırırsın, programı tarayıcı çıkarır, öğretmenlerin boş saatlerini azaltır. Program çıkmıyorsa hangi kuralların birbirine takıldığını söyler. Çözücüsü Rust ile sıfırdan yazıldı, sayfada WebAssembly olarak çalışır; okulun verisi bilgisayardan çıkmaz.

**[Tarayıcıda dene](https://osmantugraseker35-lab.github.io/cizelge/)**

![Çarşaf liste](docs/carsaf.png)

Bir dersi elle başka saate taşıyınca, dolu bile olsa oraya kilitlenir ve gerisi olabildiğince az oynatılarak düzeltilir. Yukarıda sarı olanlar bunun için yer değiştiren bloklar.

![Program çıkmayınca](docs/neden.png)

## Kurallar

Uyulması zorunlu olanlar:

- Öğretmen ve sınıf aynı anda tek derstedir, derslikte sığdığı kadar ders olur.
- Blok ders bölünmez, öğle arasını aşmaz. Aynı dersin blokları ayrı günlere konur.
- Sınıfın dersleri arasında boş saat kalmaz.
- Öğretmenin gelemediği saatler, haftada istediği boş gün, günde en çok ders sayısı.
- Kilitlenen blok yerinde kalır.

Azaltılmaya çalışılanlar: öğretmenin iki dersi arasındaki boş saatler, tek ders için geldiği günler, istemediği saate konan dersler. Var olan program düzeltilirken bir de yeri değişen bloklar.

## Nasıl çözüyor

`cozucu/src/sat.rs` çakışmalardan öğrenen bir SAT çözücü (CDCL). Yan tümcelerin yanında `Σ w·x ≤ sınır` biçimindeki toplamları da doğrudan bilir. "Bu öğretmenin 24 saati 23 boş yere sığmaz" gibi bir sonuç yan tümcelerle üstel sürer, toplamla tek adımdır.

Aynı boydaki bloklar birbirinden ayırt edilmez, yoksa çözücü aynı programı blokların sırasını değiştirerek tekrar tekrar dener. İlk program bulunduktan sonra her turda haftanın bir parçası sökülür (birkaç sınıf, birkaç gün, kusuru çok öğretmenlerin dersleri), kalanı sabit tutulup daha iyisi aranır. Arada hiçbir şey sabitlenmeden de denenir; ondan "yok" yanıtı gelirse eldeki programın en iyi olduğu kanıtlanmış olur.

Program çıkmadığında önce sayılır: hangi sınıf hangi gün kaç saat ders görmek zorunda, o gün gelen öğretmenler en çok kaç saat verebiliyor. Bu, haftanın her saati ve gün kümesi için küçük bir akış problemidir, toplamı milisaniyeler sürer. Sayarak görünmüyorsa kurallar tek tek çıkarılıp hiçbiri atılamayan en küçük küme bulunur. İki durumda da tek başına kalkınca programı çıkaran kurallar ayrıca denenip listelenir.

## Süre

Ders saatleri Anadolu lisesi çizelgesine benzeyen uydurma okullarda, sınıfların 40 saati de dolu. Maliyet: boş saat 2, tek derslik gün 1, istenmeyen saat 3 puan. Süre sınırı 12 saniye, 12 iş parçacıklı bir bilgisayarda.

| Okul | çizelge (1 çekirdek) | OR-Tools CP-SAT (8 çekirdek) |
|---|---|---|
| 12 sınıf, 25 öğretmen | 0,5 sn'de 0 | 12 sn'de 80 |
| 12 sınıf, başka tohum | 0,7 sn'de 0 | 12 sn'de 98 |
| 24 sınıf, 42 öğretmen | 7,5 sn'de 0 | 12 sn'de 346 |
| 24 sınıf, başka tohum | 12 sn'de 1 | 12 sn'de 376 |

CP-SAT modeli kuralların düz çevirisidir, uğraşılmış bir model bundan iyi sonuç verir. Karşılaştırmanın asıl amacı yanıtların doğruluğu: `karsilastir/karsilastir.py` kuralları Python'da baştan yazar, aynı rastgele okulu ikisine de çözdürür. 131 problemin ikisinin de kesin yanıtladığı 103'ünde program olup olmadığı ve en düşük maliyet birebir aynı çıktı.

40 sınıfta ilk program 0,3 saniyede bulunuyor, 25 saniye sonunda 2 tek derslik gün ve 6 istenmeyen saat kalıyordu.

## Komut satırı

Rust 1.98 ya da yenisi gerekir.

```
cargo install --git https://github.com/osmantugraseker35-lab/cizelge cizelge-komut
```

```
cizelge coz okul.json -s 30 -o program.json    30 saniye arar
cizelge coz okul.json --onceki program.json    var olan programı az oynatarak düzeltir
cizelge denetle okul.json program.json         kurala uymayan yerleri yazar
cizelge ornek 24 1 > okul.json                 denemek için 24 sınıflık okul üretir
```

Sayfada Dosya > Kaydet ile inen dosya burada okul olarak verilebilir, `-o` ile yazılan da sayfada açılır. Biçimin örneği [ornekler/lise.json](ornekler/lise.json).

## Sınırları

- Haftalar birbirinin aynısıdır, tek ve çift hafta ayrımı yok.
- Bir sınıfın ikiye bölünüp aynı saatte iki ayrı ders gördüğü durum (seçmeli grupları) doğrudan yazılamaz.
- Çok sıkışık okulda ne program ne de neden bulunabilir. O zaman bunu da söyler.

## Geliştirme

```
cargo test
cd web && npm install && npm run wasm && npm run dev
uv run karsilastir/karsilastir.py rastgele 50
```

Testler küçük okullarda bütün yerleşimleri deneyip çözücünün yanıtını, en iyi maliyeti ve verilen nedenin gerçekten en küçük küme olduğunu denetler. `TOHUM_BASI` ile başka okullar denenir, CI her çalışmada farklı bir tohumdan başlar.

MIT
