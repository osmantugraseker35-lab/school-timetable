/** Yardım sekmesi: sırasıyla ne yapılır, sık yapılan işler nerede. */
export function Help() {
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
