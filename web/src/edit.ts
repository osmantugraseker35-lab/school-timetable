import { t } from './dil.ts';
import type { Block, Course, Doc, School, SchoolClass } from './types.ts';
import { fitBells, ring, usual } from './zil.ts';

/** Haftalık saatin alışılmış bölünüşü: 5 saat için 2+2+1. Günler ikişer saate yetmezse bloklar uzar. */
export function spread(hours: number, days = 5): number[] {
  if (hours <= days * 2) return [...Array<number>(Math.floor(hours / 2)).fill(2), ...(hours % 2 ? [1] : [])];
  return Array.from({ length: days }, (_, day) => Math.floor(hours / days) + (day < hours % days ? 1 : 0));
}

/** `2+2+1` ya da `5`. Anlaşılmazsa `null`. */
export function parseBlocks(text: string, days = 5): number[] | null {
  const parts = text.split(/[+,\s]+/).filter(Boolean).map(Number);
  if (parts.length === 0 || parts.some((part) => !Number.isInteger(part) || part < 1 || part > 40)) return null;
  return parts.length === 1 ? spread(parts[0]!, days) : parts;
}

/** Bloklar bu okulun haftasına sığmıyorsa nedeni. */
export function blockProblem({ gunler, saat, ogle = 0 }: School, blocks: number[]): string | null {
  const longest = Math.max(ogle, saat - ogle);
  if (blocks.length > gunler.length) return t('Haftada {0} gün var, ders en çok {0} parçaya bölünür', gunler.length);
  return blocks.some((length) => length > longest) ? t('Art arda en çok {0} saat konabilir', longest) : null;
}

/** Bir saat ekler. Tek kalan saat varsa onu ikiye tamamlar, yoksa boş bir güne koyar. */
export function moreHours(blocks: number[], days: number): number[] {
  const single = blocks.indexOf(1);
  if (single >= 0) return blocks.with(single, 2);
  if (blocks.length < days) return [...blocks, 1];
  const least = blocks.lastIndexOf(Math.min(...blocks));
  return blocks.with(least, blocks[least]! + 1).sort((a, b) => b - a);
}

export function fewerHours(blocks: number[]): number[] {
  const least = blocks.lastIndexOf(Math.min(...blocks));
  if (blocks[least]! > 1) return blocks.with(least, blocks[least]! - 1);
  return blocks.length > 1 ? blocks.toSpliced(least, 1) : blocks;
}

/** Sınıfın düzeyi: `10-B` için 10, hazırlık için 0. */
export function gradeOf(name: string): number | null {
  const digits = /^\d+/.exec(name)?.[0];
  return digits ? Number(digits) : /^(h(z|az)|prep)/i.test(name) ? 0 : null;
}

/** `9-A Matematik` */
export const courseName = (course: Course) => `${course.siniflar.join('+')} ${course.ad}`;

export const courseHours = (course: Course) => course.dagilim.reduce((sum, hours) => sum + hours, 0);

export const slotName = (school: School, slot: number) => `${t(school.gunler[Math.floor(slot / school.saat)]!)} ${t('{0}. ders', (slot % school.saat) + 1)}`;

/** Dersin yeni bloklarına uyan yerler kalır. Kısalan blok yerinde kısalır, karşılığı olmayanın yeri silinir. */
function keepPlaces(program: Block[], id: number, blocks: number[]): Block[] {
  const left = [...blocks];
  const own = program.filter((block) => block.ders === id);
  const kept = new Map<Block, number>();
  const take = (block: Block, at: number) => at >= 0 && kept.set(block, left.splice(at, 1)[0]!);
  for (const block of own) take(block, left.indexOf(block.boy));
  for (const block of own) if (!kept.has(block)) take(block, left.findIndex((length) => length < block.boy));
  if (own.every((block) => kept.get(block) === block.boy)) return program;
  return program.flatMap((block) => (block.ders !== id ? block : kept.has(block) ? { ...block, boy: kept.get(block)! } : []));
}

export function setCourse(doc: Doc, id: number, course: Course): Doc {
  return {
    okul: withPeople({ ...doc.okul, dersler: doc.okul.dersler.with(id, course) }),
    program: keepPlaces(doc.program, id, course.dagilim),
  };
}

export function addCourses(doc: Doc, courses: Course[]): Doc {
  return { ...doc, okul: withPeople({ ...doc.okul, dersler: [...doc.okul.dersler, ...courses] }) };
}

export function removeCourses(doc: Doc, gone: (course: Course) => boolean): Doc {
  const moved = new Map<number, number>();
  const dersler = doc.okul.dersler.filter((course, id) => {
    if (gone(course)) return false;
    moved.set(id, moved.size);
    return true;
  });
  const program = doc.program.flatMap((block) => (moved.has(block.ders) ? [{ ...block, ders: moved.get(block.ders)! }] : []));
  return { okul: { ...doc.okul, dersler }, program };
}

/** Derslerde adı geçip listede olmayan sınıfı, öğretmeni ve dersliği ekler. */
function withPeople(school: School): School {
  const missing = <T extends { ad: string }>(list: T[], names: string[], make: (ad: string) => T): T[] => {
    const known = new Set(list.map((item) => item.ad));
    const fresh = [...new Set(names)].filter((name) => !known.has(name));
    return fresh.length > 0 ? [...list, ...fresh.map(make)] : list;
  };
  const { dersler } = school;
  return {
    ...school,
    siniflar: missing(school.siniflar, dersler.flatMap((course) => course.siniflar), (ad) => ({ ad })),
    ogretmenler: missing(school.ogretmenler, dersler.flatMap((course) => course.ogretmenler), (ad) => ({ ad })),
    derslikler: missing(school.derslikler, dersler.flatMap((course) => course.derslik ?? []), (ad) => ({ ad, adet: 1 })),
  };
}

export type People = 'siniflar' | 'ogretmenler' | 'derslikler';

/** Adı değişen sınıfın, öğretmenin ya da dersliğin dersleri de yeni adı kullanır. */
export function rename(doc: Doc, list: People, from: string, to: string): Doc {
  const swap = (names: string[]) => names.map((name) => (name === from ? to : name));
  const dersler = doc.okul.dersler.map((course) => {
    if (list === 'derslikler') return course.derslik === from ? { ...course, derslik: to } : course;
    return course[list].includes(from) ? { ...course, [list]: swap(course[list]) } : course;
  });
  const renamed = doc.okul[list].map((item) => (item.ad === from ? { ...item, ad: to } : item));
  const nobet = list === 'ogretmenler' ? doc.okul.nobet?.map((duty) => ({ ...duty, gunler: duty.gunler.map(swap) })) : doc.okul.nobet;
  return { ...doc, okul: { ...doc.okul, dersler, nobet, [list]: renamed } };
}

/** Sınıf dersleriyle birlikte gider. Öğretmenin dersleri öğretmensiz kalır. */
export function removePerson(doc: Doc, list: 'siniflar' | 'ogretmenler', ad: string): Doc {
  const next = list === 'siniflar' ? removeCourses(doc, (course) => course.siniflar.every((name) => name === ad)) : doc;
  const drop = (names: string[]) => names.filter((name) => name !== ad);
  const dersler = next.okul.dersler.map((course) => (course[list].includes(ad) ? { ...course, [list]: drop(course[list]) } : course));
  const nobet = next.okul.nobet?.map((duty) => ({ ...duty, gunler: duty.gunler.map(drop) }));
  return { ...next, okul: { ...next.okul, dersler, nobet, [list]: next.okul[list].filter((item) => item.ad !== ad) } };
}

/** Haftanın düzeni değişince saat numaraları kayar, her şey kendi gününde ve saatinde kalır. */
export function resize(doc: Doc, gunler: string[], saat: number, ogle: number | undefined): Doc {
  const { okul } = doc;
  const move = (slot: number) => {
    const day = gunler.indexOf(okul.gunler[Math.floor(slot / okul.saat)]!);
    const hour = slot % okul.saat;
    return day >= 0 && hour < saat ? day * saat + hour : null;
  };
  const slots = (list: number[] | undefined) => list?.flatMap((slot) => move(slot) ?? []);
  const program = doc.program.flatMap((block): Block[] => {
    const yer = move(block.yer);
    const end = yer === null ? 0 : (yer % saat) + block.boy;
    const crosses = ogle !== undefined && yer !== null && yer % saat < ogle && end > ogle;
    return yer === null || end > saat || crosses ? [] : [{ ...block, yer }];
  });
  const siniflar = okul.siniflar.map((item) => ({ ...item, kapali: slots(item.kapali) }));
  const ogretmenler = okul.ogretmenler.map((item) => ({ ...item, kapali: slots(item.kapali), istemedigi: slots(item.istemedigi) }));
  const nobet = okul.nobet?.map((duty) => ({ ...duty, gunler: gunler.map((day) => duty.gunler[okul.gunler.indexOf(day)] ?? []) }));
  const zil = okul.zil && fitBells(okul.zil, okul.ogle, saat, ogle);
  const tercih = okul.tercih && Object.fromEntries(Object.entries(okul.tercih).map(([ad, wish]) => [ad, Array.isArray(wish) ? slots(wish)! : wish]));
  return { okul: { ...okul, gunler, saat, ogle, zil, siniflar, ogretmenler, nobet, tercih }, program };
}

/** Sınıfın gün gün son dersi. Arada kapalı saat varsa o sayılmaz. */
export function dayCounts({ gunler, saat }: School, { kapali = [] }: Pick<SchoolClass, 'kapali'>): number[] {
  const closed = new Set(kapali);
  return gunler.map((_, day) => {
    let count = saat;
    while (count > 0 && closed.has(day * saat + count - 1)) count--;
    return count;
  });
}

/** Seçilen sınıfların gün gün ders sayısını değiştirir. Okulun günü en uzun güne göre uzar ya da kısalır. */
export function setDays(doc: Doc, chosen: (item: SchoolClass) => boolean, counts: number[]): Doc {
  const { gunler, saat: before, ogle } = doc.okul;
  const lunch = (hours: number) => (ogle && ogle < hours ? ogle : undefined);
  const lengths = new Map(doc.okul.siniflar.map((item) => [item.ad, chosen(item) ? counts : dayCounts(doc.okul, item)]));
  const saat = Math.max(1, ...[...lengths.values()].flat(), ...(lengths.size === 0 ? counts : []));
  const next = saat === before ? doc : resize(doc, gunler, saat, lunch(saat));
  const siniflar = next.okul.siniflar.map((item, at) => {
    const old = dayCounts(doc.okul, doc.okul.siniflar[at]!);
    const own = lengths.get(item.ad)!;
    const within = (item.kapali ?? []).filter((slot) => slot % saat < Math.min(old[Math.floor(slot / saat)]!, own[Math.floor(slot / saat)]!));
    const after = own.flatMap((count, day) => Array.from({ length: saat - count }, (_, hour) => day * saat + count + hour));
    return { ...item, kapali: [...within, ...after].sort((a, b) => a - b) };
  });
  return { ...next, okul: { ...next.okul, siniflar } };
}

export interface Pasted {
  courses: Course[];
  errors: string[];
}

/** Excel'den yapıştırılan satırlar: sınıf, ders, öğretmen, saat ve istenirse derslik. */
export function parsePasted(text: string): Pasted {
  const courses: Course[] = [];
  const errors: string[] = [];
  // Bölü işareti ayırmaz: çoğu okul şubeyi 9/A diye yazar.
  const names = (cell: string) => cell.split(/\s*[+,]\s*/).filter(Boolean);
  text.split(/\r?\n/).forEach((line, at) => {
    if (!line.trim()) return;
    const cells = line.split(line.includes('\t') ? '\t' : ';').map((cell) => cell.trim().replace(/\s+/g, ' '));
    const [classes = '', name = '', teachers = '', hours = '', room = ''] = cells;
    const blocks = parseBlocks(hours);
    if (at === 0 && !blocks && /s[ıi]n[ıi]f|[şs]ube|class/i.test(classes)) return;
    if (cells.length < 4) errors.push(t('{0}. satırda {1} sütun var, en az 4 olmalı.', at + 1, cells.length));
    else if (!classes || !name) errors.push(t('{0}. satırda sınıf ya da ders adı boş.', at + 1));
    else if (!blocks) errors.push(t('{0}. satırdaki saat anlaşılmadı: "{1}"', at + 1, hours));
    else courses.push({ ad: name, siniflar: names(classes), ogretmenler: names(teachers), dagilim: blocks, ...(room && { derslik: room }) });
  });
  return { courses, errors };
}

export const natural = new Intl.Collator('tr', { numeric: true });

export function sortClasses(school: School): School {
  return { ...school, siniflar: school.siniflar.toSorted((a, b) => natural.compare(a.ad, b.ad)) };
}

/** Dosyadan gelen verinin biçimi. Adların tutarlılığına çözücü bakar. */
export function readDoc(text: string): Doc {
  const file = JSON.parse(text) as Partial<Doc> & Partial<School>;
  if ((file as { tur?: unknown }).tur === 'ogrenci') throw new Error(t('Bu bir öğrenci programı. Üstten “Kendi programım”ı seçip oradan aç.'));
  const okul = (file.okul ?? file) as School;
  const lists = [okul.gunler, okul.siniflar, okul.ogretmenler, okul.dersler];
  if (!lists.every(Array.isArray) || typeof okul.saat !== 'number') throw new Error(t('Bu dosya bir çizelge dosyasına benzemiyor.'));
  return { okul: { ...okul, derslikler: okul.derslikler ?? [] }, program: Array.isArray(file.program) ? file.program : [] };
}

export const emptyDoc: Doc = {
  okul: {
    gunler: ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'],
    saat: 8,
    ogle: 4,
    zil: ring(8, 4, usual),
    siniflar: [],
    ogretmenler: [],
    derslikler: [],
    dersler: [],
  },
  program: [],
};
