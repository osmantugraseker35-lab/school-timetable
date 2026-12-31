import { dil } from './dil.ts';

/** Yardım sekmesi: sırasıyla ne yapılır, sık yapılan işler nerede. Düz yazı olduğu için sözlükte değil, burada iki dilde durur. */
export function Help() {
  return dil === 'en' ? <HelpEn /> : <HelpTr />;
}

function HelpTr() {
  return (
    <section className="yardim">
      <h2>Sırasıyla ne yapılır</h2>
      <ol>
        <li>
          <a href="#okul">Okul</a> sekmesinde okulun türünü seç, her düzeyde kaç şube olduğunu yaz. Dersler ve saatleri kendiliğinden gelir.
        </li>
        <li>
          Aynı sekmede günleri, zil saatlerini ve öğretmenlerin adlarını yaz. Hangi branşa kaç öğretmen gerektiği hazır çıkar.
        </li>
        <li>
          Gelemediği gün olan öğretmen varsa <a href="#ogretmenler">Öğretmenler</a> sekmesinde işaretle.
        </li>
        <li>Üstteki “Programı yap” düğmesine bas.</li>
        <li>
          <a href="#program">Program</a> sekmesinde “PNG al, yazdır” düğmesiyle istediğin sınıfın ya da öğretmenin programını al.
        </li>
      </ol>

      <h2>Sık yapılan işler</h2>
      <details>
        <summary>Bir dersi başka saate almak</summary>
        <p>
          Program sekmesinde derse tıkla, sonra gideceği saate tıkla. Farede tutup sürüklemek de olur. Yeşil çerçeveli saatler boştur. Dolu bir saate koyarsan öteki
          dersler yerinden oynamaz, kimin çakıştığını yazan bir uyarı çıkar. İstersen “Programı düzelt” ile gerisini düzelttirirsin.
        </p>
      </details>
      <details>
        <summary>Bir öğretmenin gelemediği günü işaretlemek</summary>
        <p>Öğretmenler sekmesinde öğretmeni seç, tablonun üstünden “Gelemediği saati işaretle” seçeneğini aç, sonra günün adına ya da tek tek saatlere tıkla.</p>
      </details>
      <details>
        <summary>Dersin haftalık saatini değiştirmek</summary>
        <p>Dersler sekmesinde kutuya yeni sayıyı yaz. Boş kutuya yazarsan o sınıfa ders eklenir, sayıyı silersen ders kalkar.</p>
      </details>
      <details>
        <summary>Dersi başka öğretmene vermek</summary>
        <p>Öğretmenin ya da sınıfın sayfasında dersin yanındaki “Başkasına ver” düğmesine bas. Dersin birkaç saatini de verebilirsin.</p>
      </details>
      <details>
        <summary>Bir öğretmenin saatini azaltmak</summary>
        <p>Öğretmenin sayfasında “Haftada en çok saat” kutusuna sayıyı yaz. Fazlası varsa çıkan düğme, dersleri aynı branştaki öğretmenlere dağıtır.</p>
      </details>
      <details>
        <summary>Öğretmen bugün gelmedi, derslerine kim girecek</summary>
        <p>Gelmeyen sekmesinde günü ve öğretmeni seç. Boş kalan dersler çıkar, her birine o saatte boş olan bir öğretmen yazılır. İstersen değiştirir, listeyi PNG olarak alırsın.</p>
      </details>
      <details>
        <summary>Matematik sabah, beden eğitimi cuma olsun</summary>
        <p>Dersler sekmesinde “Ders zamanı” görünümünü aç, dersin yanından seç. Dokunmadığın ders her saate konabilir.</p>
      </details>
      <details>
        <summary>Yanlış bir şey yaptım</summary>
        <p>Sağ üstteki “Geri al” son yaptığını geri alır. Defalarca basabilirsin.</p>
      </details>
      <details>
        <summary>Kaydetmek ve sonra açmak</summary>
        <p>
          Sağ üstteki “Kaydet” programı adıyla saklar, “Aç” kaydettiklerini listeler. İstediğin kadar program saklayabilirsin, örneğin iki dönem için ayrı ayrı. Kaydetmeden
          kapatırsan da son halin durur, sayfayı açınca kaldığın yerden sürer.
        </p>
      </details>
      <details>
        <summary>Başka bilgisayara taşımak, yedek almak</summary>
        <p>
          Dosya menüsünden “Dosya olarak indir” de. Öteki bilgisayarda aynı menüden “Bilgisayardaki dosyayı aç” ile açılır. Yazdıkların hiçbir yere gönderilmez, yalnızca senin
          bilgisayarında durur.
        </p>
      </details>
    </section>
  );
}

function HelpEn() {
  return (
    <section className="yardim">
      <h2>Step by step</h2>
      <ol>
        <li>
          On the <a href="#okul">School</a> tab, pick the type of school and enter how many classes each grade has. Lessons and weekly hours are filled in.
        </li>
        <li>On the same tab, set the days, bell times and teachers’ names. You’ll see how many teachers each subject needs.</li>
        <li>
          If a teacher can’t come on some day, mark it on the <a href="#ogretmenler">Teachers</a> tab.
        </li>
        <li>Press “Make timetable” at the top.</li>
        <li>
          On the <a href="#program">Timetable</a> tab, use “PNG and print” to get any class’s or teacher’s timetable.
        </li>
      </ol>

      <h2>Common tasks</h2>
      <details>
        <summary>Move a lesson to another period</summary>
        <p>
          On the Timetable tab, click the lesson, then the period you want. Dragging with a mouse works too. Periods with a green outline are free. If you drop it on a
          taken period, the other lessons stay where they are and a warning says who clashes. “Fix the timetable” can rearrange the rest.
        </p>
      </details>
      <details>
        <summary>Mark a day a teacher can’t come</summary>
        <p>On the Teachers tab, choose the teacher, pick “Marks unavailable periods” above the grid, then click a day name or single periods.</p>
      </details>
      <details>
        <summary>Change a lesson’s weekly hours</summary>
        <p>On the Lessons tab, type the new number in the box. Typing in an empty box adds the lesson to that class; clearing it removes the lesson.</p>
      </details>
      <details>
        <summary>Give a lesson to another teacher</summary>
        <p>On the teacher’s or class’s page, press “Reassign” next to the lesson. You can also hand over just some of its hours.</p>
      </details>
      <details>
        <summary>Reduce a teacher’s hours</summary>
        <p>On the teacher’s page, fill in “Max hours a week”. If they have more, a button appears that shares the extra lessons with teachers of the same subject.</p>
      </details>
      <details>
        <summary>A teacher is away today: who takes their classes?</summary>
        <p>On the Absences tab, pick the day and the teacher. The uncovered lessons are listed, each with a teacher who is free then. Change them if you like and save the list as a PNG.</p>
      </details>
      <details>
        <summary>Maths in the morning, PE on Friday</summary>
        <p>On the Lessons tab, open the “Lesson times” view and choose next to each lesson. Lessons you leave alone can go anywhere.</p>
      </details>
      <details>
        <summary>I made a mistake</summary>
        <p>“Undo” at the top right takes back your last change. You can press it again and again.</p>
      </details>
      <details>
        <summary>Save and open later</summary>
        <p>
          “Save” at the top right keeps the timetable under a name, and “Open” lists what you saved. You can keep as many as you like, for example one per term. If you close
          without saving, your latest work is still there when you come back.
        </p>
      </details>
      <details>
        <summary>Move to another computer or keep a backup</summary>
        <p>
          Choose “Download as a file” in the File menu. On the other computer, open it with “Open a file from this computer” in the same menu. Nothing you type is sent
          anywhere; it stays on your computer.
        </p>
      </details>
    </section>
  );
}
