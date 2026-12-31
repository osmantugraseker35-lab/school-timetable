import { t } from './dil.ts';
import { addCourses, courseHours, dayCounts, gradeOf, natural, removeCourses, removePerson, setCourse, setDays, sortClasses, spread } from './edit.ts';
import { KINDS, lessonsOf } from './mufredat.ts';
import { fillIn } from './share.ts';
import type { Course, Doc, School } from './types.ts';

export interface Section {
  tur: string | undefined;
  duzey: number | null;
  siniflar: string[];
}

/** Şubeler okul türüne ve düzeye göre. */
export function sections(school: School): Section[] {
  const groups = new Map<string, Section>();
  for (const { ad, tur } of school.siniflar) {
    const duzey = gradeOf(ad);
    const key = `${tur}|${duzey}`;
    const own = groups.get(key) ?? groups.set(key, { tur, duzey, siniflar: [] }).get(key)!;
    own.siniflar.push(ad);
  }
  return [...groups.values()];
}

/** Sıradaki şubenin adı, okulun kullandığı ayraçla: 9-A ve 9-B varsa 9-C. */
export function nextName(school: School, duzey: number): string {
  const names = school.siniflar.map((item) => item.ad);
  const separator = names.map((name) => /^(?:\d+|h\p{L}+|prep)(\W*)\p{L}+$/iu.exec(name)?.[1]).find((found) => found !== undefined) ?? '-';
  const taken = new Set(names);
  for (let at = 0; ; at++) {
    const letter = String.fromCharCode(65 + (at % 26)).repeat(1 + Math.floor(at / 26));
    const name = `${duzey || t('Hz')}${separator}${letter}`;
    if (!taken.has(name)) return name;
  }
}

/** Toplam saatin günlere bölünüşü: 43 saat için 9, 9, 9, 8, 8. */
const daily = (total: number, days: number) => Array.from({ length: days }, (_, day) => Math.floor(total / days) + (day < total % days ? 1 : 0));

const makeCourses = (school: School, sinif: string, lessons: [string, number][]): Course[] =>
  lessons.map(([ad, hours]) => ({ ad, siniflar: [sinif], ogretmenler: [], dagilim: spread(hours, school.gunler.length) }));

/** Bir şube açar. Dersleri aynı düzeydeki son şubeden, o yoksa MEB çizelgesinden gelir, boşta öğretmen varsa ona verilir. */
export function addSection(doc: Doc, tur: string | undefined, duzey: number): Doc {
  const school = doc.okul;
  const ad = nextName(school, duzey);
  const alike = school.siniflar.filter((item) => item.tur === tur && gradeOf(item.ad) === duzey);
  const last = alike.at(-1);
  const alanlar = tur ? Object.entries(KINDS[tur]?.alanlar ?? {}).filter(([, own]) => own[duzey]) : [];
  let courses: Course[];
  if (last && alanlar.length === 0) {
    courses = school.dersler.flatMap((course) => (course.siniflar.includes(last.ad) ? { ...course, siniflar: [ad], ogretmenler: [] } : []));
  } else {
    courses = makeCourses(school, ad, tur ? lessonsOf(tur, duzey, alanlar[alike.length % 2]?.[0]) : []);
  }
  const withClass = { ...doc, okul: { ...school, siniflar: [...school.siniflar, { ad, tur, kapali: last?.kapali }] } };
  const next = addCourses(withClass, courses);
  const total = Math.max(...(tur ? KINDS[tur]!.toplam : [0]), courses.reduce((sum, course) => sum + courseHours(course), 0));
  const fitted = last || total === 0 ? next : setDays(next, (item) => item.ad === ad, daily(total, school.gunler.length));
  return fillIn(splitMore({ ...fitted, okul: sortClasses(fitted.okul) }, [ad])).doc;
}

/** Düzeyin son şubesini dersleriyle birlikte siler. */
export function removeSection(doc: Doc, { siniflar }: Section): Doc {
  return removePerson(doc, 'siniflar', siniflar.toSorted(natural.compare).at(-1)!);
}

/** Sınıfın derslerini MEB çizelgesine getirir. Aynı adlı dersin öğretmeni ve programdaki yeri kalır. */
export function applyCurriculum(doc: Doc, sinif: string, tur: string, duzey: number, alan?: string): Doc {
  const days = doc.okul.gunler.length;
  const wanted = new Map(lessonsOf(tur, duzey, alan));
  let next = removeCourses(doc, (course) => course.siniflar.length === 1 && course.siniflar[0] === sinif && !wanted.has(course.ad));
  const shared = (course: Course) => course.siniflar.length > 1 && course.siniflar.includes(sinif) && !wanted.has(course.ad);
  next = {
    ...next,
    okul: {
      ...next.okul,
      siniflar: next.okul.siniflar.map((item) => (item.ad === sinif ? { ...item, tur } : item)),
      dersler: next.okul.dersler.map((course) => (shared(course) ? { ...course, siniflar: course.siniflar.filter((name) => name !== sinif) } : course)),
    },
  };
  const missing: [string, number][] = [];
  for (const [ad, hours] of wanted) {
    const own = next.okul.dersler.filter((course) => course.ad === ad && course.siniflar.includes(sinif));
    if (own.length === 0) missing.push([ad, hours]);
    else if (own.reduce((sum, course) => sum + courseHours(course), 0) !== hours) {
      next = removeCourses(next, (course) => own.indexOf(course) > 0);
      next = setCourse(next, next.okul.dersler.indexOf(own[0]!), { ...own[0]!, dagilim: spread(hours, days) });
    }
  }
  next = addCourses(next, makeCourses(next.okul, sinif, missing));
  const total = [...wanted.values()].reduce((sum, hours) => sum + hours, 0);
  const item = next.okul.siniflar.find((other) => other.ad === sinif)!;
  const room = next.okul.gunler.length * next.okul.saat - (item.kapali?.length ?? 0);
  const full = Math.max(total, ...KINDS[tur]!.toplam);
  const short = room < full || dayCounts(next.okul, item).reduce((sum, count) => sum + count, 0) > full;
  return fillIn(splitMore(short ? setDays(next, (other) => other.ad === sinif, daily(full, days)) : next, [sinif])).doc;
}

/** Dersleri haftasına sığmayan sınıflar ve sığmayan saatleri. */
export function crowded(school: School): { ad: string; fazla: number }[] {
  return school.siniflar.flatMap(({ ad, kapali }) => {
    const load = school.dersler.reduce((sum, course) => sum + (course.siniflar.includes(ad) ? courseHours(course) : 0), 0);
    const fazla = load - (school.gunler.length * school.saat - (kapali?.length ?? 0));
    return fazla > 0 ? { ad, fazla } : [];
  });
}

/** Sığmayan sınıfların en kısa günlerine ders saati ekler. */
export function makeRoom(doc: Doc): Doc {
  let next = doc;
  for (const { ad, fazla } of crowded(doc.okul)) {
    const counts = dayCounts(next.okul, next.okul.siniflar.find((item) => item.ad === ad)!);
    for (let left = fazla; left > 0; left--) counts[counts.indexOf(Math.min(...counts))]!++;
    next = setDays(next, (item) => item.ad === ad, counts);
  }
  return next;
}

/**
 * Haftası dolu bir sınıfta öğleden önceki ya da sonraki 5 saat yalnızca ikişerli derslerle dolmaz, her birine en az bir
 * tek saat gerekir. Tek saatleri buna yetmeyen sınıflar ve eksikleri.
 */
export function uneven(school: School): { ad: string; eksik: number }[] {
  return school.siniflar.flatMap((item) => {
    const own = school.dersler.filter((course) => course.siniflar.includes(item.ad));
    const closed = new Set(item.kapali);
    let odd = 0;
    let room = 0;
    for (let day = 0; day < school.gunler.length; day++) {
      let run = 0;
      for (let hour = 0; hour <= school.saat; hour++) {
        const ends = hour === school.saat || hour === school.ogle || closed.has(day * school.saat + hour);
        if (ends) {
          odd += run % 2;
          room += run;
          run = 0;
        }
        if (hour < school.saat && !closed.has(day * school.saat + hour)) run++;
      }
    }
    const free = room - own.reduce((sum, course) => sum + courseHours(course), 0);
    const eksik = odd - free - own.reduce((sum, course) => sum + course.dagilim.filter((length) => length % 2 === 1).length, 0);
    return free >= 0 && eksik > 0 ? { ad: item.ad, eksik } : [];
  });
}

/** Tek saati eksik sınıflarda en uzun dersleri böler: 2+2 yerine 2+1+1, günü yetmiyorsa 3+1. */
export function splitMore(doc: Doc, only?: string[]): Doc {
  let next = doc;
  for (const { ad, eksik } of uneven(doc.okul)) {
    if (only && !only.includes(ad)) continue;
    const days = doc.okul.gunler.length;
    const own = next.okul.dersler
      .flatMap((course, id) => (course.siniflar.length === 1 && course.siniflar[0] === ad && course.dagilim.every((length) => length % 2 === 0) ? { course, id } : []))
      .sort((a, b) => courseHours(b.course) - courseHours(a.course));
    let left = eksik;
    for (const { course, id } of own) {
      if (left <= 0) break;
      const blocks = course.dagilim;
      const dagilim = blocks.length < days ? [...blocks.slice(0, -1), blocks.at(-1)! - 1, 1] : [blocks[0]! + 1, ...blocks.slice(1, -1), blocks.at(-1)! - 1];
      next = setCourse(next, id, { ...course, dagilim });
      left -= 2;
    }
  }
  return next;
}
