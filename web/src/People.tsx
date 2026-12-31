import { useEffect, useRef, useState } from 'react';

import { t } from './dil.ts';
import { courseHours, courseName, dayCounts, gradeOf, removePerson, rename, setDays, slotName } from './edit.ts';
import { CourseTable } from './CourseTable.tsx';
import { Field } from './Field.tsx';
import { gradeName, KINDS } from './mufredat.ts';
import { useSelection } from './selection.ts';
import { applyCurriculum } from './setup.ts';
import { balance, branchList, fillIn, LIMIT, relieve, staff } from './share.ts';
import type { Side } from './sheet.ts';
import type { State, Store } from './store.ts';
import type { Doc, SchoolClass, Teacher } from './types.ts';
import { type Mark, type Mode, Week } from './Week.tsx';

interface Props {
  store: Store;
  state: State;
  side: Side;
  selected: number;
  save: (name: string) => void;
  print: (name: string) => void;
}

/** Öğretmenler ya da sınıflar: solda liste, sağda seçilenin haftası, dersleri ve sınırları. */
export function People({ store, state, side, selected, save, print }: Props) {
  const school = state.doc.okul;
  const list: (Teacher & SchoolClass)[] = school[side];
  const at = Math.min(selected, list.length - 1);
  const person = list[at];
  const teachers = side === 'ogretmenler';
  const active = useRef<HTMLAnchorElement>(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    // Yeni Chromium burada Promise döndürüyor, React onu temizleyici sanmasın.
    void active.current?.scrollIntoView({ block: 'nearest' });
  }, [at]);

  const add = () => {
    const base = teachers ? t('Yeni öğretmen') : t('Yeni sınıf');
    const taken = new Set(list.map((item) => item.ad));
    let ad = base;
    for (let count = 2; taken.has(ad); count++) ad = `${base} ${count}`;
    store.edit((doc) => ({ ...doc, okul: { ...doc.okul, [side]: [...doc.okul[side], { ad }] } }));
    location.hash = `${side}/${list.length}`;
  };

  if (!person) {
    return (
      <section className="bos">
        <h2>{teachers ? t('Öğretmen yok') : t('Sınıf yok')}</h2>
        <p>{t('Okul sekmesinde türü ve şube sayısını seçince sınıflar dersleriyle, öğretmenler branşlarıyla açılır. İstersen tek tek de ekleyebilirsin.')}</p>
        <div className="dugmeler">
          <a className="dugme ana" href="#okul">
            {t('Okulu kur')}
          </a>
          <button type="button" onClick={add}>
            {teachers ? t('Öğretmen ekle') : t('Sınıf ekle')}
          </button>
        </div>
      </section>
    );
  }

  const members = new Map(staff(school).map((member) => [member.ad, member]));
  const open = school.dersler.reduce((sum, course) => sum + (course.ogretmenler.length === 0 ? courseHours(course) : 0), 0);
  const number = new Map(list.map((item, id) => [item.ad, id]));
  const groups = teachers ? branchList(school).map((branch) => ({ ad: branch.ad, kisiler: branch.ogretmenler.map((member) => member.ad) })) : [];
  const grouped = new Set(groups.flatMap((group) => group.kisiler));
  const loose = list.map((item) => item.ad).filter((ad) => !grouped.has(ad));
  if (loose.length > 0) groups.push({ ad: teachers ? t('Henüz dersi yok') : '', kisiler: loose });
  const classHours = (ad: string) => school.dersler.reduce((sum, course) => sum + (course.siniflar.includes(ad) ? courseHours(course) : 0), 0);

  const share = (run: (doc: Doc) => { doc: Doc; moved: number[] }, none: string) => {
    const { doc, moved } = run(state.doc);
    const hours = moved.reduce((sum, id) => sum + courseHours(doc.okul.dersler[id]!), 0);
    store.edit(() => doc);
    setMessage(moved.length > 0 ? t('{0} dersin ({1} saat) öğretmeni değişti.', moved.length, hours) : none);
  };

  return (
    <section className="kisiler">
      <div className="liste">
        <div className="dugmeler">
          <button type="button" onClick={add}>
            {teachers ? t('Öğretmen ekle') : t('Sınıf ekle')}
          </button>
          {teachers && (
            <button type="button" onClick={() => share(balance, t('Saatler zaten olabildiğince eşit.'))}>
              {t('Saatleri eşit dağıt')}
            </button>
          )}
        </div>
        {teachers && open > 0 && (
          <p className="hata">
            {t('{0} saat dersin öğretmeni yok.', open)}{' '}
            <button type="button" className="bag" onClick={() => share(fillIn, t('Bu dersleri alabilecek, saati uygun öğretmen yok.'))}>
              {t('Boşta olanlara dağıt')}
            </button>
          </p>
        )}
        {message && <p role="status">{message}</p>}
        <div className="adlar">
          {groups.map((group) => (
            <div key={group.ad}>
              {group.ad && <h3>{group.ad}</h3>}
              <ul>
                {group.kisiler.map((ad) => {
                  const id = number.get(ad)!;
                  const member = members.get(ad);
                  return (
                    <li key={ad}>
                      <a ref={id === at ? active : undefined} href={`#${side}/${id}`} aria-current={id === at ? 'true' : undefined}>
                        {ad}
                        <span className={teachers && member!.yuk > member!.sinir ? 'hata' : undefined}>{t('{0} saat', teachers ? member!.yuk : classHours(ad))}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <Person key={side} {...{ store, state, side, at, save, print }} person={person} share={share} />
    </section>
  );
}

interface PersonProps {
  store: Store;
  state: State;
  side: Side;
  at: number;
  person: Teacher & SchoolClass;
  save: (name: string) => void;
  print: (name: string) => void;
  share: (run: (doc: Doc) => { doc: Doc; moved: number[] }, none: string) => void;
}

function Person({ store, state, side, at, person, save, print, share }: PersonProps) {
  const { doc, solving } = state;
  const { okul: school, program } = doc;
  const teachers = side === 'ogretmenler';
  const [mode, setMode] = useState<Mode>('tasi');
  const { at: chosen, places, select, move, lock } = useSelection(store, state);
  const mine = school.dersler.flatMap((course, id) => (course[side].includes(person.ad) ? [{ course, id }] : []));
  const load = mine.reduce((sum, { course }) => sum + courseHours(course), 0);
  const block = chosen >= 0 && school.dersler[program[chosen]!.ders]![side].includes(person.ad) ? program[chosen] : undefined;

  const update = (changes: Partial<Teacher & SchoolClass>) =>
    store.edit((old) => ({ ...old, okul: { ...old.okul, [side]: old.okul[side].map((item, id) => (id === at ? { ...item, ...changes } : item)) } }));

  const marks = new Map<number, Mark>([
    ...(person.istemedigi ?? []).map((slot) => [slot, 'istemiyor'] as const),
    ...(person.kapali ?? []).map((slot) => [slot, 'kapali'] as const),
  ]);
  const paint = (next: Map<number, Mark>) => {
    const of = (mark: Mark) => [...next].flatMap(([slot, own]) => (own === mark ? slot : [])).sort((a, b) => a - b);
    update(teachers ? { kapali: of('kapali'), istemedigi: of('istemiyor') } : { kapali: of('kapali') });
  };

  const remove = () => {
    share((old) => {
      const next = fillIn(removePerson(old, side, person.ad));
      return teachers ? next : { doc: removePerson(old, side, person.ad), moved: [] };
    }, t('{0} silindi.', person.ad));
    location.hash = `${side}/${Math.max(0, at - 1)}`;
  };
  const modes: [Mode, string][] = teachers
    ? [
        ['tasi', t('Dersi başka saate al')],
        ['kapali', t('Gelemediği saati işaretle')],
        ['istemiyor', t('İstemediği saati işaretle')],
      ]
    : [
        ['tasi', t('Dersi başka saate al')],
        ['kapali', t('Ders yapılmayan saati işaretle')],
      ];

  return (
    <div className="ayrinti">
      <div className="baslik">
        <label>
          <span className="gizli">{t('Adı')}</span>
          <Field
            value={person.ad}
            save={(ad) => {
              if (!ad) return t('Ad boş olamaz');
              if (school[side].some((item) => item.ad === ad)) return t('{0} zaten var', ad);
              store.edit((old) => rename(old, side, person.ad, ad));
            }}
          />
        </label>
        <div className="dugmeler">
          <button type="button" onClick={() => save(person.ad)}>
            {t('PNG indir')}
          </button>
          <button type="button" onClick={() => print(person.ad)}>
            {t('Yazdır')}
          </button>
          <button type="button" onClick={remove}>
            {teachers ? t('Öğretmeni sil') : t('Sınıfı sil')}
          </button>
        </div>
      </div>

      {teachers ? <TeacherLoad doc={doc} person={person} share={share} /> : <ClassLoad doc={doc} person={person} load={load} />}

      <h2>{t('Haftalık program')}</h2>
      <div className="satir">
        <fieldset className="secim">
          <legend>{t('Tabloya tıklayınca')}</legend>
          {modes.map(([key, label]) => (
            <label key={key}>
              <input
                type="radio"
                name="tiklayinca"
                checked={mode === key}
                onChange={() => {
                  setMode(key);
                  select(null);
                }}
              />
              {key !== 'tasi' && <i data-durum={key} />}
              {label}
            </label>
          ))}
        </fieldset>
      </div>
      <div className="haftalik-kap">
        <Week
          doc={doc}
          side={side}
          name={person.ad}
          mode={mode}
          marks={marks}
          paint={paint}
          selected={block ? chosen : -1}
          places={block ? places : []}
          busy={solving !== null}
          select={(id) => select(id === null ? null : program[id]!)}
          move={(slot) => move(chosen, slot)}
        />
      </div>
      {mode === 'tasi' && block && (
        <div className="satir" role="status">
          <span>
            <b>{courseName(school.dersler[block.ders]!)}</b>, {slotName(school, block.yer)}. {t('Gideceği saate tıkla. Yeşil çerçeveliler boş, doluya koyarsan çakışma uyarısı çıkar.')}
          </span>
          <span className="dugmeler">
            <button type="button" aria-pressed={block.kilitli ?? false} onClick={lock}>
              {block.kilitli ? t('Kilidi aç') : t('Yerine kilitle')}
            </button>
            <button type="button" onClick={() => select(null)}>
              {t('Vazgeç')}
            </button>
          </span>
        </div>
      )}
      {mode === 'tasi' && !block && program.length === 0 && mine.length > 0 && <p className="not">{t('Program yapılınca dersler buraya yerleşir.')}</p>}
      {!teachers && mode === 'kapali' && school.siniflar.length > 1 && (
        <button
          type="button"
          onClick={() => store.edit((old) => ({ ...old, okul: { ...old.okul, siniflar: old.okul.siniflar.map((item) => ({ ...item, kapali: person.kapali ?? [] })) } }))}
        >
          {t('Bu saatleri bütün sınıflarda kapat')}
        </button>
      )}

      <h2>{t('Dersleri')}</h2>
      <CourseTable store={store} doc={doc} side={side} name={person.ad} courses={mine} />

      <h2>{teachers ? t('İstekleri ve sınırları') : t('Günleri ve okul türü')}</h2>
      {teachers ? <TeacherLimits doc={doc} person={person} update={update} /> : <ClassSetup store={store} doc={doc} person={person} />}
    </div>
  );
}

function TeacherLoad({ doc: { okul: school }, person, share }: { doc: Doc; person: Teacher; share: PersonProps['share'] }) {
  const member = staff(school).find((item) => item.ad === person.ad)!;
  const over = member.yuk - member.sinir;
  return (
    <p className={over > 0 ? 'hata' : undefined}>
      {over > 0 ? `${t('Haftada {0} saat dersi var, sınırı {1} saat.', member.yuk, member.sinir)} ` : t('Haftada {0} saat dersi var.', member.yuk)}
      {over > 0 && (
        <button type="button" onClick={() => share((doc) => relieve(doc, person.ad), t('Bu dersleri alabilecek, saati uygun öğretmen yok.'))}>
          {t('Fazla {0} saati başkalarına ver', over)}
        </button>
      )}
    </p>
  );
}

function TeacherLimits({ doc: { okul: school }, person, update }: { doc: Doc; person: Teacher; update: (changes: Partial<Teacher>) => void }) {
  const number = (key: 'bosGun' | 'gundeEnCok' | 'haftadaEnCok', most: number) => (text: string) => {
    const value = text === '' ? undefined : Number(text);
    if (value !== undefined && !(Number.isInteger(value) && value >= 0 && value <= most)) return t('0 ile {0} arasında olmalı', most);
    update({ [key]: value || undefined });
  };
  const field = (key: 'bosGun' | 'gundeEnCok' | 'haftadaEnCok', label: string, most: number, empty: string) => (
    <label>
      {label}
      <Field inputMode="numeric" size={6} value={person[key] ? String(person[key]) : ''} placeholder={empty} save={number(key, most)} />
    </label>
  );
  const known = [...staff(school).find((item) => item.ad === person.ad)!.dersler];
  return (
    <>
      <div className="sinirlar">
        {field('haftadaEnCok', t('Haftada en çok saat'), school.gunler.length * school.saat, String(LIMIT))}
        {field('gundeEnCok', t('Günde en çok ders'), school.saat, t('sınırsız'))}
        {field('bosGun', t('Haftada en az boş gün'), school.gunler.length, '0')}
        <label className="genis">
          {t('Verebildiği dersler')}
          <Field
            value={person.verebildigi?.join(', ') ?? ''}
            placeholder={known.join(', ') || t('Matematik, Fizik')}
            save={(text) => {
              const list = text.split(/\s*[,+]\s*/).filter(Boolean);
              update({ verebildigi: list.length > 0 ? list : undefined });
            }}
          />
        </label>
        <label className="kutu">
          <input type="checkbox" checked={person.nobetsiz ?? false} onChange={(event) => update({ nobetsiz: event.target.checked || undefined })} />
          {t('Nöbet yazılmasın')}
        </label>
      </div>
    </>
  );
}

function ClassLoad({ doc: { okul: school }, person, load }: { doc: Doc; person: SchoolClass; load: number }) {
  const room = school.gunler.length * school.saat - (person.kapali?.length ?? 0);
  const guide = school.dersler.find((course) => /rehberlik|^guidance/i.test(course.ad) && course.siniflar.includes(person.ad))?.ogretmenler[0];
  return (
    <p className={load > room ? 'hata' : undefined}>
      {load === room ? t('Haftada {0} saat dersi var, haftası tam dolu.', load) : load > room ? t('Haftada {0} saat dersi var, {1} saati günlere sığmıyor.', load, load - room) : t('Haftada {0} saat dersi var, {1} saati boş.', load, room - load)}
      {guide && ` ${t('Rehber öğretmeni {0}.', guide)}`}
    </p>
  );
}

function ClassSetup({ store, doc, person }: { store: Store; doc: Doc; person: SchoolClass }) {
  const { okul: school } = doc;
  const grade = gradeOf(person.ad);
  const [tur, setTur] = useState(person.tur ?? '');
  const [alan, setAlan] = useState('');
  useEffect(() => {
    setTur(person.tur ?? '');
    setAlan('');
  }, [person.ad, person.tur]);
  const kind = KINDS[tur];
  const fits = kind && grade !== null && kind.duzeyler.includes(grade);
  const alanlar = kind && grade !== null ? Object.entries(kind.alanlar ?? {}).flatMap(([ad, own]) => (own[grade] ? ad : [])) : [];
  return (
    <>
      <DayCounts
        days={school.gunler}
        counts={dayCounts(school, person)}
        label={t('Hangi gün kaç ders')}
        change={(counts) => store.edit((old) => setDays(old, (item) => item.ad === person.ad, counts))}
      />
      <div className="sinirlar">
        <label>
          {t('Okul türü')}
          <select value={tur} onChange={(event) => setTur(event.target.value)}>
            <option value="">{t('Seçilmedi')}</option>
            {Object.entries(KINDS).map(([key, { ad }]) => (
              <option key={key} value={key}>
                {t(ad)}
              </option>
            ))}
          </select>
        </label>
        {alanlar.length > 0 && (
          <label>
            {t('Alan')}
            <select value={alan} onChange={(event) => setAlan(event.target.value)}>
              <option value="">{t('Seçmeliler boş kalsın')}</option>
              {alanlar.map((ad) => (
                <option key={ad} value={ad}>
                  {t(ad)}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" disabled={!fits} onClick={() => store.edit((old) => applyCurriculum(old, person.ad, tur, grade!, alan || undefined))}>
          {t('MEB ders saatlerini uygula')}
        </button>
      </div>
      {kind && !fits && (
        <p className="not">
          {t('{0} için sınıfın adı {1} ile başlamalı, 9-A gibi.', t(kind.ad), kind.duzeyler.filter(Boolean).join(', '))}
        </p>
      )}
      {fits && (
        <p className="not">
          {t('{0} saatleri: Talim ve Terbiye Kurulu, {1}. Uygulayınca değişen derslerin saatini aşağıdan düzeltebilirsin.', gradeName(grade), t(kind.karar))} {kind.not && t(kind.not)}
        </p>
      )}
    </>
  );
}

interface DayCountsProps {
  days: string[];
  counts: (number | null)[];
  label: string;
  change: (counts: number[]) => void;
}

/** Hangi gün kaç ders yapıldığı. Sınıflarda farklıysa kutu boş görünür. */
export function DayCounts({ days, counts, label, change }: DayCountsProps) {
  const most = Math.max(...counts.map((count) => count ?? 0), 1);
  return (
    <fieldset className="sinirlar gunluk">
      <legend>{label}</legend>
      {days.map((day, at) => (
        <label key={day}>
          {t(day)}
          <Field
            inputMode="numeric"
            size={5}
            value={counts[at] === null ? '' : String(counts[at])}
            placeholder={t('farklı')}
            save={(text) => {
              const count = Number(text);
              if (text === '' || !Number.isInteger(count) || count < 0 || count > 200) return t('0 ile 200 arasında olmalı');
              change(counts.map((old, other) => (other === at ? count : (old ?? most))));
            }}
          />
        </label>
      ))}
    </fieldset>
  );
}
