import { useRef, useState } from 'react';

import { t } from './dil.ts';
import { addCourses, blockProblem, courseHours, courseName, fewerHours, moreHours, parseBlocks, removeCourses, setCourse, spread } from './edit.ts';
import { Field } from './Field.tsx';
import { HandOver } from './HandOver.tsx';
import type { Side } from './sheet.ts';
import { Stepper } from './Stepper.tsx';
import type { Store } from './store.ts';
import { takeDraft } from './taslak.ts';
import type { Course, Doc, School } from './types.ts';

const split = (text: string) => text.split(/\s*[+,]\s*/).filter(Boolean);
const readClasses = (text: string) => (split(text).length > 0 ? null : t('Sınıf boş olamaz'));

function readBlocks(school: School, text: string): string | null {
  const blocks = parseBlocks(text, school.gunler.length);
  return blocks ? blockProblem(school, blocks) : t('5 ya da 2+2+1 gibi yaz');
}

interface Props {
  store: Store;
  doc: Doc;
  /** Kimin dersleri: sınıfın mı öğretmenin mi. O sütun gösterilmez. */
  side?: Side;
  name: string;
  courses: { course: Course; id: number }[];
  /** Başka sayfadan gelinen ders. */
  target?: number;
  targetRef?: React.Ref<HTMLTableRowElement>;
}

/** Derslerin her şeyi yerinde değişen tablosu. Sınıf, öğretmen ve ders sayfaları bunu kullanır. */
export function CourseTable({ store, doc, side, name, courses, target, targetRef }: Props) {
  const { okul: school } = doc;
  const [giving, setGiving] = useState<{ id: number; from: string | null } | null>(null);
  const columns = [side !== 'siniflar' && t('Sınıf'), t('Ders'), t('Haftada kaç saat'), side !== 'ogretmenler' && t('Öğretmen'), t('Günlere bölünüşü'), t('Derslik')].filter((text) => text !== false);

  return (
    <>
      <datalist id="ders-adlari">
        {[...new Set(school.dersler.map((course) => course.ad))].map((ad) => (
          <option key={ad} value={ad} />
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
      <datalist id="sinif-adlari">
        {school.siniflar.map(({ ad }) => (
          <option key={ad} value={ad} />
        ))}
      </datalist>
      <div className="tablo-kap">
        <table className="tablo ders-tablosu">
          <thead>
            <tr>
              {columns.map((text) => (
                <th key={text} scope="col">
                  {text}
                </th>
              ))}
              <td />
            </tr>
          </thead>
          <tbody>
            {courses.map(({ course, id }) => (
              <Row
                key={id}
                school={school}
                course={course}
                side={side}
                rowRef={id === target ? targetRef : undefined}
                save={(change) => store.edit((old) => setCourse(old, id, { ...course, ...change }))}
                remove={() => store.edit((old) => removeCourses(old, (other) => other === course))}
                give={() => setGiving({ id, from: side === 'ogretmenler' ? name : (course.ogretmenler[0] ?? null) })}
              />
            ))}
          </tbody>
          <tfoot>
            <NewRow key={`${side}${name}`} school={school} side={side} name={name} add={(course) => store.edit((old) => addCourses(old, [course]))} />
          </tfoot>
        </table>
      </div>
      {giving && school.dersler[giving.id] && <HandOver store={store} doc={doc} {...giving} close={() => setGiving(null)} />}
    </>
  );
}

interface RowProps {
  school: School;
  course: Course;
  side: Side | undefined;
  rowRef?: React.Ref<HTMLTableRowElement>;
  save: (change: Partial<Course>) => void;
  remove: () => void;
  give: () => void;
}

function Row({ school, course, side, rowRef, save, remove, give }: RowProps) {
  const days = school.gunler.length;
  const hours = courseHours(course);
  const setBlocks = (blocks: number[]) => {
    const problem = blockProblem(school, blocks);
    if (problem) return problem;
    save({ dagilim: blocks });
  };
  const giveButton = (
    <button type="button" className="devret-ac" onClick={give} aria-label={course.ogretmenler.length > 0 ? t('{0}: başka öğretmene ver', courseName(course)) : t('{0}: öğretmen seç', courseName(course))}>
      {course.ogretmenler.length > 0 ? t('Başkasına ver') : t('Öğretmen seç')}
    </button>
  );
  return (
    <tr ref={rowRef}>
      {side !== 'siniflar' && (
        <td data-ad={t('Sınıf')}>
          <Field aria-label={t('Sınıf')} size={7} list="sinif-adlari" value={course.siniflar.join('+')} save={(text) => readClasses(text) ?? save({ siniflar: split(text) })} />
        </td>
      )}
      <td data-ad={t('Ders')}>
        <Field aria-label={t('Ders')} list="ders-adlari" size={26} value={course.ad} save={(ad) => (ad ? save({ ad }) : t('Ders adı boş olamaz'))} />
      </td>
      <td data-ad={t('Haftada saat')}>
        <Stepper
          value={hours}
          label={t('{0} haftalık saat', course.ad)}
          min={1}
          max={40}
          change={(next) => setBlocks(spread(next, days))}
          step={(by) => void setBlocks(by > 0 ? moreHours(course.dagilim, days) : fewerHours(course.dagilim))}
        />
      </td>
      {side !== 'ogretmenler' && (
        <td data-ad={t('Öğretmen')}>
          <span className="yan-yana">
            <Field aria-label={t('Öğretmen')} list="ogretmen-adlari" value={course.ogretmenler.join(' + ')} placeholder={t('öğretmeni yok')} save={(text) => save({ ogretmenler: split(text) })} />
            {giveButton}
          </span>
        </td>
      )}
      <td data-ad={t('Günlere bölünüşü')}>
        <Field aria-label={t('Bölünüşü')} size={8} value={course.dagilim.join('+')} save={(text) => readBlocks(school, text) ?? save({ dagilim: parseBlocks(text, days)! })} />
      </td>
      <td data-ad={t('Derslik')}>
        <Field aria-label={t('Derslik')} list="derslik-adlari" size={14} value={course.derslik ?? ''} placeholder={t('kendi sınıfı')} save={(text) => save({ derslik: text || undefined })} />
      </td>
      <td>
        <span className="yan-yana">
          {side === 'ogretmenler' && giveButton}
          <button type="button" onClick={remove} aria-label={t('{0} dersini sil', courseName(course))}>
            {t('Sil')}
          </button>
        </span>
      </td>
    </tr>
  );
}

function NewRow({ school, side, name, add }: { school: School; side: Side | undefined; name: string; add: (course: Course) => void }) {
  const [problem, setProblem] = useState('');
  const row = useRef<HTMLTableRowElement>(null);
  const [drafts] = useState(() => Object.fromEntries(['sinif', 'ad', 'saat', 'ogretmen', 'derslik'].map((key) => [key, takeDraft(key)])));
  const submit = () => {
    const input = (key: string) => row.current!.querySelector<HTMLInputElement>(`[name=${key}]`);
    const read = (key: string) => input(key)?.value.trim().replace(/\s+/g, ' ') ?? '';
    const classes = side === 'siniflar' ? name : read('sinif');
    const ad = read('ad');
    const missing = readClasses(classes) ?? (ad ? readBlocks(school, read('saat')) : t('Ders adı boş olamaz'));
    setProblem(missing ?? '');
    if (missing) return;
    const room = read('derslik');
    add({
      ad,
      siniflar: split(classes),
      ogretmenler: side === 'ogretmenler' ? [name] : split(read('ogretmen')),
      dagilim: parseBlocks(read('saat'), school.gunler.length)!,
      ...(room && { derslik: room }),
    });
    for (const key of ['ad', 'saat', 'ogretmen', 'derslik']) {
      const box = input(key);
      if (box) box.value = '';
    }
    input('ad')!.focus();
  };
  const cell = (key: string, label: string, props?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <td>
      <input name={key} data-koru={key} aria-label={label} onKeyDown={(event) => event.key === 'Enter' && submit()} {...props} defaultValue={drafts[key] ?? props?.defaultValue} />
    </td>
  );
  return (
    <>
      <tr ref={row}>
        {side !== 'siniflar' && cell('sinif', t('Yeni dersin sınıfı'), { size: 7, list: 'sinif-adlari', defaultValue: side ? '' : name, placeholder: '9-A' })}
        {cell('ad', t('Yeni dersin adı'), { list: 'ders-adlari', placeholder: t('Yeni ders'), size: 26 })}
        {cell('saat', t('Yeni dersin saati'), { size: 7, placeholder: t('saat') })}
        {side !== 'ogretmenler' && cell('ogretmen', t('Yeni dersin öğretmeni'), { list: 'ogretmen-adlari', placeholder: t('öğretmen') })}
        <td />
        {cell('derslik', t('Yeni dersin dersliği'), { list: 'derslik-adlari', placeholder: t('derslik'), size: 14 })}
        <td>
          <button type="button" onClick={submit}>
            {t('Ders ekle')}
          </button>
        </td>
      </tr>
      {problem && (
        <tr>
          <td colSpan={7} className="hata" role="alert">
            {problem}
          </td>
        </tr>
      )}
    </>
  );
}
