import type { Block, Course, Doc, School } from './types.ts';

/** Haftalık saatin alışılmış bölünüşü: 5 saat için 2+2+1. */
export function spread(hours: number): number[] {
  const blocks: number[] = Array(Math.floor(hours / 2)).fill(2);
  return hours % 2 ? [...blocks, 1] : blocks;
}

/** `2+2+1` ya da `5`. Anlaşılmazsa `null`. */
export function parseBlocks(text: string): number[] | null {
  const parts = text.split(/[+,\s]+/).filter(Boolean).map(Number);
  if (parts.length === 0 || parts.some((part) => !Number.isInteger(part) || part < 1 || part > 40)) return null;
  return parts.length === 1 ? spread(parts[0]!) : parts;
}

/** `9-A Matematik` */
export const courseName = (course: Course) => `${course.siniflar.join('+')} ${course.ad}`;

export const courseHours = (course: Course) => course.dagilim.reduce((sum, hours) => sum + hours, 0);

export const slotName = (school: School, slot: number) => `${school.gunler[Math.floor(slot / school.saat)]} ${(slot % school.saat) + 1}. ders`;

const sameBlocks = (a: number[], b: number[]) => a.length === b.length && a.toSorted().every((hours, at) => hours === b.toSorted()[at]);

/** Dersi değiştirir. Blokları değiştiyse programdaki yerleri de silinir. */
export function setCourse(doc: Doc, id: number, course: Course): Doc {
  const old = doc.okul.dersler[id]!;
  const program = sameBlocks(old.dagilim, course.dagilim) ? doc.program : doc.program.filter((block) => block.ders !== id);
  return { okul: withPeople({ ...doc.okul, dersler: doc.okul.dersler.with(id, course) }), program };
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
  return { ...doc, okul: { ...doc.okul, dersler, [list]: renamed } };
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
  return { okul: { ...okul, gunler, saat, ogle, siniflar, ogretmenler }, program };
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
    if (at === 0 && !blocks && /s[ıi]n[ıi]f|[şs]ube/i.test(classes)) return;
    if (cells.length < 4) errors.push(`${at + 1}. satırda ${cells.length} sütun var, en az 4 olmalı.`);
    else if (!classes || !name) errors.push(`${at + 1}. satırda sınıf ya da ders adı boş.`);
    else if (!blocks) errors.push(`${at + 1}. satırdaki saat anlaşılmadı: "${hours}"`);
    else courses.push({ ad: name, siniflar: names(classes), ogretmenler: names(teachers), dagilim: blocks, ...(room && { derslik: room }) });
  });
  return { courses, errors };
}

const natural = new Intl.Collator('tr', { numeric: true });

export function sortClasses(school: School): School {
  return { ...school, siniflar: school.siniflar.toSorted((a, b) => natural.compare(a.ad, b.ad)) };
}

/** Dosyadan gelen verinin biçimi. Adların tutarlılığına çözücü bakar. */
export function readDoc(text: string): Doc {
  const file = JSON.parse(text) as Partial<Doc> & Partial<School>;
  const okul = (file.okul ?? file) as School;
  const lists = [okul.gunler, okul.siniflar, okul.ogretmenler, okul.dersler];
  if (!lists.every(Array.isArray) || typeof okul.saat !== 'number') throw new Error('Bu dosya bir çizelge dosyasına benzemiyor.');
  return { okul: { ...okul, derslikler: okul.derslikler ?? [] }, program: Array.isArray(file.program) ? file.program : [] };
}

export const emptyDoc: Doc = {
  okul: {
    gunler: ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'],
    saat: 8,
    ogle: 4,
    siniflar: [],
    ogretmenler: [],
    derslikler: [],
    dersler: [],
  },
  program: [],
};
