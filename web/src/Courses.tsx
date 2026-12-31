import { useEffect, useRef, useState } from 'react';

import { addCourses, courseHours, parseBlocks, parsePasted, removeCourses, setCourse, sortClasses } from './edit.ts';
import { Field } from './Field.tsx';
import type { State, Store } from './store.ts';
import type { Course } from './types.ts';

const split = (text: string) => text.split(/\s*[+,]\s*/).filter(Boolean);

export function Courses({ store, state, open }: { store: Store; state: State; open: number }) {
  const { okul: school } = state.doc;
  const wanted = location.hash.includes('/') ? school.dersler[open] : undefined;
  const [group, setGroup] = useState('');
  const [pasting, setPasting] = useState(false);
  const target = useRef<HTMLTableRowElement>(null);

  // Başka sayfadan bir derse gelindiyse onun sınıfı açılır.
  useEffect(() => {
    if (!wanted) return;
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
    <section className="dersler">
      <datalist id="ders-adlari">
        {[...new Set(school.dersler.map((course) => course.ad))].map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id="ogretmen-adlari">
        {school.ogretmenler.map(({ ad }) => (
          <option key={ad} value={ad} />
        ))}
      </datalist>
      <datalist id="derslik-adlari">
        {school.derslikler.map(({ ad }) => (
          <option key={ad} value={ad} />
        ))}
      </datalist>

      <div className="serit">
        {groups.length > 0 && (
          <label>
            Sınıf{' '}
            <select value={shown} onChange={(event) => setGroup(event.target.value)}>
              {groups.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        )}
        <p className={total > room ? 'hata durum' : 'durum'}>{groups.length > 0 && `${total} saat ders, ${room} saat yer var.`}</p>
        <button type="button" className={groups.length === 0 ? 'ana' : undefined} onClick={() => setPasting(true)}>
          Excel’den yapıştır
        </button>
      </div>

      <div className="tablo-kap">
        <table className="tablo">
          <thead>
            <tr>
              <th scope="col">Sınıf</th>
              <th scope="col">Ders</th>
              <th scope="col">Öğretmen</th>
              <th scope="col">Saat</th>
              <th scope="col">Derslik</th>
              <td />
            </tr>
          </thead>
          <tbody>
            {list.map(({ course, id }) => (
              <CourseRow
                key={id}
                course={course}
                rowRef={course === wanted ? target : undefined}
                save={(next) => store.edit((doc) => setCourse(doc, id, next))}
                remove={() => store.edit((doc) => removeCourses(doc, (other) => other === course))}
              />
            ))}
          </tbody>
          <tfoot>
            <NewCourse key={shown} group={shown} add={(course) => {
              store.edit((doc) => addCourses(doc, [course]));
              setGroup(course.siniflar[0]!);
            }} />
          </tfoot>
        </table>
      </div>
      <p className="not">
        Saat sütunu dersin bloklara bölünüşüdür: 2+2+1 yazarsan üç ayrı güne iki, iki ve bir saat konur. Yalnızca 5 yazarsan böyle bölünür. Ortak
        ders için sınıfları, birlikte girilen ders için öğretmenleri + ile ayır.
      </p>
      {pasting && <Paste store={store} close={() => setPasting(false)} />}
    </section>
  );
}

const readClasses = (text: string) => (split(text).length > 0 ? null : 'Sınıf boş olamaz');
const readBlocks = (text: string) => (parseBlocks(text) ? null : '5 ya da 2+2+1 gibi yaz');

interface RowProps {
  course: Course;
  rowRef?: React.Ref<HTMLTableRowElement>;
  save: (course: Course) => void;
  remove: () => void;
}

function CourseRow({ course, rowRef, save, remove }: RowProps) {
  const set = (change: Partial<Course>) => save({ ...course, ...change });
  return (
    <tr ref={rowRef}>
      <td>
        <Field aria-label="Sınıf" size={8} value={course.siniflar.join('+')} save={(text) => readClasses(text) ?? set({ siniflar: split(text) })} />
      </td>
      <td>
        <Field aria-label="Ders" list="ders-adlari" value={course.ad} save={(ad) => (ad ? set({ ad }) : 'Ders adı boş olamaz')} />
      </td>
      <td>
        <Field aria-label="Öğretmen" list="ogretmen-adlari" value={course.ogretmenler.join(' + ')} save={(text) => set({ ogretmenler: split(text) })} />
      </td>
      <td>
        <Field aria-label="Saat" size={8} value={course.dagilim.join('+')} save={(text) => readBlocks(text) ?? set({ dagilim: parseBlocks(text)! })} />
      </td>
      <td>
        <Field aria-label="Derslik" list="derslik-adlari" value={course.derslik ?? ''} save={(text) => set({ derslik: text || undefined })} />
      </td>
      <td>
        <button type="button" onClick={remove} aria-label={`${course.ad} dersini sil`}>
          Sil
        </button>
      </td>
    </tr>
  );
}

function NewCourse({ group, add }: { group: string; add: (course: Course) => void }) {
  const [problem, setProblem] = useState('');
  const row = useRef<HTMLTableRowElement>(null);
  const submit = () => {
    const inputs = [...row.current!.querySelectorAll('input')];
    const [classes = '', ad = '', teachers = '', hours = '', room = ''] = inputs.map((input) => input.value.trim().replace(/\s+/g, ' '));
    const missing = readClasses(classes) ?? (ad ? readBlocks(hours) : 'Ders adı boş olamaz');
    setProblem(missing ?? '');
    if (missing) return;
    add({ ad, siniflar: split(classes), ogretmenler: split(teachers), dagilim: parseBlocks(hours)!, ...(room && { derslik: room }) });
    for (const input of inputs.slice(1)) input.value = '';
    inputs[1]!.focus();
  };
  const cell = (label: string, props?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <td>
      <input aria-label={`Yeni dersin ${label}`} onKeyDown={(event) => event.key === 'Enter' && submit()} {...props} />
    </td>
  );
  return (
    <>
      <tr ref={row}>
        {cell('sınıfı', { size: 8, defaultValue: group, placeholder: '9-A' })}
        {cell('adı', { list: 'ders-adlari', placeholder: 'Yeni ders' })}
        {cell('öğretmeni', { list: 'ogretmen-adlari' })}
        {cell('saati', { size: 8, placeholder: '2+2' })}
        {cell('dersliği', { list: 'derslik-adlari' })}
        <td>
          <button type="button" onClick={submit}>
            Ekle
          </button>
        </td>
      </tr>
      {problem && (
        <tr>
          <td colSpan={6} className="hata" role="alert">
            {problem}
          </td>
        </tr>
      )}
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
      const base = replace ? removeCourses(doc, () => true) : doc;
      const next = addCourses(base, courses);
      return { ...next, okul: sortClasses(next.okul) };
    });
    close();
  };

  return (
    <dialog ref={dialog} onClose={close} aria-labelledby="yapistir-baslik">
      <h2 id="yapistir-baslik">Excel’den yapıştır</h2>
      <p>Sütunlar sırayla: sınıf, ders, öğretmen, haftalık saat, derslik. Derslik boş kalabilir, başlık satırı atlanır.</p>
      <label>
        <span className="gizli">Kopyalanan satırlar</span>
        <textarea rows={10} value={text} onChange={(event) => setText(event.target.value)} placeholder={'9-A\tMatematik\tVildan Koç\t2+2+2\n9-A\tFizik\tKaan Sarı\t2'} />
      </label>
      {text.trim() && (
        <p role="status">
          {courses.length} ders, {classes.size} sınıf okundu.
        </p>
      )}
      {errors.length > 0 && (
        <ul className="hata">
          {errors.slice(0, 5).map((error) => (
            <li key={error}>{error}</li>
          ))}
          {errors.length > 5 && <li>{errors.length - 5} satır daha okunamadı.</li>}
        </ul>
      )}
      <label className="kutu">
        <input type="checkbox" checked={replace} onChange={(event) => setReplace(event.target.checked)} />
        Var olan dersleri sil, yerine bunları koy
      </label>
      <div className="dugmeler">
        <button type="button" className="ana" disabled={courses.length === 0} onClick={insert}>
          {courses.length > 0 ? `${courses.length} dersi ekle` : 'Ekle'}
        </button>
        <button type="button" onClick={close}>
          Vazgeç
        </button>
      </div>
    </dialog>
  );
}
