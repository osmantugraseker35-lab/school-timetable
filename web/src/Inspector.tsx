import { useState } from 'react';

import { courseName, slotName } from './edit.ts';
import { isClosed, verdict } from './Sheet.tsx';
import { placeAt } from './sheet.ts';
import type { Doc, Place } from './types.ts';

interface Props {
  doc: Doc;
  at: number;
  places: Place[];
  busy: boolean;
  move: (slot: number) => void;
  lock: () => void;
  close: () => void;
}

const shortDays: Record<string, string> = { Pazartesi: 'Pzt', Salı: 'Sal', Çarşamba: 'Çar', Perşembe: 'Per', Cuma: 'Cum', Cumartesi: 'Cmt', Pazar: 'Paz' };

/** Seçili bloğun bilgisi ve haftada nerelere konabileceği. */
export function Inspector({ doc: { okul: school, program }, at, places, busy, move, lock, close }: Props) {
  const [shown, setShown] = useState<number | null>(null);
  const block = program[at]!;
  const course = school.dersler[block.ders]!;
  const place = shown === null ? undefined : placeAt(places, shown, block.boy);
  const others = (slot: number) =>
    program.flatMap((other, id) => {
      const lesson = school.dersler[other.ders]!;
      const clash = id !== at && other.yer < slot + block.boy && slot < other.yer + other.boy;
      const shared = lesson.siniflar.some((name) => course.siniflar.includes(name)) || lesson.ogretmenler.some((name) => course.ogretmenler.includes(name));
      return clash && shared ? [courseName(lesson)] : [];
    });

  return (
    <aside className="secili" aria-label="Seçili ders">
      <div className="kunye">
        <h2>{courseName(course)}</h2>
        <p>
          {course.ogretmenler.join(', ') || 'Öğretmeni yok'}
          {course.derslik && `, ${course.derslik}`}
          <br />
          {slotName(school, block.yer)}
          {block.boy > 1 && `, ${block.boy} saat`}
        </p>
        <div className="dugmeler">
          <button type="button" onClick={lock} disabled={busy} aria-pressed={block.kilitli ?? false}>
            {block.kilitli ? 'Kilidi aç' : 'Yerine kilitle'}
          </button>
          <button type="button" onClick={close}>
            Kapat
          </button>
        </div>
      </div>
      <table className="hafta" onPointerLeave={() => setShown(null)}>
        <caption>{place && place.yer !== block.yer ? `${slotName(school, place.yer)}: ${[verdict(place), ...others(place.yer)].join(', ')}` : 'Başka bir saate taşı'}</caption>
        <tbody>
          {school.gunler.map((day, row) => (
            <tr key={day}>
              <th scope="row">{shortDays[day] ?? day}</th>
              {Array.from({ length: school.saat }, (_, hour) => {
                const slot = row * school.saat + hour;
                const own = slot >= block.yer && slot < block.yer + block.boy;
                const here = placeAt(places, slot, block.boy);
                const kind = own ? 'burada' : !here || isClosed(here) ? 'olmaz' : here.engeller.length > 0 ? 'zor' : 'bos';
                return (
                  <td key={hour}>
                    <button
                      type="button"
                      data-durum={kind}
                      disabled={busy || kind === 'olmaz' || own}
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
