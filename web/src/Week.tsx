import { type PointerEvent, useMemo, useRef, useState } from 'react';

import { courseName, slotName } from './edit.ts';
import { verdict } from './Sheet.tsx';
import { branchOf } from './mufredat.ts';
import { placeAt, type Side, tints } from './sheet.ts';
import type { Block, Course, Doc, Place } from './types.ts';

export type Mark = 'kapali' | 'istemiyor';
/** Tıklayınca ders mi taşınır, saat mi işaretlenir. */
export type Mode = 'tasi' | Mark;

const names: Record<Mark, string> = { kapali: 'kapalı', istemiyor: 'istemiyor' };
export const shortDays: Record<string, string> = { Pazartesi: 'Pzt', Salı: 'Sal', Çarşamba: 'Çar', Perşembe: 'Per', Cuma: 'Cum', Cumartesi: 'Cmt', Pazar: 'Paz' };

interface Props {
  doc: Doc;
  side: Side;
  name: string;
  mode: Mode;
  marks: ReadonlyMap<number, Mark>;
  paint: (marks: Map<number, Mark>) => void;
  selected: number;
  places: Place[];
  busy: boolean;
  select: (block: number | null) => void;
  move: (slot: number) => void;
}

/** Bir sınıfın ya da öğretmenin haftası: günler sütun, dersler satır. Dersler buradan taşınır, saatler buradan kapatılır. */
export function Week({ doc, side, name, mode, marks, paint, selected, places, busy, select, move }: Props) {
  const { okul: school, program } = doc;
  const tint = useMemo(() => {
    if (side === 'ogretmenler') return tints(school);
    // Bir sınıfın bütün dersleri aynı düzeyde, renkler burada branşı gösterir.
    const key = (ad: string) => branchOf(ad) ?? ad;
    const own = [...new Set(school.dersler.filter((course) => course.siniflar.includes(name)).map((course) => key(course.ad)))];
    return (course: Course) => own.indexOf(key(course.ad)) % 8;
  }, [school, side, name]);
  const [draft, setDraft] = useState<Map<number, Mark> | null>(null);
  const erasing = useRef(false);
  const shown = draft ?? marks;
  const painting = mode !== 'tasi';
  const chosen = selected >= 0 ? program[selected] : undefined;

  const lessons = new Map<number, { id: number; block: Block }[]>();
  program.forEach((block, id) => {
    if (!school.dersler[block.ders]?.[side].includes(name)) return;
    for (let slot = block.yer; slot < block.yer + block.boy; slot++) lessons.set(slot, [...(lessons.get(slot) ?? []), { id, block }]);
  });

  const brush = (from: ReadonlyMap<number, Mark>, slot: number) => {
    const next = new Map(from);
    if (erasing.current) next.delete(slot);
    else if (painting) next.set(slot, mode);
    return next;
  };
  const toggle = (group: number[]) => {
    if (!painting) return;
    const next = new Map(marks);
    const erase = group.every((slot) => marks.get(slot) === mode);
    for (const slot of group) erase ? next.delete(slot) : next.set(slot, mode);
    paint(next);
  };
  const slotOf = (event: PointerEvent) => {
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-saat]');
    return cell && event.currentTarget.contains(cell) ? Number(cell.dataset.saat) : null;
  };
  const head = (label: React.ReactNode, title: string, group: number[]) =>
    painting ? (
      <button type="button" className="bag" title={title} onClick={() => toggle(group)}>
        {label}
      </button>
    ) : (
      label
    );
  const days = school.gunler.map((_, day) => day);
  const hours = Array.from({ length: school.saat }, (_, hour) => hour);

  return (
    <table
      className="haftalik"
      data-boya={painting ? '' : undefined}
      data-secim={chosen ? '' : undefined}
      onPointerDown={(event) => {
        const slot = painting ? slotOf(event) : null;
        if (slot === null || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        erasing.current = marks.get(slot) === mode;
        setDraft(brush(marks, slot));
      }}
      onPointerMove={(event) => {
        const slot = draft && slotOf(event);
        if (slot !== null && draft && (erasing.current ? draft.has(slot) : draft.get(slot) !== mode)) setDraft(brush(draft, slot));
      }}
      onPointerUp={() => {
        if (draft) paint(draft);
        setDraft(null);
      }}
      onPointerCancel={() => setDraft(null)}
    >
      <caption className="gizli">{name} haftalık programı</caption>
      <thead>
        <tr>
          <td />
          {school.gunler.map((day, at) => (
            <th key={day} scope="col">
              {head(
                <>
                  <span className="uzun">{day}</span>
                  <span className="kisa">{shortDays[day] ?? day}</span>
                </>,
                'Bütün günü işaretle ya da sil',
                hours.map((hour) => at * school.saat + hour),
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {hours.map((hour) => (
          <tr key={hour} className={hour === school.ogle ? 'ogle' : undefined}>
            <th scope="row">
              {head(hour + 1, 'Bu saati bütün günlerde işaretle ya da sil', days.map((day) => day * school.saat + hour))}
              {school.zil?.[hour] && <time>{school.zil[hour][0]}</time>}
            </th>
            {days.map((day) => {
              const slot = day * school.saat + hour;
              const mark = shown.get(slot);
              const here = lessons.get(slot) ?? [];
              const first = here.find((item) => item.id === selected) ?? here[0];
              const course = first && school.dersler[first.block.ders]!;
              const goal = chosen && first?.id !== selected ? placeAt(places, slot, chosen.boy) : undefined;
              const text = course ? (side === 'ogretmenler' ? [course.siniflar.join('+'), course.ad] : [course.ad, course.ogretmenler.join(', ')]) : [];
              const label = [
                slotName(school, slot),
                ...here.map(({ block }) => school.dersler[block.ders]!).map((item) => `${courseName(item)}, ${item.ogretmenler.join(', ') || 'öğretmeni yok'}`),
                mark && names[mark],
                goal && `buraya taşı: ${verdict(goal)}`,
              ];
              return (
                <td key={day}>
                  <button
                    type="button"
                    data-saat={slot}
                    data-durum={mark}
                    data-renk={course && tint(course)}
                    data-devam={first && first.block.yer !== slot ? '' : undefined}
                    data-bozuk={here.length > 1 || (first && mark === 'kapali') ? '' : undefined}
                    data-uygun={goal ? (goal.engeller.length === 0 ? 'bos' : 'zor') : undefined}
                    aria-pressed={!painting && first ? first.id === selected : undefined}
                    aria-label={label.filter(Boolean).join(': ')}
                    disabled={!painting && (busy || (!first && !goal))}
                    title={goal ? verdict(goal) : undefined}
                    onClick={() => {
                      if (painting) return;
                      if (goal) move(goal.yer);
                      // Çakışan derslerde her tıklama sıradakini seçer.
                      else if (first) select(here[here.findIndex((item) => item.id === selected) + 1]?.id ?? null);
                    }}
                    onKeyDown={(event) => {
                      if (!painting || (event.key !== 'Enter' && event.key !== ' ')) return;
                      event.preventDefault();
                      toggle([slot]);
                    }}
                  >
                    {here.length > 1 ? (
                      here.map(({ id, block }) => (
                        <span key={id}>{side === 'ogretmenler' ? courseName(school.dersler[block.ders]!) : `${school.dersler[block.ders]!.ad}, ${school.dersler[block.ders]!.ogretmenler.join(', ')}`}</span>
                      ))
                    ) : (
                      first?.block.yer === slot && (
                        <>
                          <b>{text[0]}</b>
                          <span>{text[1]}</span>
                        </>
                      )
                    )}
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
