import { Field } from './Field.tsx';
import { COLORS, type Lesson, nextNo, placedHours, removeLesson } from './ogrenci.ts';
import type { BenProps } from './Ogrenci.tsx';
import { Stepper } from './Stepper.tsx';

export function BenDersler({ student, edit }: BenProps) {
  const set = (no: number, change: Partial<Lesson>) => edit((old) => ({ ...old, dersler: old.dersler.map((lesson) => (lesson.no === no ? { ...lesson, ...change } : lesson)) }));
  const add = () =>
    edit((old) => {
      const no = nextNo(old.dersler);
      return { ...old, dersler: [...old.dersler, { no, ad: `Yeni ders ${no}`, renk: (no - 1) % COLORS.length, saat: 2 }] };
    });
  const total = student.dersler.reduce((sum, lesson) => sum + lesson.saat, 0);

  return (
    <section>
      <h2>Derslerim</h2>
      <p className="soluk">
        Haftada {total} saat. Adını, saatini, rengini değiştirebilirsin; öğretmen ve derslik istersen yazılır.
      </p>
      <ul className="derslerim">
        {student.dersler.map((lesson) => (
          <li key={lesson.no} data-renk={lesson.renk}>
            <label>
              Ders
              <Field
                value={lesson.ad}
                maxLength={60}
                save={(ad) => {
                  if (!ad) return 'Dersin adını yaz';
                  set(lesson.no, { ad });
                }}
              />
            </label>
            <div>
              <span aria-hidden="true">Haftada saat</span>
              <Stepper label={`${lesson.ad}: haftada saat`} value={lesson.saat} max={60} change={(saat) => set(lesson.no, { saat })} />
            </div>
            <label>
              Renk
              <select value={lesson.renk} onChange={(event) => set(lesson.no, { renk: Number(event.target.value) })}>
                {COLORS.map((name, at) => (
                  <option key={name} value={at}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Öğretmen
              <Field value={lesson.ogretmen ?? ''} maxLength={60} save={(ogretmen) => set(lesson.no, { ogretmen })} />
            </label>
            <label>
              Derslik
              <Field value={lesson.derslik ?? ''} maxLength={30} save={(derslik) => set(lesson.no, { derslik })} />
            </label>
            <button
              type="button"
              aria-label={`${lesson.ad}: sil`}
              title={placedHours(student, lesson.no) > 0 ? 'Haftandaki yerleri de silinir. Geri al ile döner.' : undefined}
              onClick={() => edit((old) => removeLesson(old, lesson.no))}
            >
              Sil
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="ana" onClick={add}>
        Ders ekle
      </button>
    </section>
  );
}
