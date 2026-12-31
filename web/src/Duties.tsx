import type { List } from './cikti.ts';
import { Field } from './Field.tsx';
import { t } from './dil.ts';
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
        <h2>{t('Önce öğretmenleri ekle')}</h2>
        <p>{t('Nöbet, öğretmenlerin hangi gün kaç dersi olduğuna bakılarak dağıtılır.')}</p>
        <a className="dugme ana" href="#okul">
          {t('Okulu kur')}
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
    baslik: t('Nöbet çizelgesi'),
    basliklar: [t('Yer'), ...school.gunler.map((day) => t(day))],
    enler: [4, ...school.gunler.map(() => 5)],
    satirlar: list.map((duty) => [duty.yer, ...school.gunler.map((_, day) => (duty.gunler[day] ?? []).join('\n'))]),
  });

  return (
    <section className="nobet">
      <div className="serit">
        <p className="durum">
          {list.length === 0
            ? t('Nöbet tutulan yerleri ekle: bahçe, koridor, kantin gibi.')
            : t('Haftada {0} nöbet var, {1} tanesi yazıldı. Nöbet, o gün dersi olan ama az olan öğretmene ve herkese eşit yazılır.', total, filled)}
        </p>
        <div className="eylem">
          {filled < total && (
            <button type="button" className="ana" onClick={() => store.edit(fillDuties)}>
              {t('Boş nöbetleri dağıt')}
            </button>
          )}
          {filled > 0 && (
            <>
              <button type="button" onClick={() => store.edit((old) => fillDuties({ ...old, okul: { ...old.okul, nobet: list.map((duty) => ({ ...duty, gunler: duty.gunler.map(() => []) })) } }))}>
                {t('Baştan dağıt')}
              </button>
              <button type="button" onClick={() => save(paper())}>
                {t('PNG indir')}
              </button>
              <button type="button" onClick={() => print(paper())}>
                {t('Yazdır')}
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
                <th scope="col">{t('Yer')}</th>
                <th scope="col">{t('Kaç kişi')}</th>
                {school.gunler.map((day) => (
                  <th key={day} scope="col">
                    {t(day)}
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
                      aria-label={t('Nöbet yeri')}
                      size={14}
                      value={duty.yer}
                      save={(yer) => {
                        if (!yer) return t('Ad boş olamaz');
                        if (list.some((other) => other.yer === yer)) return t('{0} zaten var', yer);
                        set((duties) => duties.with(at, { ...duty, yer }));
                      }}
                    />
                  </td>
                  <td>
                    <Stepper
                      label={t('{0}: kaç nöbetçi', duty.yer)}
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
                          <select key={seat} aria-label={t('{0}, {1}, {2}. nöbetçi', duty.yer, t(day), seat + 1)} value={own} onChange={(event) => choose(at, on, seat, event.target.value)}>
                            <option value="">{t('Boş')}</option>
                            {school.ogretmenler
                              .filter((teacher) => teacher.ad === own || (!teacher.nobetsiz && !list.some((other) => other.gunler[on]?.includes(teacher.ad))))
                              .map((teacher) => (
                                <option key={teacher.ad} value={teacher.ad}>
                                  {teacher.ad}
                                  {teacher.ad !== own && ` (${t('{0} ders', lessons.get(teacher.ad)![on]!)})`}
                                </option>
                              ))}
                          </select>
                        );
                      })}
                    </td>
                  ))}
                  <td>
                    <button type="button" aria-label={t('{0} nöbetini sil', duty.yer)} onClick={() => set((duties) => duties.toSpliced(at, 1))}>
                      {t('Sil')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="dugmeler">
        {(list.length === 0 ? [t('Bahçe'), t('Zemin kat'), t('1. kat'), t('2. kat'), t('Kantin')] : [t('Nöbet yeri')]).map((yer) => (
          <button key={yer} type="button" onClick={() => add(yer)}>
            {t('{0} ekle', yer)}
          </button>
        ))}
      </div>
      {filled > 0 && (
        <>
          <h2>{t('Kime kaç nöbet düştü')}</h2>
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
