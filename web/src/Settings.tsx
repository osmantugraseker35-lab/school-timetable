import { useState } from 'react';

import { t } from './dil.ts';
import { courseHours, dayCounts, rename, resize, setDays } from './edit.ts';
import { Field } from './Field.tsx';
import { gradeName, KINDS } from './mufredat.ts';
import { DayCounts } from './People.tsx';
import { addSection, removeSection, type Section, sections } from './setup.ts';
import { balance, branchList, fillStaff, needed, setStaff } from './share.ts';
import { Stepper } from './Stepper.tsx';
import type { State, Store } from './store.ts';
import type { Bell, School } from './types.ts';
import { clock, minutes, type Rhythm, rhythm, ring, setBell, shiftBells, timeWarnings, usual } from './zil.ts';

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

interface Props {
  store: Store;
  state: State;
}

/** Okulun kuruluşu: sınıflar, öğretmenler, günler ve saatler, derslikler. */
export function SchoolSettings({ store, state }: Props) {
  return (
    <section className="okul">
      <Names store={store} school={state.doc.okul} />
      <Classes store={store} state={state} />
      <Week store={store} state={state} />
      <Teachers store={store} state={state} />
      <Rooms store={store} state={state} />
    </section>
  );
}

/** Okulun ve müdürün adı. Çıktı penceresinde de bu iki kutu var. */
export function Names({ store, school }: { store: Store; school: School }) {
  const field = (key: 'ad' | 'mudur', label: string, placeholder: string) => (
    <label className="genis">
      {label}
      <Field value={school[key] ?? ''} placeholder={placeholder} save={(text) => store.edit((doc) => ({ ...doc, okul: { ...doc.okul, [key]: text || undefined } }))} />
    </label>
  );
  return (
    <div className="sinirlar okul-adi">
      {field('ad', t('Okulun adı'), t('Çıktıların başında yazar'))}
      {field('mudur', t('Müdürün adı'), t('İmza yerinde yazar'))}
    </div>
  );
}

function Classes({ store, state }: Props) {
  const { okul: school } = state.doc;
  const [added, setAdded] = useState<string[]>([]);
  const groups = sections(school);
  const used = new Set([...groups.map((group) => group.tur), ...added]);
  const kinds = [...Object.keys(KINDS).filter((key) => used.has(key)), ...(used.has(undefined) ? [undefined] : [])];
  const missing = Object.entries(KINDS).filter(([key]) => !kinds.includes(key));

  const rows = (tur: string | undefined): Section[] => {
    const own = groups.filter((group) => group.tur === tur);
    if (!tur) return own;
    const grades = [...new Set([...KINDS[tur]!.duzeyler, ...own.flatMap((group) => group.duzey ?? [])])];
    return [...grades.map((duzey) => own.find((group) => group.duzey === duzey) ?? { tur, duzey, siniflar: [] }), ...own.filter((group) => group.duzey === null)];
  };
  const hours = (names: string[]) => school.dersler.reduce((sum, course) => sum + (course.siniflar.includes(names[0]!) ? courseHours(course) : 0), 0);

  return (
    <>
      <h2>{t('1. Sınıflar')}</h2>
      {kinds.length === 0 && <p>{t('Okulun türünü seç, sonra her düzeyde kaç şube olduğunu yaz. Dersler ve saatleri MEB çizelgesinden hazır gelir, hepsini sonradan değiştirebilirsin.')}</p>}
      {kinds.map((tur) => {
        const kind = tur ? KINDS[tur] : undefined;
        return (
          <div key={tur ?? ''} className="tur">
            <h3>{kind ? t(kind.ad) : t('Okul türü seçilmemiş sınıflar')}</h3>
            <div className="subeler">
              {rows(tur).map((group) => (
                <div key={String(group.duzey)}>
                  <span>{group.duzey === null ? t('Öteki') : gradeName(group.duzey)}</span>
                  <Stepper
                    label={t('{0} şube sayısı', `${kind ? t(kind.ad) : ''} ${group.duzey === null ? t('Öteki') : gradeName(group.duzey)}`)}
                    value={group.siniflar.length}
                    max={26}
                    change={(count) =>
                      store.edit((doc) => {
                        let next = doc;
                        for (let at = group.siniflar.length; at < count && group.duzey !== null; at++) next = addSection(next, tur, group.duzey);
                        for (let at = group.siniflar.length; at > count; at--) {
                          next = removeSection(next, sections(next.okul).find((other) => other.tur === tur && other.duzey === group.duzey)!);
                        }
                        return next;
                      })
                    }
                  />
                  <span className="soluk">{group.siniflar.length > 0 ? t('{0}: {1} saat', group.siniflar.join(', '), hours(group.siniflar)) : t('şube yok')}</span>
                </div>
              ))}
            </div>
            {kind && (
              <p className="not">
                {t('Ders saatleri: Talim ve Terbiye Kurulu, {0}.', t(kind.karar))} {kind.not && t(kind.not)}
              </p>
            )}
          </div>
        );
      })}
      {missing.length > 0 && (
        <label className="satir">
          {kinds.length === 0 ? t('Okul türü') : t('Başka okul türü ekle')}
          <select value="" onChange={(event) => setAdded([...added, event.target.value])}>
            <option value="" disabled>
              {t('Seç')}
            </option>
            {missing.map(([key, { ad }]) => (
              <option key={key} value={key}>
                {t(ad)}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

function Teachers({ store, state }: Props) {
  const { okul: school } = state.doc;
  const list = branchList(school);
  if (list.length === 0) return null;
  const open = school.dersler.reduce((sum, course) => sum + (course.ogretmenler.length === 0 ? courseHours(course) : 0), 0);
  return (
    <>
      <h2>{t('3. Öğretmenler')}</h2>
      <p>{t('Her branşta kaç öğretmen olduğunu ayarla, adlarını kutulara yaz. Dersler aralarında kendiliğinden bölüşülür.')}</p>
      <div className="dugmeler">
        {open > 0 && (
          <button type="button" className="ana" onClick={() => store.edit(fillStaff)}>
            {t('Gereken öğretmenleri ekle')}
          </button>
        )}
        {school.ogretmenler.length > 0 && (
          <button type="button" onClick={() => store.edit((doc) => balance(doc).doc)}>
            {t('Saatleri eşit dağıt')}
          </button>
        )}
      </div>
      <div className="tablo-kap">
        <table className="tablo branslar">
          <thead>
            <tr>
              <th scope="col">{t('Branş')}</th>
              <th scope="col">{t('Kaç öğretmen')}</th>
              <th scope="col">{t('Adları ve haftalık saatleri')}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((branch) => (
              <tr key={branch.ad}>
                <td>
                  {branch.ad}
                  <br />
                  <span className="soluk">{t('{0} saat ders', branch.saat)}</span>
                </td>
                <td>
                  <Stepper
                    label={t('{0} öğretmen sayısı', branch.ad)}
                    value={branch.ogretmenler.length}
                    max={60}
                    change={(count) => store.edit((doc) => setStaff(doc, branch.ad, count))}
                  />
                  {branch.bos > 0 && <p className="hata">{t('{0} saat boşta', branch.bos)}</p>}
                  {branch.ogretmenler.length < needed(school, branch) && (branch.bos > 0 || branch.ogretmenler.some((member) => member.yuk > member.sinir)) && <p className="hata">{t('en az {0} gerekir', needed(school, branch))}</p>}
                </td>
                <td>
                  <ul className="ad-kutulari">
                    {branch.ogretmenler.map((member) => (
                      <li key={member.ad}>
                        <TeacherName store={store} school={school} ad={member.ad} />
                        <span className={member.yuk > member.sinir ? 'hata' : 'soluk'}>{t('{0} saat', member.yuk)}</span>
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Adı yazılmamış öğretmende kutu boş durur, geçici adı silik yazar. */
function TeacherName({ store, school, ad }: { store: Store; school: School; ad: string }) {
  const nameless = /(öğretmeni|teacher) \d+$/.test(ad);
  return (
    <Field
      aria-label={t('{0}: adı', ad)}
      value={nameless ? '' : ad}
      placeholder={nameless ? t('Adını yaz') : undefined}
      save={(next) => {
        if (!next) return nameless ? undefined : t('Ad boş olamaz');
        if (school.ogretmenler.some((other) => other.ad === next)) return t('{0} zaten var', next);
        store.edit((doc) => rename(doc, 'ogretmenler', ad, next));
      }}
    />
  );
}

function Week({ store, state }: Props) {
  const { okul: school } = state.doc;
  const week = (gunler: string[], ogle: number | undefined) => store.edit((doc) => resize(doc, gunler, school.saat, ogle));
  const all = school.siniflar.map((item) => dayCounts(school, item));
  const counts = school.gunler.map((_, day) => {
    const own = new Set(all.map((list) => list[day]!));
    return own.size === 0 ? school.saat : own.size === 1 ? [...own][0]! : null;
  });
  return (
    <>
      <h2>{t('2. Günler ve zil saatleri')}</h2>
      <fieldset className="gunler">
        <legend>{t('Ders yapılan günler')}</legend>
        {DAYS.map((day) => (
          <label key={day}>
            <input
              type="checkbox"
              checked={school.gunler.includes(day)}
              disabled={school.gunler.length === 1 && school.gunler.includes(day)}
              onChange={(event) => week(DAYS.filter((other) => (other === day ? event.target.checked : school.gunler.includes(other))), school.ogle)}
            />
            {t(day)}
          </label>
        ))}
      </fieldset>
      <DayCounts days={school.gunler} counts={counts} label={t('Hangi gün kaç ders')} change={(next) => store.edit((doc) => setDays(doc, () => true, next))} />
      <p className="not">{t('Bir sınıfın günü ötekilerden kısa ya da uzunsa kendi sayfasından değiştir.')}</p>
      <div className="sinirlar">
        <label>
          {t('Öğle arası')}
          <select value={school.ogle ?? ''} onChange={(event) => week(school.gunler, Number(event.target.value) || undefined)}>
            <option value="">{t('Yok')}</option>
            {Array.from({ length: school.saat - 1 }, (_, at) => (
              <option key={at} value={at + 1}>
                {t('{0}. dersten sonra', at + 1)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Bells school={school} save={(zil) => store.edit((doc) => ({ ...doc, okul: { ...doc.okul, zil } }))} />
    </>
  );
}

/** Zil saatleri: günün düzeninden hesaplanır, tek tek de değişir. */
export function Bells({ school, save, required }: { school: Pick<School, 'zil' | 'saat' | 'ogle'>; save: (bells: Bell[] | undefined) => void; required?: boolean }) {
  const { zil, saat, ogle } = school;
  if (!zil) {
    return (
      <button type="button" onClick={() => save(ring(saat, ogle, usual))}>
        {t('Zil saatlerini yaz')}
      </button>
    );
  }
  const now = rhythm(zil, ogle);
  const length = (key: 'ders' | 'teneffus' | 'ogle', label: string, least: number) => (
    <label>
      {label}
      <Field
        inputMode="numeric"
        size={5}
        value={String(now[key])}
        save={(text) => {
          const value = Number(text);
          if (!Number.isInteger(value) || value < least || value > 180) return t('{0} ile {1} arasında olmalı', least, 180);
          save(ring(saat, ogle, { ...now, [key]: value } satisfies Rhythm));
        }}
      />
    </label>
  );
  const cell = (hour: number, end: 0 | 1) => (
    <Field
      aria-label={end ? t('{0}. dersin bitişi', hour + 1) : t('{0}. dersin başlangıcı', hour + 1)}
      size={5}
      value={zil[hour]![end]}
      save={(text) => {
        const at = minutes(text);
        if (at === null) return t('08:30 gibi yaz');
        save(setBell(zil, hour, end, at));
      }}
    />
  );
  return (
    <>
      <div className="sinirlar">
        <label>
          {t('İlk ders')}
          <Field
            size={5}
            value={clock(now.ilk)}
            save={(text) => {
              const ilk = minutes(text);
              if (ilk === null) return t('08:30 gibi yaz');
              save(shiftBells(zil, ilk));
            }}
          />
        </label>
        {length('ders', t('Ders kaç dakika'), 10)}
        {length('teneffus', t('Teneffüs kaç dakika'), 0)}
        {ogle && length('ogle', t('Öğle arası kaç dakika'), 0)}
      </div>
      {timeWarnings(zil).map((line) => (
        <p key={line} className="hata">
          {line}
        </p>
      ))}
      <ol className="zil">
        {zil.map((_, hour) => (
          <li key={hour} className={hour === ogle ? 'ogle' : undefined}>
            <span>{t('{0}. ders', hour + 1)}</span>
            {cell(hour, 0)}
            <span>–</span>
            {cell(hour, 1)}
          </li>
        ))}
      </ol>
      {!required && (
        <button type="button" onClick={() => save(undefined)}>
          {t('Saatleri programa yazma')}
        </button>
      )}
    </>
  );
}

function Rooms({ store, state }: Props) {
  const { okul: school } = state.doc;
  const setRooms = (change: (rooms: typeof school.derslikler) => typeof school.derslikler) =>
    store.edit((doc) => ({ ...doc, okul: { ...doc.okul, derslikler: change(doc.okul.derslikler) } }));
  return (
    <>
      <h2>{t('4. Ortak derslikler')}</h2>
      <p>{t('Spor salonu, laboratuvar gibi birkaç sınıfın sırayla kullandığı yerler. Yoksa boş bırak, sınıfların kendi odasını yazma.')}</p>
      {school.derslikler.length > 0 && (
        <div className="tablo-kap">
          <table className="tablo">
            <thead>
              <tr>
                <th scope="col">{t('Derslik')}</th>
                <th scope="col">{t('Aynı anda kaç ders')}</th>
                <th scope="col">{t('Haftada saat')}</th>
                <td />
              </tr>
            </thead>
            <tbody>
              {school.derslikler.map((room, id) => {
                const own = school.dersler.filter((course) => course.derslik === room.ad);
                const used = own.reduce((sum, course) => sum + courseHours(course), 0);
                const most = room.adet * school.gunler.length * school.saat;
                return (
                  <tr key={room.ad}>
                    <td>
                      <Field
                        aria-label={t('Derslik')}
                        value={room.ad}
                        save={(ad) => {
                          if (!ad) return t('Ad boş olamaz');
                          if (school.derslikler.some((other) => other.ad === ad)) return t('{0} zaten var', ad);
                          store.edit((doc) => rename(doc, 'derslikler', room.ad, ad));
                        }}
                      />
                    </td>
                    <td>
                      <Stepper label={t('{0}: aynı anda kaç ders', room.ad)} value={room.adet} min={1} change={(adet) => setRooms((rooms) => rooms.with(id, { ...room, adet }))} />
                    </td>
                    <td className={used > most ? 'hata' : undefined}>
                      {used} / {most}
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() =>
                          store.edit((doc) => ({
                            ...doc,
                            okul: {
                              ...doc.okul,
                              derslikler: doc.okul.derslikler.filter((_, at) => at !== id),
                              dersler: doc.okul.dersler.map((course) => (course.derslik === room.ad ? { ...course, derslik: undefined } : course)),
                            },
                          }))
                        }
                      >
                        {t('Sil')}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <button
        type="button"
        onClick={() =>
          setRooms((rooms) => {
            let ad = t('Yeni derslik');
            for (let count = 2; rooms.some((room) => room.ad === ad); count++) ad = `${t('Yeni derslik')} ${count}`;
            return [...rooms, { ad, adet: 1 }];
          })
        }
      >
        {t('Derslik ekle')}
      </button>
    </>
  );
}
