import type { Doc, Duty, School } from './types.ts';

/** Öğretmenlerin gün gün ders sayısı. */
export function lessonsPerDay({ okul, program }: Doc): Map<string, number[]> {
  const counts = new Map(okul.ogretmenler.map((teacher) => [teacher.ad, okul.gunler.map(() => 0)]));
  for (const block of program) {
    for (const name of okul.dersler[block.ders]?.ogretmenler ?? []) counts.get(name)![Math.floor(block.yer / okul.saat)]! += block.boy;
  }
  return counts;
}

export function dutyCounts({ nobet = [], ogretmenler }: School): Map<string, number> {
  const counts = new Map(ogretmenler.map((teacher) => [teacher.ad, 0]));
  for (const name of nobet.flatMap((duty) => duty.gunler.flat())) counts.set(name, (counts.get(name) ?? 0) + 1);
  return counts;
}

/** Nöbet o gün dersi olan ama az olan öğretmene yazılır, herkese eşit düşer. Elle yazılanlar yerinde kalır. */
export function fillDuties(doc: Doc): Doc {
  const { okul } = doc;
  const lessons = lessonsPerDay(doc);
  const counts = dutyCounts(okul);
  const people = okul.ogretmenler.filter((teacher) => !teacher.nobetsiz);
  const shut = new Map(people.map((teacher) => {
    const closed = new Set(teacher.kapali);
    return [teacher.ad, okul.gunler.map((_, day) => Array.from({ length: okul.saat }, (_, hour) => day * okul.saat + hour).every((slot) => closed.has(slot)))];
  }));
  const nobet: Duty[] = (okul.nobet ?? []).map((duty) => ({ ...duty, gunler: okul.gunler.map((_, day) => (duty.gunler[day] ?? []).slice(0, duty.kisi)) }));

  const price = (name: string, day: number) => {
    const today = lessons.get(name)![day]!;
    return 100 * counts.get(name)! + (today === 0 ? 60 : today);
  };
  const free = (day: number) => {
    const busy = new Set(nobet.flatMap((duty) => duty.gunler[day]!));
    return people.filter((teacher) => !busy.has(teacher.ad) && !shut.get(teacher.ad)![day]).map((teacher) => teacher.ad);
  };
  // Seçeneği az olan günden başlanır.
  const days = okul.gunler.map((_, day) => day).sort((a, b) => free(a).length - free(b).length);
  for (let round = 0; round < Math.max(0, ...nobet.map((duty) => duty.kisi)); round++) {
    for (const duty of nobet) {
      for (const day of days) {
        const names = duty.gunler[day]!;
        if (names.length > round || names.length >= duty.kisi) continue;
        const best = free(day).sort((a, b) => price(a, day) - price(b, day))[0];
        if (best === undefined) continue;
        names.push(best);
        counts.set(best, counts.get(best)! + 1);
      }
    }
  }
  return { ...doc, okul: { ...okul, nobet } };
}
