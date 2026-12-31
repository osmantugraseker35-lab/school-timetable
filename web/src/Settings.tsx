import { rename, resize } from './edit.ts';
import { Field } from './Field.tsx';
import type { State, Store } from './store.ts';

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

/** Haftanın düzeni ve ortak kullanılan derslikler. */
export function SchoolSettings({ store, state }: { store: Store; state: State }) {
  const { okul: school } = state.doc;
  const week = (gunler: string[], saat: number, ogle: number | undefined) => store.edit((doc) => resize(doc, gunler, saat, ogle));

  const setRooms = (change: (rooms: typeof school.derslikler) => typeof school.derslikler) =>
    store.edit((doc) => ({ ...doc, okul: { ...doc.okul, derslikler: change(doc.okul.derslikler) } }));

  return (
    <section className="okul">
      <h2>Hafta</h2>
      <fieldset className="gunler">
        <legend>Ders yapılan günler</legend>
        {DAYS.map((day) => (
          <label key={day}>
            <input
              type="checkbox"
              checked={school.gunler.includes(day)}
              disabled={school.gunler.length === 1 && school.gunler.includes(day)}
              onChange={(event) => {
                const chosen = DAYS.filter((other) => (other === day ? event.target.checked : school.gunler.includes(other)));
                week(chosen, school.saat, school.ogle);
              }}
            />
            {day}
          </label>
        ))}
      </fieldset>
      <div className="sinirlar">
        <label>
          Günde kaç ders
          <Field
            inputMode="numeric"
            value={String(school.saat)}
            save={(text) => {
              const saat = Number(text);
              if (!Number.isInteger(saat) || saat < 1 || saat > 16) return '1 ile 16 arasında olmalı';
              week(school.gunler, saat, school.ogle && school.ogle < saat ? school.ogle : undefined);
            }}
          />
        </label>
        <label>
          Öğle arası
          <select value={school.ogle ?? ''} onChange={(event) => week(school.gunler, school.saat, Number(event.target.value) || undefined)}>
            <option value="">Yok</option>
            {Array.from({ length: school.saat - 1 }, (_, at) => (
              <option key={at} value={at + 1}>
                {at + 1}. dersten sonra
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="not">Blok dersler öğle arasını aşmaz.</p>

      <h2>Derslikler</h2>
      <p>Spor salonu ya da laboratuvar gibi aynı anda sınırlı sayıda ders yapılabilen yerler. Sınıfların kendi odasını yazmak gerekmez.</p>
      <div className="tablo-kap">
        <table className="tablo">
          <thead>
            <tr>
              <th scope="col">Derslik</th>
              <th scope="col">Aynı anda kaç ders</th>
              <th scope="col">Ders sayısı</th>
              <td />
            </tr>
          </thead>
          <tbody>
            {school.derslikler.map((room, id) => {
              const used = school.dersler.filter((course) => course.derslik === room.ad).length;
              return (
                <tr key={room.ad}>
                  <td>
                    <Field
                      aria-label="Derslik"
                      value={room.ad}
                      save={(ad) => {
                        if (!ad) return 'Ad boş olamaz';
                        if (school.derslikler.some((other) => other.ad === ad)) return `${ad} zaten var`;
                        store.edit((doc) => rename(doc, 'derslikler', room.ad, ad));
                      }}
                    />
                  </td>
                  <td>
                    <Field
                      aria-label="Aynı anda kaç ders"
                      inputMode="numeric"
                      size={4}
                      value={String(room.adet)}
                      save={(text) => {
                        const adet = Number(text);
                        if (!Number.isInteger(adet) || adet < 1 || adet > 99) return '1 ile 99 arasında olmalı';
                        setRooms((rooms) => rooms.with(id, { ...room, adet }));
                      }}
                    />
                  </td>
                  <td>{used}</td>
                  <td>
                    <button type="button" disabled={used > 0} title={used > 0 ? 'Önce derslerden kaldır' : undefined} onClick={() => setRooms((rooms) => rooms.filter((_, at) => at !== id))}>
                      Sil
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        onClick={() =>
          setRooms((rooms) => {
            let ad = 'Yeni derslik';
            for (let count = 2; rooms.some((room) => room.ad === ad); count++) ad = `Yeni derslik ${count}`;
            return [...rooms, { ad, adet: 1 }];
          })
        }
      >
        Derslik ekle
      </button>
    </section>
  );
}
