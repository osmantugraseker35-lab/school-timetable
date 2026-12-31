import { useState } from 'react';

import { shortDay, t } from './dil.ts';
import { courseName, slotName } from './edit.ts';
import { verdict } from './Sheet.tsx';
import { placeAt } from './sheet.ts';
import type { Doc, Place, Violation } from './types.ts';
import { warnings } from './uyari.ts';

interface Props {
  doc: Doc;
  at: number;
  places: Place[];
  violations: Violation[];
  busy: boolean;
  move: (slot: number) => void;
  lock: () => void;
  close: () => void;
}

/** Seçili bloğun bilgisi ve haftada nerelere konabileceği. */
export function Inspector({ doc: { okul: school, program }, at, places, violations, busy, move, lock, close }: Props) {
  const [shown, setShown] = useState<number | null>(null);
  const block = program[at]!;
  const course = school.dersler[block.ders]!;
  const own = warnings(
    { okul: school, program },
    violations.filter(({ tur, no, yer }) => {
      if (yer === null || yer < block.yer || yer >= block.yer + block.boy) return false;
      if (/^ogretmen/.test(tur)) return course.ogretmenler.includes(school.ogretmenler[no]!.ad);
      if (/^sinif/.test(tur)) return course.siniflar.includes(school.siniflar[no]!.ad);
      return tur === 'derslik' && course.derslik === school.derslikler[no]!.ad;
    }),
  );
  const place = shown === null ? undefined : placeAt(places, shown, block.boy);
  const others = (slot: number) =>
    program.flatMap((other, id) => {
      const lesson = school.dersler[other.ders]!;
      const clash = id !== at && other.yer < slot + block.boy && slot < other.yer + other.boy;
      const shared = lesson.siniflar.some((name) => course.siniflar.includes(name)) || lesson.ogretmenler.some((name) => course.ogretmenler.includes(name));
      return clash && shared ? [courseName(lesson)] : [];
    });

  return (
    <aside className="secili" aria-label={t('Seçili ders')}>
      <div className="kunye">
        <h2>{courseName(course)}</h2>
        <p>
          {course.ogretmenler.join(', ') || t('Öğretmeni yok')}
          {course.derslik && `, ${course.derslik}`}
          <br />
          {slotName(school, block.yer)}
          {block.boy > 1 && `, ${t('{0} saat', block.boy)}`}
        </p>
        {own.map((line) => (
          <p key={line} className="hata">
            {line}
          </p>
        ))}
        <div className="dugmeler">
          <button type="button" onClick={lock} disabled={busy} aria-pressed={block.kilitli ?? false}>
            {block.kilitli ? t('Kilidi aç') : t('Yerine kilitle')}
          </button>
          <button type="button" onClick={close}>
            {t('Kapat')}
          </button>
        </div>
      </div>
      <table className="hafta" onPointerLeave={() => setShown(null)}>
        <caption>{place && place.yer !== block.yer ? `${slotName(school, place.yer)}: ${[verdict(place), ...others(place.yer)].join(', ')}` : t('Başka bir saate taşı')}</caption>
        <tbody>
          {school.gunler.map((day, row) => (
            <tr key={day}>
              <th scope="row">{shortDay(day)}</th>
              {Array.from({ length: school.saat }, (_, hour) => {
                const slot = row * school.saat + hour;
                const current = slot >= block.yer && slot < block.yer + block.boy;
                const here = placeAt(places, slot, block.boy);
                const kind = current ? 'burada' : !here ? 'olmaz' : here.engeller.length > 0 ? 'zor' : 'bos';
                return (
                  <td key={hour}>
                    <button
                      type="button"
                      data-durum={kind}
                      disabled={busy || kind === 'olmaz' || current}
                      aria-label={here ? `${slotName(school, here.yer)}, ${verdict(here)}` : slotName(school, slot)}
                      onClick={() => here && move(here.yer)}
                      onPointerEnter={() => setShown(slot)}
                      onFocus={() => setShown(slot)}
                    >
                      {hour + 1}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </aside>
  );
}
