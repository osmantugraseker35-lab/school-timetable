import { Field } from './Field.tsx';
import { t } from './dil.ts';
import { COLORS, type Lesson, nextNo, placedHours, removeLesson } from './ogrenci.ts';
import type { BenProps } from './Ogrenci.tsx';
import { Stepper } from './Stepper.tsx';

export function BenDersler({ student, edit }: BenProps) {
  const set = (no: number, change: Partial<Lesson>) => edit((old) => ({ ...old, dersler: old.dersler.map((lesson) => (lesson.no === no ? { ...lesson, ...change } : lesson)) }));
  const add = () =>
    edit((old) => {
      const no = nextNo(old.dersler);
      return { ...old, dersler: [...old.dersler, { no, ad: t('Yeni ders {0}', no), renk: (no - 1) % COLORS.length, saat: 2 }] };
    });
  const total = student.dersler.reduce((sum, lesson) => sum + lesson.saat, 0);

  return (
    <section>
      <h2>{t('Derslerim')}</h2>
      <p className="soluk">
        {t('Haftada {0} saat. Adını, saatini, rengini değiştirebilirsin; öğretmen ve derslik istersen yazılır.', total)}
      </p>
      <ul className="derslerim">
        {student.dersler.map((lesson) => (
          <li key={lesson.no} data-renk={lesson.renk}>
            <label>
              {t('Ders')}
              <Field
                value={lesson.ad}
                maxLength={60}
                save={(ad) => {
                  if (!ad) return t('Dersin adını yaz');
                  set(lesson.no, { ad });
                }}
              />
            </label>
            <div>
              <span aria-hidden="true">{t('Haftada saat')}</span>
              <Stepper label={t('{0}: haftada saat', lesson.ad)} value={lesson.saat} max={60} change={(saat) => set(lesson.no, { saat })} />
            </div>
            <label>
              {t('Renk')}
              <select value={lesson.renk} onChange={(event) => set(lesson.no, { renk: Number(event.target.value) })}>
                {COLORS.map((name, at) => (
                  <option key={name} value={at}>
                    {t(name)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Öğretmen')}
              <Field value={lesson.ogretmen ?? ''} maxLength={60} save={(ogretmen) => set(lesson.no, { ogretmen })} />
            </label>
            <label>
              {t('Derslik')}
              <Field value={lesson.derslik ?? ''} maxLength={30} save={(derslik) => set(lesson.no, { derslik })} />
            </label>
            <button
              type="button"
              aria-label={t('{0}: sil', lesson.ad)}
              title={placedHours(student, lesson.no) > 0 ? t('Haftandaki yerleri de silinir. Geri al ile döner.') : undefined}
              onClick={() => edit((old) => removeLesson(old, lesson.no))}
            >
              {t('Sil')}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="ana" onClick={add}>
        {t('Ders ekle')}
      </button>
    </section>
  );
}
