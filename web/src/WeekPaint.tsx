import { type PointerEvent, useRef, useState } from 'react';

import { slotName } from './edit.ts';
import type { School } from './types.ts';

export type Mark = 'kapali' | 'istemiyor';

const names: Record<Mark, string> = { kapali: 'kapalı', istemiyor: 'istemiyor' };

interface Props {
  school: School;
  marks: ReadonlyMap<number, Mark>;
  brush: Mark;
  change: (marks: Map<number, Mark>) => void;
}

/** Haftanın saatleri fırçayla boyanır. Boyalı yerden başlanırsa silinir. */
export function WeekPaint({ school, marks, brush, change }: Props) {
  const [draft, setDraft] = useState<Map<number, Mark> | null>(null);
  const erasing = useRef(false);
  const shown = draft ?? marks;
  const slots = (day: number) => Array.from({ length: school.saat }, (_, hour) => day * school.saat + hour);

  const paint = (from: ReadonlyMap<number, Mark>, slot: number) => {
    const next = new Map(from);
    if (erasing.current) next.delete(slot);
    else next.set(slot, brush);
    return next;
  };
  const toggle = (group: number[]) => {
    const next = new Map(marks);
    const erase = group.every((slot) => marks.get(slot) === brush);
    for (const slot of group) erase ? next.delete(slot) : next.set(slot, brush);
    change(next);
  };
  const slotOf = (event: PointerEvent) => {
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-saat]');
    return cell && event.currentTarget.contains(cell) ? Number(cell.dataset.saat) : null;
  };

  return (
    <table
      className="hafta boya"
      onPointerDown={(event) => {
        const slot = slotOf(event);
        if (slot === null || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        erasing.current = marks.get(slot) === brush;
        setDraft(paint(marks, slot));
      }}
      onPointerMove={(event) => {
        const slot = draft && slotOf(event);
        if (slot !== null && draft && (erasing.current ? draft.has(slot) : draft.get(slot) !== brush)) setDraft(paint(draft, slot));
      }}
      onPointerUp={() => {
        if (draft) change(draft);
        setDraft(null);
      }}
      onPointerCancel={() => setDraft(null)}
    >
      <thead>
        <tr>
          <td />
          {slots(0).map((hour) => (
            <th key={hour} scope="col">
              {hour + 1}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {school.gunler.map((name, day) => (
          <tr key={name}>
            <th scope="row">
              <button type="button" className="bag" title="Bütün günü boya ya da sil" onClick={() => toggle(slots(day))}>
                {name}
              </button>
            </th>
            {slots(day).map((slot) => {
              const mark = shown.get(slot);
              return (
                <td key={slot}>
                  <button
                    type="button"
                    data-saat={slot}
                    data-durum={mark}
                    aria-label={`${slotName(school, slot)}: ${mark ? names[mark] : 'açık'}`}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter' && event.key !== ' ') return;
                      event.preventDefault();
                      toggle([slot]);
                    }}
                  />
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
