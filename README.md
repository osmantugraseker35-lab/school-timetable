# çizelge

Okulun haftalık ders programını tarayıcıda yapan sayfa. Okulun türünü ve şube sayılarını seçersin, dersler MEB'in haftalık saatleriyle gelir, öğretmenlere eşit dağılır. Programı sayfa yapar, sonra istediğin dersi elle taşırsın. Çözücüsü Rust ile sıfırdan yazıldı, sayfada WebAssembly olarak çalışır; okulun verisi bilgisayardan çıkmaz.

*[English summary below](#english)*

**[Tarayıcıda dene](https://osmantugraseker35-lab.github.io/school-timetable/)**

![Program sekmesi](docs/carsaf.png)

Dolu bir saate ders koyunca ötekiler yerinden oynamaz, kimin kiminle çakıştığı yazar. "Programı düzelt" istenirse gerisini olabildiğince az dersin yerini değiştirerek uydurur.

<img src="docs/sinif.png" width="420" alt="Bir sınıfın indirilen programı">

- İlkokul, ortaokul, imam hatip ortaokulu, Anadolu, fen, sosyal bilimler, imam hatip, meslek, spor ve güzel sanatlar liseleri için hazır ders saatleri. Hepsi değiştirilebilir, Excel listesi de yapıştırılabilir.
- Zil saatleri, gün gün ders sayısı, ortak derslikler. Akşam okulu için saatler gece yarısını geçebilir.
- Öğretmenin gelemediği ve istemediği saatler, boş günü, haftalık sınırı. Fazla saatler aynı branştakilere dağıtılır ya da elle devredilir.
- Bir ders için "sabah", "öğleden sonra", "haftanın ilk ve son günü" ya da elle işaretlenen saatler.
- Tek bir sınıfın, öğretmenin ya da dersliğin programı PNG olarak iner veya yazdırılır. Birkaçı seçilirse zip olur.
- Nöbet çizelgesi. Öğretmen gelmediğinde boş kalan dersler ve o saatte kimin girebileceği.
- Programlar adıyla kaydedilir, listeden açılır, dosya olarak başka bilgisayara taşınır.

Program çıkmıyorsa hangi kuralların birbirine takıldığını ve neyi değiştirmenin yettiğini söyler:

![Program çıkmayınca](docs/neden.png)

## Öğrenciler için

Açılışta "Kendi programım"ı seç. Okul türünü ve sınıfını seçince dersler haftalık saatleriyle gelir, okulun program dosyası varsa sınıfını seçip doğrudan alırsın.

![Öğrencinin haftası](docs/ogrenci.png)

- Dersi seçip kutulara dokunursun ya da sürüklersin. Aynı saate iki ders yazılırsa hiçbiri oynamaz, uyarı çıkar.
- Ders, renk, haftalık saat, günlük ders sayısı, cumartesi ve pazar, zil saatleri, öğle arası tablonun üstünde değişir. İlk dersi 19:00 yazarsan hepsi kayar.
- Bir kutuya o saate özel öğretmen, derslik ve not yazılır.
- Okul dışında kurs, etüt, spor ve çalışma saatleri yazılır. İstersen boş saatlerine çalışma önerir.
- Bugün görünümünde şimdiki ve sıradaki ders, yarın için çantaya konacaklar.
- Telefon duvar kâğıdı ya da yatay A4 olarak PNG, yazdırma, dosyaya kaydetme.
- Yazdıkların yalnızca cihazında durur, hiçbir yere gönderilmez.

Üstteki düğmeyle açık ya da koyu tema seçilir.

## İndir

Windows için [school-timetable.exe](https://github.com/osmantugraseker35-lab/school-timetable/releases/latest/download/school-timetable.exe): indirip çift tıkla, kurulum istemez, internetsiz çalışır. Dosya imzalı olmadığı için Windows ilk açılışta uyarır; "Ek bilgi", sonra "Yine de çalıştır" de. Microsoft Edge WebView2 gerekir, Windows 11'de hazır gelir. Program her açılışta yeni sürüm var mı diye GitHub'a bakar ve kendini günceller.

## Kurallar

Uyulması zorunlu olanlar:

- Öğretmen ve sınıf aynı anda tek derstedir, derslikte sığdığı kadar ders olur.
- Blok ders bölünmez, öğle arasını aşmaz. Aynı dersin blokları ayrı günlere konur.
- Sınıfın dersleri arasında boş saat kalmaz.
- Öğretmenin gelemediği saatler, haftada istediği boş gün, günde en çok ders sayısı.
- Kilitlenen blok yerinde kalır.

Azaltılmaya çalışılanlar: öğretmenin iki dersi arasındaki boş saatler, tek ders için geldiği günler, istemediği saate konan dersler, istenen saatlerin dışına düşen dersler. Var olan program düzeltilirken bir de yeri değişen bloklar.

## Nasıl çözüyor

`cozucu/src/sat.rs` çakışmalardan öğrenen bir SAT çözücü (CDCL). Yan tümcelerin yanında `Σ w·x ≤ sınır` biçimindeki toplamları da doğrudan bilir. "Bu öğretmenin 24 saati 23 boş yere sığmaz" gibi bir sonuç yan tümcelerle üstel sürer, toplamla tek adımdır.

Aynı boydaki bloklar birbirinden ayırt edilmez, yoksa çözücü aynı programı blokların sırasını değiştirerek tekrar tekrar dener. İlk program bulunduktan sonra her turda haftanın bir parçası sökülür (birkaç sınıf, birkaç gün, kusuru çok öğretmenlerin dersleri), kalanı sabit tutulup daha iyisi aranır. Arada hiçbir şey sabitlenmeden de denenir; ondan "yok" yanıtı gelirse eldeki programın en iyi olduğu kanıtlanmış olur.

Program çıkmadığında önce sayılır: hangi sınıf hangi gün kaç saat ders görmek zorunda, o gün gelen öğretmenler en çok kaç saat verebiliyor. Bu, haftanın her saati ve gün kümesi için küçük bir akış problemidir, toplamı milisaniyeler sürer. Sayarak görünmüyorsa kurallar tek tek çıkarılıp hiçbiri atılamayan en küçük küme bulunur. İki durumda da tek başına kalkınca programı çıkaran kurallar ayrıca denenip listelenir.

## Süre

Ders saatleri Anadolu lisesi çizelgesinden alınan, öğretmenleri uydurma okullarda. Sınıfların 40 saati de dolu. Maliyet: boş saat 2, tek derslik gün 1, istenmeyen saat 3 puan. Süre sınırı 12 saniye, 12 iş parçacıklı bir bilgisayarda.

| Okul | çizelge (1 çekirdek) | OR-Tools CP-SAT (8 çekirdek) |
|---|---|---|
| 12 sınıf, 27 öğretmen | 3,2 sn'de 0 | 12 sn'de 135 |
| 12 sınıf, başka tohum | 2,5 sn'de 0 | 12 sn'de 98 |
| 24 sınıf, 46 öğretmen | 12 sn'de 38 | 12 sn'de 413 |
| 24 sınıf, başka tohum | 12 sn'de 72 | 12 sn'de program yok |

CP-SAT modeli kuralların düz çevirisidir, uğraşılmış bir model bundan iyi sonuç verir. Karşılaştırmanın asıl amacı yanıtların doğruluğu: `karsilastir/karsilastir.py` kuralları Python'da baştan yazar, aynı rastgele okulu ikisine de çözdürür. 131 problemin ikisinin de kesin yanıtladığı 103'ünde program olup olmadığı ve en düşük maliyet birebir aynı çıktı.

40 sınıf ve 75 öğretmende ilk program 0,3 saniyede bulunuyor. 25 saniye sonunda öğretmenlerin haftasında toplam 40 boş saat, 2 tek derslik gün, 27 istenmeyen saat kalıyor.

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

Sayfada Dosya > Dosya olarak indir ile inen dosya burada okul olarak verilebilir, `-o` ile yazılan da sayfada açılır. Biçimin örneği [ornekler/lise.json](ornekler/lise.json).

## Sınırları

- Haftalar birbirinin aynısıdır, tek ve çift hafta ayrımı yok.
- Bir sınıf aynı saatte iki gruba ayrılıyorsa bu iki öğretmenli tek ders olarak yazılır: `Görsel Sanatlar/Müzik`, öğretmeni `A + B`.
- Kayıtlar tarayıcıda durur. Tarayıcı verisi silinirse gider, yedek için dosya olarak indirmek gerekir.
- Çok sıkışık okulda ne program ne de neden bulunabilir. O zaman bunu da söyler.

## English

Windows: [download school-timetable.exe](https://github.com/osmantugraseker35-lab/school-timetable/releases/latest/download/school-timetable.exe). No installer, works offline, needs WebView2. The file is unsigned, so Windows warns on first run. It checks GitHub for a new version at startup and updates itself.

A free school timetable generator that runs in the browser. Pick the kind of school and the number of classes, let it build the timetable, then move lessons by hand. If no timetable exists it names the rules that clash. The SAT solver is written from scratch in Rust and compiled to WebAssembly; its answers are checked against OR-Tools.

Students can pick "Kendi programım" (my own timetable): choose a grade or import a class from the school's file, place lessons, add after-school hours, and export a phone wallpaper or A4 PNG. There is a light and dark theme button.

## Geliştirme

```
cargo test
cd web && npm install && npm run wasm && npm run dev
uv run karsilastir/karsilastir.py rastgele 50
```

Testler küçük okullarda bütün yerleşimleri deneyip çözücünün yanıtını, en iyi maliyeti ve verilen nedenin gerçekten en küçük küme olduğunu denetler. `TOHUM_BASI` ile başka okullar denenir, CI her çalışmada farklı bir tohumdan başlar.

MIT
