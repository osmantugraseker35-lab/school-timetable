/** Öğrencinin kendi programı. Okulun programından ayrı tutulur, ayrı saklanır. */
import { t } from './dil.ts';
import { courseHours } from './edit.ts';
import { KINDS, lessonsOf } from './mufredat.ts';
import type { Bell, Doc } from './types.ts';
import { clock, fitBells, minutes, rhythm, ring, span, timeWarnings, usual } from './zil.ts';

export const WEEK = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const COLORS = ['yeşil', 'turuncu', 'mavi', 'mor', 'kırmızı', 'turkuaz', 'sarı', 'eflatun'];
export const TYPES = { kurs: 'Kurs', etut: 'Etüt', calisma: 'Ders çalışma', spor: 'Spor', serbest: 'Serbest zaman' } as const;
export type Type = keyof typeof TYPES;

export interface Lesson {
  no: number;
  ad: string;
  renk: number;
  /** Haftada kaç saat olduğu. */
  saat: number;
  ogretmen?: string;
  derslik?: string;
}

/** Okulda bir dersin bir saati. */
export interface Placed {
  gun: string;
  saat: number;
  ders: number;
  /** Yalnızca bu saate yazılanlar. Boşsa dersin öğretmeni ve dersliği geçerli. */
  ogretmen?: string;
  derslik?: string;
  not?: string;
}

/** Okul dışında saati elle yazılan iş. */
export interface Extra {
  no: number;
  gun: string;
  bas: number;
  bit: number;
  tur: Type;
  ad: string;
  /** Programın önerdiği, henüz elle dokunulmamış çalışma saati. */
  oneri?: boolean;
}

export interface Student {
  tur: 'ogrenci';
  ad: string;
  okulTuru: string;
  duzey: number;
  alan: string;
  gunler: string[];
  ogle: number;
  /** Tablonun satırları. */
  zil: Bell[];
  /** Satır sayısından az dersi olan günler. */
  gunSaat: Record<string, number>;
  dersler: Lesson[];
  yerler: Placed[];
  disi: Extra[];
}

/** Yanlışlıkla yazılan dev bir sayı sayfayı kilitlemesin diye. */
export const MAX_HOURS = 200;

export const emptyStudent: Student = {
  tur: 'ogrenci',
  ad: '',
  okulTuru: '',
  duzey: 0,
  alan: '',
  gunler: WEEK.slice(0, 5),
  ogle: 4,
  zil: ring(8, 4, usual),
  gunSaat: {},
  dersler: [],
  yerler: [],
  disi: [],
};

export const nextNo = (items: { no: number }[]) => items.reduce((max, item) => Math.max(max, item.no), 0) + 1;

/** Haftalık toplam beş güne bölünür: ilkokulda 6, ortaokulda 7, lisede 8 ya da 9 ders. */
export function hoursPerDay(tur: string, duzey: number): number {
  const kind = KINDS[tur];
  const total = kind?.toplam[kind.duzeyler.indexOf(duzey)];
  return total ? Math.ceil(total / 5) : 8;
}

/** Sınıfın dersleri haftalık saatleriyle gelir. Okul dışı işler ve ad yerinde kalır. */
export function setGrade(student: Student, tur: string, duzey: number, alan = ''): Student {
  const saat = hoursPerDay(tur, duzey);
  const ogle = tur === 'ilkokul' ? 3 : 4;
  return {
    ...student,
    okulTuru: tur,
    duzey,
    alan,
    ogle,
    zil: ring(saat, ogle, usual),
    gunSaat: {},
    dersler: lessonsOf(tur, duzey, alan || undefined).map(([ad, hours], at) => ({ no: at + 1, ad, renk: at % COLORS.length, saat: hours })),
    yerler: [],
  };
}

/** Okulun programındaki bir sınıfın dersleri, yerleri ve zil saatleri. */
export function fromSchool(student: Student, { okul, program }: Doc, sinif: string): Student {
  const mine = okul.dersler.flatMap((course, id) => (course.siniflar.includes(sinif) ? [{ course, id }] : []));
  const byName = new Map<string, Lesson>();
  const numbers = new Map<number, number>();
  for (const { course, id } of mine) {
    let lesson = byName.get(course.ad);
    if (!lesson) {
      lesson = { no: byName.size + 1, ad: course.ad, renk: byName.size % COLORS.length, saat: 0 };
      const teacher = course.ogretmenler.join(', ');
      if (teacher) lesson.ogretmen = teacher;
      if (course.derslik) lesson.derslik = course.derslik;
      byName.set(course.ad, lesson);
    }
    lesson.saat += courseHours(course);
    numbers.set(id, lesson.no);
  }
  const yerler = program.flatMap((block): Placed[] => {
    const ders = numbers.get(block.ders);
    if (ders === undefined) return [];
    return Array.from({ length: block.boy }, (_, at) => {
      const slot = block.yer + at;
      return { gun: okul.gunler[Math.floor(slot / okul.saat)]!, saat: slot % okul.saat, ders };
    });
  });
  const tur = okul.siniflar.find((item) => item.ad === sinif)?.tur ?? '';
  const duzey = Number(/^\d+/.exec(sinif)?.[0] ?? 0);
  const ogle = okul.ogle ?? 0;
  const zil = okul.zil?.length === okul.saat ? okul.zil : ring(okul.saat, ogle, usual);
  return { ...student, okulTuru: tur, duzey, alan: '', gunler: okul.gunler, ogle, zil, gunSaat: {}, dersler: [...byName.values()], yerler };
}

const same = (a: Placed, b: Placed) => a.gun === b.gun && a.saat === b.saat && a.ders === b.ders;

export const at = (student: Student, gun: string, saat: number) => student.yerler.filter((item) => item.gun === gun && item.saat === saat);

/** Saatte başka ders varsa o da kalır: hiçbir ders kendiliğinden yer değiştirmez. */
export function place(student: Student, item: Placed): Student {
  return student.yerler.some((other) => same(other, item)) ? student : { ...student, yerler: [...student.yerler, item] };
}

export function unplace(student: Student, item: Placed): Student {
  return { ...student, yerler: student.yerler.filter((other) => !same(other, item)) };
}

export function movePlaced(student: Student, from: Placed, gun: string, saat: number): Student {
  if (from.gun === gun && from.saat === saat) return student;
  return place(unplace(student, from), { gun, saat, ders: from.ders });
}

export const placedHours = (student: Student, ders: number) => student.yerler.filter((item) => item.ders === ders).length;

export function removeLesson(student: Student, no: number): Student {
  return { ...student, dersler: student.dersler.filter((lesson) => lesson.no !== no), yerler: student.yerler.filter((item) => item.ders !== no) };
}

export const countOf = (student: Student, gun: string) => student.gunSaat[gun] ?? student.zil.length;

/** Satır sayısına eşit olanlar ayrıca tutulmaz. */
const trim = (counts: Record<string, number>, rows: number) => Object.fromEntries(Object.entries(counts).filter(([, count]) => count < rows));

const extend = (student: Student, rows: number) => fitBells(student.zil, student.ogle || undefined, rows, student.ogle || undefined);

export function addRow(student: Student): Student {
  const rows = student.zil.length + 1;
  return rows > MAX_HOURS ? student : { ...student, zil: extend(student, rows) };
}

/** Satır gider, alttakiler saatleriyle birlikte bir sıra yukarı çıkar. */
export function removeRow(student: Student, row: number): Student {
  if (student.zil.length < 2) return student;
  const zil = student.zil.toSpliced(row, 1);
  const ogle = row < student.ogle ? student.ogle - 1 : student.ogle;
  const yerler = student.yerler.flatMap((item) => (item.saat === row ? [] : [item.saat > row ? { ...item, saat: item.saat - 1 } : item]));
  const counts = Object.fromEntries(Object.entries(student.gunSaat).map(([gun, count]) => [gun, count > row ? count - 1 : count]));
  return { ...student, zil, ogle: ogle < zil.length ? ogle : 0, yerler, gunSaat: trim(counts, zil.length) };
}

/** Bir günün ders sayısı. Tablodan uzun istenirse satır eklenir, öteki günler eski sayısında kalır. */
export function setDayCount(student: Student, gun: string, count: number): Student {
  const next = Math.min(MAX_HOURS, Math.max(1, count));
  const rows = Math.max(student.zil.length, next);
  const counts = { ...Object.fromEntries(student.gunler.map((day) => [day, countOf(student, day)])), [gun]: next };
  const zil = rows > student.zil.length ? extend(student, rows) : student.zil;
  return { ...student, zil, gunSaat: trim(counts, rows), yerler: student.yerler.filter((item) => item.gun !== gun || item.saat < next) };
}

/** Bir satırın saatini yazar. `kaydir` ise sonraki dersler bitişteki fark kadar kayar. */
export function setTime(bells: Bell[], row: number, bas: number, bit: number, kaydir: boolean): Bell[] {
  const old = minutes(bells[row]![1])!;
  // Farkın kısa yolu: 23:50'den 00:10'a yirmi dakika ileridir.
  const delta = span(old, bit) > 720 ? span(old, bit) - 1440 : span(old, bit);
  const move = (time: string) => clock((minutes(time)! + delta + 1440) % 1440);
  return bells.map(([from, to], at): Bell => {
    if (at === row) return [clock(bas), clock(bit)];
    return at > row && kaydir ? [move(from), move(to)] : [from, to];
  });
}

export function lunchLength(student: Student): number {
  return rhythm(student.zil, student.ogle || undefined).ogle;
}

/** Öğle arasını taşır, uzatır ya da (0 ile) kaldırır. Derslerin süresi değişmez, saatleri ona göre kayar. */
export function setLunch(student: Student, ogle: number, sure: number): Student {
  const { teneffus } = rhythm(student.zil, student.ogle || undefined);
  const times = student.zil.map(([from, to]) => [minutes(from)!, minutes(to)!] as const);
  let end = times[0]![0];
  const zil = times.map(([from, to], at): Bell => {
    const gap = at === 0 ? 0 : at === ogle ? sure : at === student.ogle ? teneffus : span(times[at - 1]![1], from);
    const start = end + gap;
    end = start + span(from, to);
    return [clock(start % 1440), clock(end % 1440)];
  });
  return { ...student, ogle, zil };
}

export function setSchoolDays(student: Student, gunler: string[]): Student {
  const days = WEEK.filter((day) => gunler.includes(day));
  const gunSaat = Object.fromEntries(Object.entries(student.gunSaat).filter(([day]) => days.includes(day)));
  return { ...student, gunler: days, gunSaat, yerler: student.yerler.filter((item) => days.includes(item.gun)) };
}

/** Bir günde okulun kapladığı zaman: ilk dolu dersin başı ile son dolu dersin sonu arası. */
export function schoolSpan(student: Student, gun: string): [number, number] | null {
  const hours = student.yerler.filter((item) => item.gun === gun).map((item) => item.saat);
  if (hours.length === 0) return null;
  const from = minutes(student.zil[Math.min(...hours)]?.[0] ?? '');
  const to = minutes(student.zil[Math.max(...hours)]?.[1] ?? '');
  return from === null || to === null ? null : [from, from + span(from, to)];
}

export const range = (bas: number, bit: number) => `${clock(bas)}-${clock(bit)}`;

export const extraName = (extra: Extra) => extra.ad || t(TYPES[extra.tur]);

/** Aynı saate iki şey yazılmışsa söylenecek cümleler. Program hiçbirini kendisi oynatmaz. */
export function clashes(student: Student): string[] {
  const lines = timeWarnings(student.zil);
  const name = new Map(student.dersler.map((lesson) => [lesson.no, lesson.ad]));
  for (const gun of student.gunler) {
    for (let saat = 0; saat < student.zil.length; saat++) {
      const here = at(student, gun, saat);
      if (here.length > 1) lines.push(t('{0} {1}. ders: {2} aynı saatte.', t(gun), saat + 1, here.map((item) => name.get(item.ders)).join(` ${t('ve')} `)));
    }
  }
  for (const gun of WEEK) {
    const day = student.disi.filter((extra) => extra.gun === gun).sort((a, b) => a.bas - b.bas);
    const school = schoolSpan(student, gun);
    day.forEach((extra, index) => {
      if (school && extra.bas < school[1] && extra.bit > school[0]) lines.push(t('{0}: {1} ({2}) okul saatine denk geliyor.', t(gun), extraName(extra), range(extra.bas, extra.bit)));
      for (const other of day.slice(index + 1)) {
        if (other.bas < extra.bit) lines.push(t('{0}: {1} ile {2} aynı saatte.', t(gun), extraName(extra), extraName(other)));
      }
    });
  }
  return lines;
}

export interface Plan {
  dersler: number[];
  gunler: string[];
  /** Günde en çok kaç dakika çalışılacağı. */
  sinir: number;
  /** Bir çalışmanın ve arasındaki molanın dakikası. */
  sure: number;
  mola: number;
  haftaIci: [number, number];
  haftaSonu: [number, number];
}

export const usualPlan: Omit<Plan, 'dersler'> = { gunler: WEEK, sinir: 120, sure: 40, mola: 10, haftaIci: [17 * 60, 21 * 60], haftaSonu: [10 * 60, 18 * 60] };

/**
 * Boş zamana çalışma saati yazar: okulun ve elle yazılanların üstüne gelmez, günlük sınırı aşmaz. Dersler sırayla döner.
 * Önceki öneriler silinip yeniden dağıtılır.
 */
export function suggest(student: Student, plan: Plan): Student {
  const kept = student.disi.filter((extra) => !extra.oneri);
  const lessons = plan.dersler.flatMap((no) => student.dersler.find((lesson) => lesson.no === no) ?? []);
  if (lessons.length === 0 || plan.sure < 1) return { ...student, disi: kept };
  const added: Extra[] = [];
  let no = nextNo(kept);
  let turn = 0;
  for (const gun of WEEK.filter((day) => plan.gunler.includes(day))) {
    const [from, to] = gun === 'Cumartesi' || gun === 'Pazar' ? plan.haftaSonu : plan.haftaIci;
    const school = schoolSpan(student, gun);
    const busy = kept.filter((extra) => extra.gun === gun).map((extra): [number, number] => [extra.bas, extra.bit]);
    if (school) busy.push(school);
    busy.sort((a, b) => a[0] - b[0]);
    // Elle yazılmış çalışmalar da günlük sınıra sayılır.
    let left = plan.sinir - kept.filter((extra) => extra.gun === gun && extra.tur === 'calisma').reduce((sum, extra) => sum + extra.bit - extra.bas, 0);
    let start = from;
    while (left >= plan.sure && start + plan.sure <= to) {
      const wall = busy.find(([bas, bit]) => bas < start + plan.sure + plan.mola && bit + plan.mola > start);
      if (wall) {
        start = wall[1] + plan.mola;
        continue;
      }
      added.push({ no: no++, gun, bas: start, bit: start + plan.sure, tur: 'calisma', ad: lessons[turn++ % lessons.length]!.ad, oneri: true });
      left -= plan.sure;
      start += plan.sure + plan.mola;
    }
  }
  return { ...student, disi: [...kept, ...added] };
}

export interface Entry {
  bas: number;
  bit: number;
  ad: string;
  alt: string;
}

/** Bir günün okul dersleri ve okul dışı işleri saat sırasıyla. */
export function dayOf(student: Student, gun: string): Entry[] {
  const lessons = new Map(student.dersler.map((lesson) => [lesson.no, lesson]));
  const school = student.yerler.flatMap((item): Entry[] => {
    const lesson = lessons.get(item.ders);
    const bell = student.zil[item.saat];
    if (item.gun !== gun || !lesson || !bell) return [];
    const alt = [t('{0}. ders', item.saat + 1), item.derslik || lesson.derslik, item.ogretmen || lesson.ogretmen, item.not].filter(Boolean).join(', ');
    const bas = minutes(bell[0]) ?? 0;
    return [{ bas, bit: bas + span(bas, minutes(bell[1]) ?? bas), ad: lesson.ad, alt }];
  });
  const rest = student.disi.filter((extra) => extra.gun === gun).map((extra): Entry => ({ bas: extra.bas, bit: extra.bit, ad: extraName(extra), alt: t(TYPES[extra.tur]) }));
  return [...school, ...rest].sort((a, b) => a.bas - b.bas);
}

/** `now` gün içindeki dakika. */
export function nowAndNext(entries: Entry[], now: number): { simdi: Entry[]; siradaki: Entry | undefined } {
  return { simdi: entries.filter((entry) => entry.bas <= now && now < entry.bit), siradaki: entries.find((entry) => entry.bas > now) };
}

/** Türkiye'de takvim günü ve dakika. Tarayıcı saat dilimini gizlese de doğru çıkar. */
export function today(date = new Date()): { gun: string; dakika: number } {
  const local = new Date(date.getTime() + 3 * 3_600_000);
  return { gun: WEEK[(local.getUTCDay() + 6) % 7]!, dakika: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

/** Çantaya konacaklar: yarın okul varsa yarının, yoksa ilk okul gününün dersleri. */
export function bag(student: Student, gun: string): { gun: string; dersler: string[] } | null {
  const from = WEEK.indexOf(gun);
  const names = new Map(student.dersler.map((lesson) => [lesson.no, lesson.ad]));
  for (let step = 1; step <= 7; step++) {
    const day = WEEK[(from + step) % 7]!;
    const here = student.yerler.filter((item) => item.gun === day).sort((a, b) => a.saat - b.saat);
    if (here.length > 0) return { gun: day, dersler: [...new Set(here.map((item) => names.get(item.ders) ?? ''))] };
  }
  return null;
}

/** Kaydedilmiş dosyayı okur. Öğrenci dosyası değilse `null`, bozuksa hata. */
export function readStudent(text: string): Student | null {
  const file = JSON.parse(text) as Partial<Student> | null;
  if (file?.tur !== 'ogrenci') return null;
  const next: Student = { ...emptyStudent, ...file };
  if (![next.gunler, next.zil, next.dersler, next.yerler, next.disi].every(Array.isArray)) throw new Error(t('Dosya bozuk, açılamadı.'));
  return next;
}
