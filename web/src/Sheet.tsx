import { type KeyboardEvent, memo, type PointerEvent, useMemo, useRef, useState } from 'react';

import { t } from './dil.ts';
import { courseName, slotName } from './edit.ts';
import { short } from './mufredat.ts';
import { placeAt, rows, type Row, type Segment, shortName, type Side, tints } from './sheet.ts';
import { blockKey } from './store.ts';
import type { Block, Course, Doc, Place, School, Violation } from './types.ts';

interface Props {
  doc: Doc;
  side: Side;
  selected: number;
  places: Place[];
  moved: ReadonlySet<string>;
  violations: Violation[];
  select: (block: number | null) => void;
  move: (block: number, slot: number) => void;
  busy: boolean;
}

interface Drag {
  id: number;
  x: number;
  y: number;
  slot: number | null;
}

/** Çarşaf liste: satırlar öğretmenler ya da sınıflar, sütunlar haftanın bütün saatleri. */
export function Sheet({ doc, side, selected, places, moved, violations, select, move, busy }: Props) {
  const { okul: school, program } = doc;
  const list = useMemo(() => rows(school, program, side), [school, program, side]);
  const tint = useMemo(() => tints(school), [school]);
  const broken = useMemo(() => brokenSlots(violations, side), [violations, side]);
  const own = selected < 0 ? null : school.dersler[program[selected]!.ders]!;
  const slots = Array.from({ length: school.gunler.length * school.saat }, (_, slot) => slot);

  const table = useRef<HTMLTableElement>(null);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const target = drag && drag.slot !== null ? places.find((place) => place.yer === drag.slot) : undefined;

  const fit = (slot: number) => placeAt(places, slot, program[selected]!.boy)?.yer;

  const slotAt = (x: number): number | null => {
    const heads = table.current!.tHead!.rows[1]!.cells;
    for (let at = 0; at < slots.length; at++) {
      const box = heads[at]!.getBoundingClientRect();
      if (x >= box.left && x < box.right) return fit(at) ?? null;
    }
    return null;
  };

  const onPointerDown = (event: PointerEvent) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-blok]');
    if (!button || event.button !== 0 || busy || event.pointerType === 'touch') return;
    start.current = { id: Number(button.dataset.blok), x: event.clientX, y: event.clientY };
  };

  const onPointerMove = (event: PointerEvent) => {
    const from = start.current;
    if (!from) return;
    if (!drag) {
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) < 5) return;
      if (selected !== from.id) select(from.id);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setDrag({ id: from.id, x: event.clientX, y: event.clientY, slot: selected === from.id ? slotAt(event.clientX) : null });
  };

  const finish = (drop: boolean) => {
    if (drop && drag && drag.slot !== null) move(drag.id, drag.slot);
    start.current = null;
    // Bırakınca gelen tıklama seçimi bozmasın diye bir sonraki tura kadar beklenir.
    setTimeout(() => setDrag(null));
  };

  const onClick = (event: { target: EventTarget }) => {
    if (drag) return;
    const element = event.target as Element;
    const button = element.closest<HTMLElement>('[data-blok]');
    if (button) {
      const id = Number(button.dataset.blok);
      select(id === selected ? null : id);
      return;
    }
    const cell = element.closest<HTMLElement>('[data-hedef]');
    const slot = cell && fit(Number(cell.dataset.hedef));
    if (slot != null) move(selected, slot);
  };

  return (
    <div className="carsaf-kap">
      <table
        ref={table}
        className="carsaf"
        style={school.gunler.length * school.saat > 45 ? { minWidth: `${school.gunler.length * school.saat * 2}rem` } : undefined}
        data-secim={own ? '' : undefined}
        data-tasima={drag ? '' : undefined}
        onClick={onClick}
        onKeyDown={walk}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => finish(true)}
        onPointerCancel={() => finish(false)}
      >
        <caption className="gizli">{side === 'ogretmenler' ? t('Öğretmenlerin haftalık programı') : t('Sınıfların haftalık programı')}</caption>
        <colgroup>
          <col className="ad" />
          {slots.map((slot) => (
            <col key={slot} />
          ))}
          <col className="sayi" />
          {side === 'ogretmenler' && <col className="sayi" />}
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2} scope="col">
              {side === 'ogretmenler' ? t('Öğretmen') : t('Sınıf')}
            </th>
            {school.gunler.map((day) => (
              <th key={day} colSpan={school.saat} scope="colgroup" className="gun">
                {t(day)}
              </th>
            ))}
            <th rowSpan={2} scope="col" className="gun">
              {t('Saat')}
            </th>
            {side === 'ogretmenler' && (
              <th rowSpan={2} scope="col">
                {t('Boş')}
              </th>
            )}
          </tr>
          <tr>
            {slots.map((slot) => (
              <th key={slot} scope="col" className={edge(school, slot)} data-hedef-saat={drag?.slot === slot ? '' : undefined}>
                {(slot % school.saat) + 1}
                {school.zil && <time>{school.zil[slot % school.saat]?.[0]}</time>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map((row, at) => {
            const involved = own?.[side].includes(row.name) ?? false;
            return (
              <SheetRow
                key={row.name}
                row={row}
                school={school}
                side={side}
                tint={tint}
                selected={selected}
                first={at === 0 && selected < 0}
                targets={involved ? places : none}
                moved={moved}
                broken={broken.get(row.id) ?? nowhere}
                own={own}
                signature={signature(row, school, selected, own, involved ? places : none, moved, broken.get(row.id))}
              />
            );
          })}
        </tbody>
      </table>
      {drag && (
        <div className="surukle" style={{ translate: `${drag.x + 14}px ${drag.y + 12}px` }}>
          <b>{courseName(school.dersler[program[drag.id]!.ders]!)}</b>
          {target ? (
            <>
              {slotName(school, target.yer)}: {verdict(target)}
            </>
          ) : (
            t('Bir saatin üstüne bırak')
          )}
        </div>
      )}
    </div>
  );
}

const none: Place[] = [];
const nowhere: ReadonlySet<number> = new Set();


/** Bloğun o yere konunca ne olacağı. */
export function verdict(place: Place): string {
  if (place.engeller.length === 0) return t('boş');
  const closed = place.engeller.find((line) => /Kapali$/.test(line.tur));
  return closed ? closed.metin : t('dolu, koyarsan çakışır');
}

function brokenSlots(violations: Violation[], side: Side): Map<number, ReadonlySet<number>> {
  const found = new Map<number, Set<number>>();
  for (const { tur, no, yer } of violations) {
    const mine = side === 'ogretmenler' ? /^ogretmen/ : /^sinif/;
    if (yer === null || !mine.test(tur)) continue;
    found.set(no, (found.get(no) ?? new Set()).add(yer));
  }
  return found;
}

function edge(school: School, slot: number): string {
  const hour = slot % school.saat;
  return hour === 0 ? 'gun' : hour === school.ogle ? 'ogle' : '';
}

/** Seçili dersle sınıfı ya da öğretmeni ortak olanlar soluklaşmaz: çakışacak olanlar onlardır. */
const related = (a: Course, b: Course) => a.siniflar.some((name) => b.siniflar.includes(name)) || a.ogretmenler.some((name) => b.ogretmenler.includes(name));

/** Satırın çizimini değiştiren her şey. Aynıysa satır yeniden çizilmez. */
function signature(
  row: Row,
  school: School,
  selected: number,
  own: Course | null,
  targets: Place[],
  moved: ReadonlySet<string>,
  broken?: ReadonlySet<number>,
): string {
  const blocks = row.segments.flatMap((segment) => segment.blocks);
  return JSON.stringify([
    row.name,
    row.load,
    blocks.map(({ id, block }) => {
      const course = school.dersler[block.ders]!;
      return [id, blockKey(block), block.kilitli, moved.has(blockKey(block)), id === selected, own && related(own, course), course];
    }),
    [...row.closed],
    [...row.avoided],
    targets.map((place) => [place.yer, place.engeller.length > 0]),
    broken && [...broken],
    school.saat,
    school.ogle,
    school.gunler.length,
  ]);
}

interface RowProps {
  row: Row;
  school: School;
  side: Side;
  tint: ReturnType<typeof tints>;
  selected: number;
  first: boolean;
  targets: Place[];
  moved: ReadonlySet<string>;
  broken: ReadonlySet<number>;
  own: Course | null;
  signature: string;
}

const SheetRow = memo(
  function SheetRow({ row, school, side, tint, selected, first, targets, moved, broken, own }: RowProps) {
    const cells = [];
    const segments = new Map<number, Segment>(row.segments.map((segment) => [segment.start, segment]));
    const total = school.gunler.length * school.saat;
    for (let slot = 0; slot < total; ) {
      const segment = segments.get(slot);
      if (segment) {
        cells.push(
          <td key={slot} colSpan={segment.length} className={`dolu ${edge(school, slot)}`}>
            {segment.blocks.map((item, at) => (
              <Lesson
                key={item.id}
                {...item}
                school={school}
                side={side}
                tint={tint}
                selected={item.id === selected}
                related={own !== null && related(own, school.dersler[item.block.ders]!)}
                moved={moved.has(blockKey(item.block))}
                broken={segment.blocks.length > 1 || broken.has(item.block.yer)}
                first={first && row.segments[0] === segment && at === 0}
              />
            ))}
          </td>,
        );
        slot += segment.length;
        continue;
      }
      const place = targets.find((item) => item.yer === slot);
      const kind = row.closed.has(slot) ? 'kapali' : row.gaps.has(slot) ? 'bosluk' : row.avoided.has(slot) ? 'istemiyor' : '';
      cells.push(
        <td
          key={slot}
          className={`${kind} ${edge(school, slot)} ${broken.has(slot) ? 'bozuk' : ''}`}
          data-hedef={targets.length > 0 ? slot : undefined}
          data-uygun={place ? (place.engeller.length === 0 ? 'bos' : 'zor') : undefined}
        />,
      );
      slot += 1;
    }
    return (
      <tr data-secili={targets.length > 0 ? '' : undefined}>
        <th scope="row">
          <a href={`#${side}/${row.id}`}>{row.name}</a>
        </th>
        {cells}
        <td className="sayi gun">{row.load}</td>
        {side === 'ogretmenler' && <td className={`sayi ${row.gaps.size > 0 ? 'var' : ''}`}>{row.gaps.size || ''}</td>}
      </tr>
    );
  },
  (a, b) => a.signature === b.signature && a.side === b.side && a.first === b.first,
);

interface LessonProps {
  id: number;
  block: Block;
  school: School;
  side: Side;
  tint: ReturnType<typeof tints>;
  selected: boolean;
  related: boolean;
  moved: boolean;
  broken: boolean;
  first: boolean;
}

function Lesson({ id, block, school, side, tint, selected, related, moved, broken, first }: LessonProps) {
  const course = school.dersler[block.ders]!;
  const [label, extra] = side === 'ogretmenler' ? [course.siniflar.join('+'), short(course.ad)] : [short(course.ad), shortName(course.ogretmenler[0] ?? '')];
  const full = `${courseName(course)}, ${course.ogretmenler.join(', ')}, ${slotName(school, block.yer)}`;
  return (
    <button
      type="button"
      className="blok"
      data-blok={id}
      data-renk={tint(course)}
      data-ilgili={related ? '' : undefined}
      data-oynadi={moved ? '' : undefined}
      data-bozuk={broken ? '' : undefined}
      aria-pressed={selected}
      aria-label={`${full}${block.kilitli ? `, ${t('kilitli')}` : ''}`}
      title={full}
      tabIndex={selected || first ? 0 : -1}
    >
      {block.kilitli && <Lock />}
      <span>{label}</span>
      {block.boy > 1 && <small>{extra}</small>}
    </button>
  );
}

export function Lock() {
  return (
    <svg className="kilit" viewBox="0 0 8 10" aria-hidden="true">
      <path d="M1 4h6v5H1z" fill="currentColor" />
      <path d="M2.2 4V2.8a1.8 1.8 0 0 1 3.6 0V4" fill="none" stroke="currentColor" />
    </svg>
  );
}

/** Oklarla bloktan bloğa geçilir, sekme tuşu tablonun dışına çıkar. */
function walk(event: KeyboardEvent<HTMLTableElement>): void {
  const from = event.target as HTMLElement;
  if (!from.matches('[data-blok]')) return;
  const row = from.closest('tr')!;
  const buttons = (line: Element | null) => [...(line?.querySelectorAll<HTMLElement>('[data-blok]') ?? [])];
  let next: HTMLElement | undefined;
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    const own = buttons(row);
    next = own[own.indexOf(from) + (event.key === 'ArrowRight' ? 1 : -1)];
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const step = event.key === 'ArrowDown' ? 'nextElementSibling' : 'previousElementSibling';
    const middle = (element: Element) => element.getBoundingClientRect().left + element.clientWidth / 2;
    let line = row[step];
    while (line && buttons(line).length === 0) line = line[step];
    next = buttons(line).sort((a, b) => Math.abs(middle(a) - middle(from)) - Math.abs(middle(b) - middle(from)))[0];
  } else {
    return;
  }
  event.preventDefault();
  if (!next) return;
  from.tabIndex = -1;
  next.tabIndex = 0;
  next.focus();
}
