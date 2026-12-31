import { courseName, slotName } from './edit.ts';
import type { Course, Doc, Violation } from './types.ts';

const people = { ogretmen: 'ogretmenler', ogretmenKapali: 'ogretmenler', sinif: 'siniflar', sinifKapali: 'siniflar', sinifBosluk: 'siniflar', derslik: 'derslikler' } as const;

/** Programdaki sorunlar, kimin hangi saatte neyi çakışıyorsa öyle. Art arda gelen saatler tek satırda yazar. */
export function warnings({ okul, program }: Doc, violations: Violation[]): string[] {
  const at = (slot: number) => program.filter((block) => slot >= block.yer && slot < block.yer + block.boy).map((block) => okul.dersler[block.ders]!);
  const label = (course: Course, inClass: boolean) => (inClass ? `${course.ad}${course.ogretmenler.length > 0 ? ` (${course.ogretmenler.join(', ')})` : ''}` : courseName(course));

  const lines = new Map<string, { slots: number[]; text: (when: string) => string }>();
  for (const { tur, no, yer, metin } of violations) {
    const list = people[tur as keyof typeof people];
    let text: (when: string) => string;
    let key = `${tur} ${no}`;
    if (tur === 'ders') {
      text = () => `${courseName(okul.dersler[no]!)}: programda yeri olmayan saati var`;
    } else if (tur === 'dagilim') {
      text = () => `${courseName(okul.dersler[no]!)}: aynı güne iki kez konmuş`;
    } else if (list && yer !== null) {
      const name = okul[list][no]!.ad;
      const lessons = at(yer).filter((course) => (list === 'derslikler' ? course.derslik === name : course[list].includes(name)));
      const names = [...new Set(lessons.map((course) => label(course, list === 'siniflar')))].join(' ile ');
      key += ` ${Math.floor(yer / okul.saat)} ${names}`;
      if (tur === 'sinifBosluk') text = (when) => `${name}, ${when}: boş kalıyor`;
      else if (tur === 'ogretmenKapali') text = (when) => `${name}, ${when}: gelemediği saatte ${names} var`;
      else if (tur === 'sinifKapali') text = (when) => `${name}, ${when}: ders yapılmayan saatte ${names} var`;
      else text = (when) => `${name}, ${when}: ${names} aynı saatte`;
    } else {
      text = (when) => (when ? `${metin} (${when})` : metin);
    }
    const line = lines.get(key) ?? lines.set(key, { slots: [], text }).get(key)!;
    if (yer !== null && !line.slots.includes(yer)) line.slots.push(yer);
  }
  return [...lines.values()].map(({ slots, text }) => {
    if (slots.length === 0) return text('');
    slots.sort((a, b) => a - b);
    const [first, last] = [slots[0]!, slots.at(-1)!];
    const day = okul.gunler[Math.floor(first / okul.saat)];
    const hours = slots.map((slot) => (slot % okul.saat) + 1);
    if (Math.floor(last / okul.saat) !== Math.floor(first / okul.saat)) return text(slotName(okul, first));
    return text(`${day} ${last - first === slots.length - 1 && slots.length > 2 ? `${hours[0]}-${hours.at(-1)}` : hours.join(' ve ')}. ders`);
  });
}

/** Öğretmenin aynı anda birden çok derste göründüğü saatlerin sayısı. */
export function clashes({ okul, program }: Doc, teacher: string): number {
  const taken = new Map<number, number>();
  for (const block of program) {
    if (!okul.dersler[block.ders]?.ogretmenler.includes(teacher)) continue;
    for (let slot = block.yer; slot < block.yer + block.boy; slot++) taken.set(slot, (taken.get(slot) ?? 0) + 1);
  }
  return [...taken.values()].filter((count) => count > 1).length;
}
