# School Timetable

Makes a school's weekly timetable in the browser.

**[Open in the browser](https://osmantugraseker35-lab.github.io/school-timetable/?lang=en)** · **[Download for Windows](https://github.com/osmantugraseker35-lab/school-timetable/releases/latest/download/school-timetable.exe)**

English · [Türkçe](#türkçe)

![School Timetable](docs/screenshot-en.webp)

Pick the type of school and the number of classes, and the lessons arrive with the weekly hours set by Turkey's Ministry of Education (MEB), shared evenly between teachers. The page makes the timetable, then you move any lesson by hand. The solver is written from scratch in Rust and runs in the page as WebAssembly; the school's data never leaves the computer. In Turkish the app is called çizelge.

The page opens in English. The "Türkçe" button next to the theme button switches the language, and the choice is remembered.

Putting a lesson in a taken period moves nothing else; the page says who clashes with whom. "Fix the timetable" rearranges the rest while moving as few lessons as possible.

- Ready-made weekly hours for primary, middle, imam hatip middle, Anatolian, science, social sciences, imam hatip, vocational, sports and fine arts schools. All of them can be changed, or paste a list from Excel.
- Bell times, periods per day, shared rooms. Times may run past midnight for evening schools.
- Hours a teacher can't come or would rather not, free days, weekly limits. Extra hours are shared with teachers of the same subject or handed over by hand.
- A lesson can be set to mornings, afternoons, the first and last day of the week, or periods you mark.
- One class's, teacher's or room's timetable downloads as PNG or prints. Several at once come as a zip.
- Duty rota. When a teacher is away, the uncovered lessons and who can take them.
- Timetables are saved by name, reopened from a list, or moved to another computer as a file.

When no timetable is possible, it names the rules that collide and what would be enough to change.

## For students

Choose "My timetable" on the first screen. Pick your school type and grade and the lessons arrive with their weekly hours; if your school has a timetable file, pick your class and import it.

- Pick a lesson and tap the boxes, or drag it. Two lessons in one period both stay, with a warning.
- Lessons, colours, weekly hours, periods per day, weekends, bell times and lunch are changed above the grid. Set the first lesson to 19:00 and all of them shift.
- A box can hold its own teacher, room and note for that period.
- Courses, study hall, sport and study time outside school, with suggestions for your free hours.
- A Today view with the current and next lesson and what to pack for tomorrow.
- Export as a phone wallpaper or landscape A4 PNG, print, or save to a file.
- What you type stays on your device and is not sent anywhere.

The button at the top switches between the light and dark theme.

## Download

For Windows: [school-timetable.exe](https://github.com/osmantugraseker35-lab/school-timetable/releases/latest/download/school-timetable.exe). Download and double-click; no installation, works offline. The file is unsigned, so Windows warns on first run: choose "More info", then "Run anyway". It needs Microsoft Edge WebView2, which Windows 11 includes. It checks GitHub for a new version at startup and updates itself.

Version 0.3.0 and earlier can't update themselves because they don't recognise the new file name; download it once by hand. Your saved timetables stay.

## Rules

Always kept:

- A teacher and a class are in one lesson at a time; a room holds only as many lessons as fit.
- A block lesson is not split and does not cross lunch. Blocks of the same lesson go on different days.
- A class has no free period between its lessons.
- The hours a teacher can't come, the free day they want each week, the maximum lessons per day.
- A locked block stays where it is.

Kept as low as possible: free periods between a teacher's lessons, days a teacher comes for a single lesson, lessons in unwanted hours, lessons outside their preferred hours. When an existing timetable is being fixed, also the number of blocks that move.

## How it solves

`cozucu/src/sat.rs` is a conflict-driven (CDCL) SAT solver. Besides clauses it handles sums of the form `Σ w·x ≤ limit` directly. A conclusion such as "this teacher's 24 hours don't fit in 23 free slots" takes exponential time with clauses and a single step with a sum.

Blocks of the same length are not told apart, otherwise the solver keeps trying the same timetable with the blocks in a different order. After the first timetable, each round unpicks part of the week (a few classes, a few days, the lessons of the teachers with the most flaws), holds the rest fixed and looks for something better. Now and then it also tries with nothing fixed; if that answers "there is none", the current timetable is proven best.

When no timetable comes out, it counts first: how many hours each class must have on which day, and how many hours the teachers present that day can give at most. This is a small flow problem for each hour of the week and set of days, and takes milliseconds in total. If counting shows nothing, rules are removed one at a time until a smallest set is left from which none can be dropped. In both cases, rules that produce a timetable when removed on their own are also tried and listed.

## Time

Lesson hours are taken from the Anatolian high school curriculum, with made-up teachers. All 40 hours of each class are full. Cost: free period 2, single-lesson day 1, unwanted hour 3 points. Time limit 12 seconds, on a computer with 12 threads.

| School | this solver (1 core) | OR-Tools CP-SAT (8 cores) |
|---|---|---|
| 12 classes, 27 teachers | 0 in 3.2 s | 135 in 12 s |
| 12 classes, another seed | 0 in 2.5 s | 98 in 12 s |
| 24 classes, 46 teachers | 38 in 12 s | 413 in 12 s |
| 24 classes, another seed | 72 in 12 s | no timetable in 12 s |

The CP-SAT model is a direct translation of the rules; a carefully tuned model would do better. The main point of the comparison is correctness: `karsilastir/karsilastir.py` rewrites the rules in Python and gives the same random school to both. On 103 of 131 problems that both answered definitively, whether a timetable exists and the lowest cost were identical.

With 40 classes and 75 teachers the first timetable is found in 0.3 seconds. After 25 seconds, teachers' weeks have 40 free periods in total, 2 single-lesson days and 27 unwanted hours.

## Command line

Needs Rust 1.98 or newer.

```
cargo install --git https://github.com/osmantugraseker35-lab/school-timetable cizelge-komut
```

```
cizelge solve okul.json -s 30 -o program.json    search for 30 seconds
cizelge solve okul.json --previous program.json  fix an existing timetable, moving little
cizelge check okul.json program.json             list the places that break a rule
cizelge sample 24 1 > okul.json                  make a 24-class school to try
```

The file from File > Download as a file in the page can be given here as the school, and the one written with `-o` opens in the page. See [ornekler/lise.json](ornekler/lise.json) for the format. The command line writes in English; `--lang tr` switches to Turkish.

## Limits

- All weeks are the same; there are no odd and even weeks.
- If a class splits into two groups at the same hour, write it as one lesson with two teachers: `Art/Music`, teacher `A + B`.
- Saved work lives in the browser. It is gone if browser data is cleared; download it as a file to back it up.
- In a very tight school it may find neither a timetable nor the reason. It says so.

## Development

```
cargo test
cd web && npm install && npm run wasm && npm run dev
uv run karsilastir/karsilastir.py rastgele 50
```

The tests try every placement in small schools and check the solver's answer, the best cost and that the reason given really is a smallest set. `TOHUM_BASI` tries other schools; CI starts from a different seed on each run.

MIT

---

# Türkçe

Okulun haftalık ders programını tarayıcıda yapar.

**[Tarayıcıda aç](https://osmantugraseker35-lab.github.io/school-timetable/?lang=tr)** · **[Windows için indir](https://github.com/osmantugraseker35-lab/school-timetable/releases/latest/download/school-timetable.exe)**

[English](#school-timetable) · Türkçe

![School Timetable, Türkçe arayüz](docs/screenshot-tr.webp)

Uygulamanın Türkçe adı çizelge.

Okulun haftalık ders programını tarayıcıda yapan sayfa. Okulun türünü ve şube sayılarını seçersin, dersler MEB'in haftalık saatleriyle gelir, öğretmenlere eşit dağılır. Programı sayfa yapar, sonra istediğin dersi elle taşırsın. Çözücüsü Rust ile sıfırdan yazıldı, sayfada WebAssembly olarak çalışır; okulun verisi bilgisayardan çıkmaz.

Sayfa İngilizce açılır. Tema düğmesinin yanındaki “Türkçe” düğmesiyle dil değişir, seçim hatırlanır.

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

0.3.0 ve daha eski sürümler yeni dosya adını tanımadığı için kendini güncelleyemez; bir kez elle indirmen gerekir. Kayıtların aynen kalır.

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
cargo install --git https://github.com/osmantugraseker35-lab/school-timetable cizelge-komut
```

```
cizelge coz okul.json -s 30 -o program.json    30 saniye arar
cizelge coz okul.json --onceki program.json    var olan programı az oynatarak düzeltir
cizelge denetle okul.json program.json         kurala uymayan yerleri yazar
cizelge ornek 24 1 > okul.json                 denemek için 24 sınıflık okul üretir
```

Sayfada Dosya > Dosya olarak indir ile inen dosya burada okul olarak verilebilir, `-o` ile yazılan da sayfada açılır. Biçimin örneği [ornekler/lise.json](ornekler/lise.json). Komut satırı İngilizce yazar, `--lang tr` ile Türkçeye geçer.

## Sınırları

- Haftalar birbirinin aynısıdır, tek ve çift hafta ayrımı yok.
- Bir sınıf aynı saatte iki gruba ayrılıyorsa bu iki öğretmenli tek ders olarak yazılır: `Görsel Sanatlar/Müzik`, öğretmeni `A + B`.
- Kayıtlar tarayıcıda durur. Tarayıcı verisi silinirse gider, yedek için dosya olarak indirmek gerekir.
- Çok sıkışık okulda ne program ne de neden bulunabilir. O zaman bunu da söyler.

## Geliştirme

```
cargo test
cd web && npm install && npm run wasm && npm run dev
uv run karsilastir/karsilastir.py rastgele 50
```

Testler küçük okullarda bütün yerleşimleri deneyip çözücünün yanıtını, en iyi maliyeti ve verilen nedenin gerçekten en küçük küme olduğunu denetler. `TOHUM_BASI` ile başka okullar denenir, CI her çalışmada farklı bir tohumdan başlar.

MIT
