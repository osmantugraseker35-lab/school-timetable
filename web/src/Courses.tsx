import { useEffect, useRef, useState } from 'react';

import { CourseTable } from './CourseTable.tsx';
import { t } from './dil.ts';
import { addCourses, blockProblem, courseHours, parsePasted, removeCourses, setCourse, sortClasses, spread } from './edit.ts';
import { Field } from './Field.tsx';
import { fillIn } from './share.ts';
import type { State, Store } from './store.ts';
import { takeDraft } from './taslak.ts';
import { Wishes } from './Wishes.tsx';

const VIEWS = { hepsi: t('Bütün sınıflar'), tek: t('Tek sınıf'), zaman: t('Ders zamanı') };

export function Courses({ store, state, open }: { store: Store; state: State; open: number }) {
  const { okul: school } = state.doc;
  const wanted = location.hash.includes('/') ? school.dersler[open] : undefined;
  const [group, setGroup] = useState(() => takeDraft('grup') ?? '');
  const [view, setView] = useState<keyof typeof VIEWS>(() => (takeDraft('gorunum') as keyof typeof VIEWS | undefined) ?? (wanted ? 'tek' : 'hepsi'));
  const [pasting, setPasting] = useState(false);
  const target = useRef<HTMLTableRowElement>(null);

  // Başka sayfadan bir derse gelindiyse onun sınıfı açılır.
  useEffect(() => {
    if (!wanted) return;
    setView('tek');
    setGroup(wanted.siniflar[0] ?? '');
    requestAnimationFrame(() => {
      target.current?.scrollIntoView({ block: 'center' });
      target.current?.querySelector('input')?.focus();
    });
  }, [open, wanted === undefined]);

  const groups = school.siniflar.map((item) => item.ad);
  const shown = groups.includes(group) ? group : (groups[0] ?? '');
  const list = school.dersler.flatMap((course, id) => (course.siniflar.includes(shown) ? [{ course, id }] : []));
  const total = list.reduce((sum, { course }) => sum + courseHours(course), 0);
  const closed = school.siniflar.find((item) => item.ad === shown)?.kapali?.length ?? 0;
  const room = school.gunler.length * school.saat - closed;

  return (
    <section className="dersler" data-koru="gorunum" data-deger={view}>
      <div className="serit">
        {groups.length > 0 && (
          <fieldset className="ikili" aria-label={t('Görünüm')}>
            {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((key) => (
              <label key={key}>
                <input type="radio" name="gorunum" checked={view === key} onChange={() => setView(key)} />
                {VIEWS[key]}
              </label>
            ))}
          </fieldset>
        )}
        {groups.length > 0 && view === 'tek' && (
          <label>
            {t('Sınıf')}{' '}
            <select data-koru="grup" value={shown} onChange={(event) => setGroup(event.target.value)}>
              {groups.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        )}
        <p className={view === 'tek' && total > room ? 'hata durum' : 'durum'}>
          {groups.length === 0 ? t('Listeyi yapıştır ya da Okul sekmesinden sınıfları aç.') : view === 'hepsi' ? t('Her kutu o sınıfın o dersten haftalık saati. Boş kutuya saat yazınca ders eklenir, silince kalkar.') : view === 'zaman' ? t('Bir ders sabah mı olsun, öğleden sonra mı? İstemiyorsan dokunma.') : t('{0} saat ders, {1} saat yer var.', total, room)}
        </p>
        <button type="button" className={groups.length === 0 ? 'ana' : undefined} onClick={() => setPasting(true)}>
          {t('Excel’den yapıştır')}
        </button>
      </div>

      {view === 'hepsi' && groups.length > 0 ? (
        <Matrix store={store} state={state} />
      ) : view === 'zaman' && groups.length > 0 ? (
        <Wishes store={store} school={school} />
      ) : (
        <>
          <CourseTable store={store} doc={state.doc} name={shown} courses={list} target={wanted && open} targetRef={target} />
          <p className="not">
            {t('Günlere bölünüşü 2+2+1 ise ders üç ayrı güne iki, iki ve bir saat olarak konur. Ortak ders için sınıfları, aynı saatte iki gruba ayrılan ders için öğretmenleri + ile ayır.')}
          </p>
        </>
      )}
      {pasting && <Paste store={store} close={() => setPasting(false)} />}
    </section>
  );
}

/** Satırlar dersler, sütunlar sınıflar. */
function Matrix({ store, state }: { store: Store; state: State }) {
  const { okul: school } = state.doc;
  const [extra, setExtra] = useState<string[]>(() => JSON.parse(takeDraft('satirlar') ?? '[]') as string[]);
  const [draft] = useState(() => takeDraft('yeni'));
  const names = [...new Set([...school.dersler.map((course) => course.ad), ...extra])];
  const cells = new Map<string, number[]>();
  school.dersler.forEach((course, id) => {
    for (const name of course.siniflar) {
      const key = `${name}|${course.ad}`;
      cells.set(key, [...(cells.get(key) ?? []), id]);
    }
  });
  const hoursOf = (ids: number[] = []) => ids.reduce((sum, id) => sum + courseHours(school.dersler[id]!), 0);

  const save = (sinif: string, ad: string, ids: number[], text: string): string | void => {
    const hours = text === '' ? 0 : Number(text);
    if (!Number.isInteger(hours) || hours < 0 || hours > 40) return t('Sayı yaz');
    if (ids.length > 1) return t('Bu ders birkaç öğretmene bölünmüş, sınıfın sayfasından değiştir');
    const dagilim = spread(hours, school.gunler.length);
    const problem = blockProblem(school, dagilim);
    if (problem) return problem;
    const old = ids[0] === undefined ? undefined : school.dersler[ids[0]]!;
    store.edit((doc) => {
      if (!old) return hours > 0 ? fillIn(addCourses(doc, [{ ad, siniflar: [sinif], ogretmenler: [], dagilim }])).doc : doc;
      if (hours > 0) return setCourse(doc, ids[0]!, { ...old, dagilim });
      const siniflar = old.siniflar.filter((name) => name !== sinif);
      return siniflar.length > 0 ? setCourse(doc, ids[0]!, { ...old, siniflar }) : removeCourses(doc, (course) => course === old);
    });
  };

  return (
    <>
      <div className="matris-kap">
        <table className="matris">
          <thead>
            <tr>
              <th scope="col">{t('Ders')}</th>
              {school.siniflar.map(({ ad }, at) => (
                <th key={ad} scope="col">
                  <a href={`#siniflar/${at}`}>{ad}</a>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {names.map((ad) => (
              <tr key={ad}>
                <th scope="row">{ad}</th>
                {school.siniflar.map((item) => {
                  const ids = cells.get(`${item.ad}|${ad}`) ?? [];
                  const none = ids.some((id) => school.dersler[id]!.ogretmenler.length === 0);
                  return (
                    <td key={item.ad} data-bos={none ? '' : undefined} title={none ? t('Öğretmeni yok') : undefined}>
                      <Field
                        inputMode="numeric"
                        aria-label={`${item.ad} ${ad}`}
                        value={ids.length > 0 ? String(hoursOf(ids)) : ''}
                        save={(text) => save(item.ad, ad, ids, text)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{t('Toplam / yer')}</th>
              {school.siniflar.map((item) => {
                const total = school.dersler.reduce((sum, course) => sum + (course.siniflar.includes(item.ad) ? courseHours(course) : 0), 0);
                const room = school.gunler.length * school.saat - (item.kapali?.length ?? 0);
                return (
                  <td key={item.ad} className={total > room ? 'hata' : undefined}>
                    {total}/{room}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>
      <form
        className="satir"
        data-koru="satirlar"
        data-deger={JSON.stringify(extra)}
        onSubmit={(event) => {
          event.preventDefault();
          const box = event.currentTarget.elements.namedItem('yeni') as HTMLInputElement;
          const ad = box.value.trim().replace(/\s+/g, ' ');
          if (ad && !names.includes(ad)) setExtra([...extra, ad]);
          box.value = '';
        }}
      >
        <input name="yeni" data-koru="yeni" defaultValue={draft} aria-label={t('Yeni dersin adı')} placeholder={t('Yeni dersin adı')} />
        <button type="submit">{t('Satır ekle')}</button>
      </form>
    </>
  );
}

function Paste({ store, close }: { store: Store; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState('');
  const [replace, setReplace] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const { courses, errors } = parsePasted(text);
  const classes = new Set(courses.flatMap((course) => course.siniflar));

  const insert = () => {
    store.edit((doc) => {
      const next = addCourses(replace ? removeCourses(doc, () => true) : doc, courses);
      const teachers = new Set(courses.flatMap((course) => course.ogretmenler));
      const okul = replace
        ? { ...next.okul, siniflar: next.okul.siniflar.filter(({ ad }) => classes.has(ad)), ogretmenler: next.okul.ogretmenler.filter(({ ad }) => teachers.has(ad)) }
        : next.okul;
      return { ...next, okul: sortClasses(okul) };
    });
    close();
  };

  return (
    <dialog ref={dialog} onClose={close} aria-labelledby="yapistir-baslik">
      <h2 id="yapistir-baslik">{t('Excel’den yapıştır')}</h2>
      <p>{t('Sütunlar sırayla: sınıf, ders, öğretmen, haftalık saat, derslik. Derslik boş kalabilir, başlık satırı atlanır.')}</p>
      <label>
        <span className="gizli">{t('Kopyalanan satırlar')}</span>
        <textarea rows={10} value={text} onChange={(event) => setText(event.target.value)} placeholder={t('9-A\tMatematik\tVildan Koç\t2+2+2\n9-A\tFizik\tKaan Sarı\t2')} />
      </label>
      {text.trim() && (
        <p role="status">
          {t('{0} ders, {1} sınıf okundu.', courses.length, classes.size)}
        </p>
      )}
      {errors.length > 0 && (
        <ul className="hata">
          {errors.slice(0, 5).map((error) => (
            <li key={error}>{error}</li>
          ))}
          {errors.length > 5 && <li>{t('{0} satır daha okunamadı.', errors.length - 5)}</li>}
        </ul>
      )}
      <label className="kutu">
        <input type="checkbox" checked={replace} onChange={(event) => setReplace(event.target.checked)} />
        {t('Var olan dersleri sil, yerine bunları koy. Listede olmayan sınıflar ve öğretmenler de silinir')}
      </label>
      <div className="dugmeler">
        <button type="button" className="ana" disabled={courses.length === 0} onClick={insert}>
          {courses.length > 0 ? t('{0} dersi ekle', courses.length) : t('Ekle')}
        </button>
        <button type="button" onClick={close}>
          {t('Vazgeç')}
        </button>
      </div>
    </dialog>
  );
}
