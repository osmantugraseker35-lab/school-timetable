import { gradeOf } from './edit.ts';
import { short } from './mufredat.ts';
import type { Block, Course, Place, School } from './types.ts';

export type Side = 'ogretmenler' | 'siniflar';

/** Satırda yan yana duran saatler. Çakışan bloklar aynı parçada toplanır. */
export interface Segment {
  start: number;
  length: number;
  blocks: { id: number; block: Block }[];
}

export interface Row {
  id: number;
  name: string;
  load: number;
  segments: Segment[];
  closed: ReadonlySet<number>;
  avoided: ReadonlySet<number>;
  /** Aynı gün iki ders arasında boş kalan saatler. */
  gaps: ReadonlySet<number>;
}

export function rows(school: School, table: Block[], side: Side): Row[] {
  const byName = new Map<string, Segment['blocks']>();
  const loads = new Map<string, number>();
  for (const course of school.dersler) {
    const hours = course.dagilim.reduce((sum, length) => sum + length, 0);
    for (const name of course[side]) loads.set(name, (loads.get(name) ?? 0) + hours);
  }
  table.forEach((block, id) => {
    for (const name of school.dersler[block.ders]?.[side] ?? []) {
      const own = byName.get(name);
      if (own) own.push({ id, block });
      else byName.set(name, [{ id, block }]);
    }
  });
  return school[side].map((person, id) => {
    const segments = join(byName.get(person.ad) ?? []);
    return {
      id,
      name: person.ad,
      load: loads.get(person.ad) ?? 0,
      segments,
      closed: new Set(person.kapali),
      avoided: new Set('istemedigi' in person ? person.istemedigi : []),
      gaps: side === 'ogretmenler' ? gaps(segments, school.saat) : new Set(),
    };
  });
}

function join(blocks: Segment['blocks']): Segment[] {
  const segments: Segment[] = [];
  for (const item of blocks.toSorted((a, b) => a.block.yer - b.block.yer)) {
    const { yer, boy } = item.block;
    const last = segments.at(-1);
    if (last && yer < last.start + last.length) {
      last.blocks.push(item);
      last.length = Math.max(last.length, yer + boy - last.start);
    } else {
      segments.push({ start: yer, length: boy, blocks: [item] });
    }
  }
  return segments;
}

function gaps(segments: Segment[], hours: number): Set<number> {
  const found = new Set<number>();
  segments.forEach((segment, at) => {
    const next = segments[at + 1];
    if (!next || Math.floor(next.start / hours) !== Math.floor(segment.start / hours)) return;
    for (let slot = segment.start + segment.length; slot < next.start; slot++) found.add(slot);
  });
  return found;
}

/** Gösterilen saate konacak blok nerede başlar: orada başlayamıyorsa orayı kaplayan en geç yerde. */
export function placeAt(places: Place[], slot: number, length: number): Place | undefined {
  return places.find((place) => place.yer === slot) ?? places.findLast((place) => place.yer < slot && slot < place.yer + length);
}

const NAMELESS = /^(.+) (öğretmeni|teacher) (\d+)$/;

/** Adı daha yazılmamış öğretmen: `Türk Dili ve Edebiyatı öğretmeni 2` → `TDE öğretmeni 2` */
export const rowName = (name: string) => name.replace(NAMELESS, (_, branch: string, word, number) => `${short(branch)} ${word} ${number}`);

/** `Vildan Koç` → `V. Koç`, `Fizik öğretmeni 2` → `Fiz 2` */
export function shortName(name: string): string {
  const nameless = NAMELESS.exec(name);
  if (nameless) return `${short(nameless[1]!)} ${nameless[3]}`;
  const parts = name.split(' ');
  return parts.length > 1 ? `${parts[0]![0]}. ${parts.at(-1)}` : name;
}

/** Renkler sınıfın düzeyine göre verilir. */
export function tints(school: School): (course: Course) => number {
  const grades = [...new Set(school.siniflar.map((item) => gradeOf(item.ad) ?? 99))].sort((a, b) => a - b);
  return (course) => Math.max(0, grades.indexOf(gradeOf(course.siniflar[0] ?? '') ?? 99)) % 8;
}
