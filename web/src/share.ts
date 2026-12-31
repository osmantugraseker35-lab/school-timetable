import { t } from './dil.ts';
import { courseHours } from './edit.ts';
import { branchOf } from './mufredat.ts';
import type { Block, Course, Doc, School, Teacher } from './types.ts';

/** Sınırı yazılmamış öğretmenin haftada alabileceği en çok saat: 15 saat maaş, 15 saat ek ders karşılığı. */
export const LIMIT = 30;

const HOMEROOM = ['Sınıf Öğretmenliği', 'Homeroom'];

export interface Member {
  ad: string;
  yuk: number;
  /** Haftada en çok kaç saat verebilir: kendi sınırı, geldiği günler ve kapalı saatleri. */
  sinir: number;
  dersler: ReadonlySet<string>;
}

function limitOf({ gunler, saat }: School, { kapali = [], bosGun = 0, gundeEnCok = saat, haftadaEnCok = LIMIT }: Teacher): number {
  const closed = new Set(kapali);
  const open = gunler.map((_, day) => Math.min(gundeEnCok, Array.from({ length: saat }, (_, hour) => day * saat + hour).filter((slot) => !closed.has(slot)).length));
  const room = open.sort((a, b) => b - a).slice(0, Math.max(0, gunler.length - bosGun));
  return Math.min(haftadaEnCok, room.reduce((sum, hours) => sum + hours, 0));
}

/** Dersin branşı, sınıfın okul türüne göre. */
export function branches(school: School): (course: Pick<Course, 'ad' | 'siniflar'>) => string | null {
  const kinds = new Map(school.siniflar.map((item) => [item.ad, item.tur]));
  return (course) => branchOf(course.ad, kinds.get(course.siniflar[0] ?? ''));
}

export function staff(school: School): Member[] {
  const branch = branches(school);
  const loads = new Map<string, number>();
  const seen = new Map<string, Set<string>>();
  for (const course of school.dersler) {
    const own = branch(course);
    for (const name of course.ogretmenler) {
      loads.set(name, (loads.get(name) ?? 0) + courseHours(course));
      if (own) seen.set(name, (seen.get(name) ?? new Set()).add(own));
    }
  }
  return school.ogretmenler.map((teacher) => ({
    ad: teacher.ad,
    yuk: loads.get(teacher.ad) ?? 0,
    sinir: limitOf(school, teacher),
    dersler: teacher.verebildigi?.length ? new Set(teacher.verebildigi) : (seen.get(teacher.ad) ?? new Set()),
  }));
}

export const teaches = (member: Member, branch: string | null, lesson: string) => branch === null || member.dersler.has(branch) || member.dersler.has(lesson);

export interface Share {
  doc: Doc;
  /** Öğretmeni değişen derslerin numaraları. */
  moved: number[];
}

interface Item {
  id: number;
  hours: number;
  branch: string | null;
  group: string;
  classes: string[];
  from: number;
  to: number;
  fits: number[];
}

/**
 * `movable` derslerin öğretmenlerini seçer. Kimse sınırını aşmaz, saatler birbirine yaklaşır, bir sınıfın aynı branştan
 * dersleri elden geldiğince tek öğretmende kalır. Öğretmeni olan ders öğretmensiz bırakılmaz. `price` bir saatin el
 * değiştirmesinin bedelidir: büyüdükçe yalnızca sınırı aşanlar oynar.
 */
export function assign(doc: Doc, movable: (course: Course, id: number) => boolean, price: number): Share {
  const school = doc.okul;
  const members = staff(school);
  const branch = branches(school);
  const number = new Map(members.map((member, at) => [member.ad, at]));
  const loads = members.map((member) => member.yuk);
  const guides = members.map(() => 0);
  const groups = new Map<string, Map<number, number>>();
  const taught = new Map<string, Map<number, number>>();

  const count = (map: Map<string, Map<number, number>>, key: string, teacher: number, by: number) => {
    const own = map.get(key) ?? new Map<number, number>();
    const next = (own.get(teacher) ?? 0) + by;
    if (next > 0) own.set(teacher, next);
    else own.delete(teacher);
    map.set(key, own);
  };
  const track = (item: Pick<Item, 'branch' | 'group' | 'classes'>, teacher: number, by: number) => {
    if (item.branch === null) guides[teacher]! += by;
    else {
      count(groups, item.group, teacher, by);
      for (const name of item.classes) count(taught, name, teacher, by);
    }
  };

  const items: Item[] = [];
  school.dersler.forEach((course, id) => {
    const own = branch(course);
    const item = { branch: own, group: `${course.siniflar.join('+')}|${own}`, classes: course.siniflar };
    const teachers = course.ogretmenler.flatMap((name) => number.get(name) ?? []);
    for (const teacher of teachers) track(item, teacher, 1);
    if (course.ogretmenler.length > 1 || !movable(course, id)) return;
    const from = teachers[0] ?? -1;
    const fits = members.flatMap((member, at) => (at === from || teaches(member, own, course.ad) ? at : []));
    items.push({ ...item, id, hours: courseHours(course), from, to: from, fits: from < 0 ? [...fits, -1] : fits });
  });

  const weight = (teacher: number, load: number) => load * load + 1e5 * Math.max(0, load - members[teacher]!.sinir);
  const cost = (item: Item, teacher: number): number => {
    if (teacher < 0) return 500 * item.hours;
    let sum = weight(teacher, loads[teacher]! + item.hours) - weight(teacher, loads[teacher]!);
    if (item.from >= 0 && teacher !== item.from) sum += price * item.hours;
    if (item.branch === null) {
      sum += 15 * guides[teacher]!;
      if (!item.classes.some((name) => taught.get(name)?.has(teacher))) sum += 25;
    } else {
      const others = groups.get(item.group);
      if (others && others.size > 0 && !others.has(teacher)) sum += HOMEROOM.includes(item.branch) ? 2000 : 5;
    }
    return sum;
  };
  const take = (item: Item) => {
    if (item.to < 0) return;
    loads[item.to]! -= item.hours;
    track(item, item.to, -1);
  };
  const put = (item: Item, teacher: number) => {
    item.to = teacher;
    if (teacher < 0) return;
    loads[teacher]! += item.hours;
    track(item, teacher, 1);
  };
  const cheapest = (item: Item) => item.fits.reduce((best, teacher) => (cost(item, teacher) < cost(item, best) - 1e-9 ? teacher : best), item.fits.includes(item.to) ? item.to : item.fits[0]!);
  const pair = (a: Item, toA: number, b: Item, toB: number) => {
    const [oldA, oldB] = [a.to, b.to];
    const first = cost(a, toA);
    put(a, toA);
    const sum = first + cost(b, toB);
    take(a);
    a.to = oldA;
    b.to = oldB;
    return sum;
  };

  const settle = (list: Item[]) => {
    for (const item of list.filter((other) => other.to < 0).sort((a, b) => b.hours - a.hours)) put(item, cheapest(item));
    for (let round = 0, better = true; better && round < 30; round++) {
      better = false;
      for (const item of list) {
        const before = item.to;
        take(item);
        put(item, cheapest(item));
        better ||= item.to !== before;
      }
      for (const [at, a] of list.entries()) {
        for (const b of list.slice(at + 1)) {
          if (a.to === b.to || a.branch !== b.branch || !a.fits.includes(b.to) || !b.fits.includes(a.to)) continue;
          const [toA, toB] = [a.to, b.to];
          take(a);
          take(b);
          const swap = pair(a, toB, b, toA) < pair(a, toA, b, toB) - 1e-9;
          put(a, swap ? toB : toA);
          put(b, swap ? toA : toB);
          better ||= swap;
        }
      }
    }
  };
  // Rehberlik ve adsız seçmeliler en sona kalır, boşta kalan saatleri doldurur.
  settle(items.filter((item) => item.branch !== null));
  settle(items.filter((item) => item.branch === null));

  const changed = new Map(items.filter((item) => item.to !== item.from).map((item) => [item.id, item.to]));
  if (changed.size === 0) return { doc, moved: [] };
  const dersler = school.dersler.map((course, id) => (changed.has(id) ? { ...course, ogretmenler: [members[changed.get(id)!]!.ad] } : course));
  return { doc: { ...doc, okul: { ...school, dersler } }, moved: [...changed.keys()] };
}

/** Öğretmeni olmayan dersleri dağıtır, ötekilere dokunmaz. */
export const fillIn = (doc: Doc) => assign(doc, (course) => course.ogretmenler.length === 0, 0);

/** Saatleri öğretmenler arasında yaklaştırır. */
export const balance = (doc: Doc) => assign(doc, () => true, 1);

/** Bir öğretmenin sınırını aşan derslerini aynı branştakilere verir. */
export const relieve = (doc: Doc, teacher: string) => assign(doc, (course) => course.ogretmenler.includes(teacher), 1000);

/** Bloklardan toplamı `hours` olan bir parça. Tam denk gelmezse bir blok bölünür. */
function part(blocks: number[], hours: number): { given: number[]; left: number[]; cut: [number, number] | null } {
  const ways = new Map<number, number[]>([[0, []]]);
  blocks.forEach((length, at) => {
    for (const [sum, used] of [...ways]) if (sum + length <= hours && !ways.has(sum + length)) ways.set(sum + length, [...used, at]);
  });
  const sum = Math.max(...ways.keys());
  const used = new Set(ways.get(sum));
  const given = blocks.filter((_, at) => used.has(at));
  const left = blocks.filter((_, at) => !used.has(at));
  if (sum === hours) return { given, left, cut: null };
  const at = left.findIndex((length) => length > hours - sum);
  const cut: [number, number] = [hours - sum, left[at]! - (hours - sum)];
  return { given: [...given, cut[0]], left: left.with(at, cut[1]), cut };
}

/** Dersin `hours` saatini `from` yerine `to` verir. `to` boşsa o saatler öğretmensiz kalır. Programdaki yerler değişmez. */
export function handOver(doc: Doc, id: number, from: string | null, to: string | null, hours: number): Doc {
  const course = doc.okul.dersler[id]!;
  const ogretmenler = [...new Set([...course.ogretmenler.filter((name) => name !== from), ...(to ? [to] : [])])];
  if (hours >= courseHours(course)) {
    return { ...doc, okul: { ...doc.okul, dersler: doc.okul.dersler.with(id, { ...course, ogretmenler }) } };
  }
  const { given, left, cut } = part(course.dagilim, hours);
  const fresh = doc.okul.dersler.length;
  const wanted = [...given];
  let program = doc.program;
  if (cut) {
    const whole = program.findIndex((block) => block.ders === id && block.boy === cut[0] + cut[1]);
    if (whole >= 0) {
      const block = program[whole]!;
      program = program.toSpliced(whole, 1, { ...block, boy: cut[0] }, { ...block, yer: block.yer + cut[0], boy: cut[1] });
    }
  }
  program = program.map((block): Block => {
    const at = block.ders === id ? wanted.indexOf(block.boy) : -1;
    if (at < 0) return block;
    wanted.splice(at, 1);
    return { ...block, ders: fresh };
  });
  const dersler = [...doc.okul.dersler.with(id, { ...course, dagilim: left }), { ...course, ogretmenler, dagilim: given }];
  return { okul: { ...doc.okul, dersler }, program };
}

export interface Branch {
  ad: string;
  saat: number;
  /** Öğretmeni olmayan saatler. */
  bos: number;
  ogretmenler: Member[];
}

/** Okuldaki branşlar: haftalık saatleri ve öğretmenleri. Öğretmen en çok hangi derse giriyorsa o branşta sayılır. */
export function branchList(school: School): Branch[] {
  const branch = branches(school);
  const found = new Map<string, Branch>();
  const of = (ad: string) => found.get(ad) ?? found.set(ad, { ad, saat: 0, bos: 0, ogretmenler: [] }).get(ad)!;
  const own = new Map<string, Map<string, number>>();
  for (const course of school.dersler) {
    const ad = branch(course);
    if (ad === null) continue;
    const hours = courseHours(course);
    of(ad).saat += hours;
    if (course.ogretmenler.length === 0) of(ad).bos += hours;
    for (const name of course.ogretmenler) {
      const mine = own.get(name) ?? own.set(name, new Map()).get(name)!;
      mine.set(ad, (mine.get(ad) ?? 0) + hours);
    }
  }
  const teachers = new Map(school.ogretmenler.map((teacher) => [teacher.ad, teacher]));
  for (const member of staff(school)) {
    const most = [...(own.get(member.ad) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0];
    const main = most ?? teachers.get(member.ad)?.verebildigi?.[0];
    if (main) of(main).ogretmenler.push(member);
  }
  return [...found.values()].sort((a, b) => b.saat - a.saat || a.ad.localeCompare(b.ad, 'tr'));
}

/** Rehberlik gibi branşı olmayan saatler herkese bölüşülür, branşta gereken öğretmen sayısı buna göre çıkar. */
export function needed(school: School, { ad, saat }: Pick<Branch, 'ad' | 'saat'>): number {
  if (HOMEROOM.includes(ad)) return new Set(school.siniflar.filter((item) => item.tur === 'ilkokul').map((item) => item.ad)).size;
  const all = school.dersler.reduce((sum, course) => sum + courseHours(course), 0);
  const free = school.dersler.reduce((sum, course) => sum + (branchOf(course.ad) === null ? courseHours(course) : 0), 0);
  return Math.max(1, Math.ceil((saat * all) / Math.max(1, all - free) / 24));
}

/** Branşın öğretmen sayısını değiştirir ve dersleri yeniden bölüşür. Azalırken saati en az olan çıkar. */
export function setStaff(doc: Doc, ad: string, wanted: number): Doc {
  const { ogretmenler: own } = branchList(doc.okul).find((item) => item.ad === ad) ?? { ogretmenler: [] };
  const branch = branches(doc.okul);
  let { dersler, ogretmenler } = doc.okul;
  if (wanted > own.length) {
    const taken = new Set(ogretmenler.map((teacher) => teacher.ad));
    const fresh: Teacher[] = [];
    for (let at = 1; fresh.length < wanted - own.length; at++) {
      const name = t('{0} öğretmeni {1}', ad, at);
      if (!taken.has(name)) fresh.push({ ad: name, verebildigi: [ad] });
    }
    ogretmenler = [...ogretmenler, ...fresh];
  } else {
    const gone = new Set(own.toSorted((a, b) => a.yuk - b.yuk).slice(0, own.length - wanted).map((member) => member.ad));
    ogretmenler = ogretmenler.filter((teacher) => !gone.has(teacher.ad));
    dersler = dersler.map((course) => ({ ...course, ogretmenler: course.ogretmenler.filter((name) => !gone.has(name)) }));
  }
  const nobet = doc.okul.nobet?.map((duty) => ({ ...duty, gunler: duty.gunler.map((names) => names.filter((name) => ogretmenler.some((teacher) => teacher.ad === name))) }));
  const next = { ...doc, okul: { ...doc.okul, dersler, ogretmenler, nobet } };
  return fillIn(assign(next, (course) => branch(course) === ad, 1).doc).doc;
}

/** Öğretmeni yetmeyen her branşa gereken kadar öğretmen ekler, boştaki dersleri dağıtır. */
export function fillStaff(doc: Doc): Doc {
  let next = doc;
  for (const item of branchList(doc.okul)) {
    const wanted = needed(doc.okul, item);
    if (item.saat > 0 && item.ogretmenler.length < wanted) next = setStaff(next, item.ad, wanted);
  }
  return fillIn(next).doc;
}

