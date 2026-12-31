import type { List } from './cikti.ts';
import { Field } from './Field.tsx';
import { dutyCounts, fillDuties, lessonsPerDay } from './nobet.ts';
import { Stepper } from './Stepper.tsx';
import type { State, Store } from './store.ts';
import type { Duty } from './types.ts';

/** Nöbet çizelgesi: yerler satır, günler sütun. */
export function Duties({ store, state, save, print }: { store: Store; state: State; save: (list: List) => void; print: (list: List) => void }) {
  const { doc } = state;
  const { okul: school } = doc;
  const list = school.nobet ?? [];
  const lessons = lessonsPerDay(doc);
  const counts = dutyCounts(school);
  const set = (change: (duties: Duty[]) => Duty[]) => store.edit((old) => ({ ...old, okul: { ...old.okul, nobet: change(old.okul.nobet ?? []) } }));
  const add = (yer: string) => {
    let ad = yer;
    for (let count = 2; list.some((duty) => duty.yer === ad); count++) ad = `${yer} ${count}`;
    set((duties) => [...duties, { yer: ad, kisi: 1, gunler: school.gunler.map(() => []) }]);
  };

  if (school.ogretmenler.length === 0) {
    return (
      <section className="bos">
        <h2>Önce öğretmenleri ekle</h2>
        <p>Nöbet, öğretmenlerin hangi gün kaç dersi olduğuna bakılarak dağıtılır.</p>
        <a className="dugme ana" href="#okul">
          Okulu kur
        </a>
      </section>
    );
  }

  const name = (at: number, day: number, seat: number) => list[at]!.gunler[day]?.[seat] ?? '';
  const choose = (at: number, day: number, seat: number, ad: string) =>
    set((duties) =>
      duties.with(at, {
        ...duties[at]!,
        gunler: school.gunler.map((_, other) => {
          const names = duties[at]!.gunler[other] ?? [];
          if (other !== day) return names;
          return ad ? [...names.slice(0, seat), ad, ...names.slice(seat + 1)] : names.toSpliced(seat, 1);
        }),
      }),
    );
  const total = list.reduce((sum, duty) => sum + duty.kisi, 0) * school.gunler.length;
  const filled = list.flatMap((duty) => duty.gunler.flat()).length;
  const paper = (): List => ({
    okul: school.ad,
    baslik: 'Nöbet çizelgesi',
    basliklar: ['Yer', ...school.gunler],
    enler: [4, ...school.gunler.map(() => 5)],
    satirlar: list.map((duty) => [duty.yer, ...school.gunler.map((_, day) => (duty.gunler[day] ?? []).join('\n'))]),
  });

  return (
    <section className="nobet">
      <div className="serit">
        <p className="durum">
          {list.length === 0
            ? 'Nöbet tutulan yerleri ekle: bahçe, koridor, kantin gibi.'
            : `Haftada ${total} nöbet var, ${filled} tanesi yazıldı. Nöbet, o gün dersi olan ama az olan öğretmene ve herkese eşit yazılır.`}
        </p>
        <div className="eylem">
          {filled < total && (
            <button type="button" className="ana" onClick={() => store.edit(fillDuties)}>
              Boş nöbetleri dağıt
            </button>
          )}
          {filled > 0 && (
            <>
              <button type="button" onClick={() => store.edit((old) => fillDuties({ ...old, okul: { ...old.okul, nobet: list.map((duty) => ({ ...duty, gunler: duty.gunler.map(() => []) })) } }))}>
                Baştan dağıt
              </button>
              <button type="button" onClick={() => save(paper())}>
                PNG indir
              </button>
              <button type="button" onClick={() => print(paper())}>
                Yazdır
              </button>
            </>
          )}
        </div>
      </div>
      {list.length > 0 && (
        <div className="tablo-kap">
          <table className="tablo nobetler">
            <thead>
              <tr>
                <th scope="col">Yer</th>
                <th scope="col">Kaç kişi</th>
                {school.gunler.map((day) => (
                  <th key={day} scope="col">
                    {day}
                  </th>
                ))}
                <td />
              </tr>
            </thead>
            <tbody>
              {list.map((duty, at) => (
                <tr key={duty.yer}>
                  <td>
                    <Field
                      aria-label="Nöbet yeri"
                      size={14}
                      value={duty.yer}
                      save={(yer) => {
                        if (!yer) return 'Ad boş olamaz';
                        if (list.some((other) => other.yer === yer)) return `${yer} zaten var`;
                        set((duties) => duties.with(at, { ...duty, yer }));
                      }}
                    />
                  </td>
                  <td>
                    <Stepper
                      label={`${duty.yer}: kaç nöbetçi`}
                      value={duty.kisi}
                      min={1}
                      max={9}
                      change={(kisi) => set((duties) => duties.with(at, { ...duty, kisi, gunler: duty.gunler.map((names) => names.slice(0, kisi)) }))}
                    />
                  </td>
                  {school.gunler.map((day, on) => (
                    <td key={day}>
                      {Array.from({ length: duty.kisi }, (_, seat) => {
                        const own = name(at, on, seat);
                        return (
                          <select key={seat} aria-label={`${duty.yer}, ${day}, ${seat + 1}. nöbetçi`} value={own} onChange={(event) => choose(at, on, seat, event.target.value)}>
                            <option value="">Boş</option>
                            {school.ogretmenler
                              .filter((teacher) => teacher.ad === own || (!teacher.nobetsiz && !list.some((other) => other.gunler[on]?.includes(teacher.ad))))
                              .map((teacher) => (
                                <option key={teacher.ad} value={teacher.ad}>
                                  {teacher.ad}
                                  {teacher.ad !== own && ` (${lessons.get(teacher.ad)![on]} ders)`}
                                </option>
                              ))}
                          </select>
                        );
                      })}
                    </td>
                  ))}
                  <td>
                    <button type="button" aria-label={`${duty.yer} nöbetini sil`} onClick={() => set((duties) => duties.toSpliced(at, 1))}>
                      Sil
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="dugmeler">
        {(list.length === 0 ? ['Bahçe', 'Zemin kat', '1. kat', '2. kat', 'Kantin'] : ['Nöbet yeri']).map((yer) => (
          <button key={yer} type="button" onClick={() => add(yer)}>
            {yer} ekle
          </button>
        ))}
      </div>
      {filled > 0 && (
        <>
          <h2>Kime kaç nöbet düştü</h2>
          <ul className="sayimlar">
            {[...counts]
              .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr'))
              .map(([ad, count]) => (
                <li key={ad}>
                  <a href={`#ogretmenler/${school.ogretmenler.findIndex((teacher) => teacher.ad === ad)}`}>{ad}</a>: {count}
                </li>
              ))}
          </ul>
        </>
      )}
    </section>
  );
}
