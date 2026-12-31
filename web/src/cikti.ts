import { dil, t } from './dil.ts';
import { courseHours } from './edit.ts';
import { short } from './mufredat.ts';
import { shortName } from './sheet.ts';
import type { Course, Doc } from './types.ts';

export type Who = 'siniflar' | 'ogretmenler' | 'derslikler';

/** Bir sınıfın, öğretmenin ya da dersliğin dağıtılan kâğıdı: üstte haftası, altta derslerinin listesi. PNG de baskı da bunu çizer. */
export interface Paper {
  okul?: string;
  mudur?: string;
  tarih: string;
  kim: string;
  ad: string;
  saatler: { no: number; saat?: string }[];
  /** `ogle` ders saatinden sonra kalın çizgi. */
  ogle?: number;
  /** Her günün her saatinde iki satır yazı. Boş saat boş dizidir. */
  gunler: { ad: string; saatler: string[][] }[];
  basliklar: string[];
  dersler: string[][];
  toplam: number;
}

/** Başlığı ve satırları olan düz çizelge: nöbet, boş dersler. Kutudaki satırlar `\n` ile ayrılır. */
export interface List {
  okul?: string;
  baslik: string;
  alt?: string;
  basliklar: string[];
  /** Sütunların birbirine göre eni. */
  enler: number[];
  satirlar: string[][];
}

export const today = (date = new Date()) => date.toLocaleDateString(dil === 'en' ? 'en-GB' : 'tr', { timeZone: 'Europe/Istanbul' });

const upper = (text: string) => text.toLocaleUpperCase(dil);
export const officeOf = (ad: string | undefined) => ad && (dil === 'en' || /müdürlüğü$/i.test(ad) ? upper(ad) : `${upper(ad)} MÜDÜRLÜĞÜ`);
const byName = new Intl.Collator('tr', { numeric: true });

export function paperOf({ okul, program }: Doc, who: Who, name: string, date = new Date()): Paper {
  const teachers = who === 'ogretmenler';
  const rooms = who === 'derslikler';
  const mine = (course: Course) => (rooms ? course.derslik === name : course[who].includes(name));
  const cells = okul.gunler.map(() => Array.from({ length: okul.saat }, (): string[] => []));
  for (const block of program) {
    const course = okul.dersler[block.ders];
    if (!course || !mine(course)) continue;
    const text = teachers
      ? [course.siniflar.join('+'), upper(short(course.ad))]
      : rooms
        ? [course.siniflar.join('+'), `${upper(short(course.ad))} ${course.ogretmenler.map(shortName).join(' + ')}`]
        : [upper(short(course.ad)), course.ogretmenler.map(shortName).join(' + ')];
    for (let slot = block.yer; slot < block.yer + block.boy; slot++) {
      const cell = cells[Math.floor(slot / okul.saat)]!;
      const other = cell[slot % okul.saat]!;
      // Derslikte aynı anda birkaç ders olabilir, çakışan program da olduğu gibi yazılır.
      cell[slot % okul.saat] = other.length > 0 ? text.map((line, at) => `${other[at]} / ${line}`) : text;
    }
  }
  const own = okul.dersler.filter(mine).sort((a, b) => byName.compare(a.ad, b.ad) || byName.compare(a.siniflar[0] ?? '', b.siniflar[0] ?? ''));
  const dersler = own.flatMap((course) => {
    const hours = String(courseHours(course));
    const room = course.derslik ?? '';
    if (teachers) return [[course.ad, hours, course.siniflar.join(' + '), room]];
    if (rooms) return [[course.ad, hours, course.siniflar.join(' + '), course.ogretmenler.join(' + ')]];
    // İki öğretmenle aynı saatte yapılan ders iki satırdır.
    return (course.ogretmenler.length > 0 ? course.ogretmenler : ['']).map((teacher) => [course.ad, hours, teacher, room]);
  });
  return {
    okul: officeOf(okul.ad),
    mudur: okul.mudur,
    tarih: today(date),
    kim: teachers ? t('Öğretmenin adı') : rooms ? t('Derslik') : t('Sınıfın adı'),
    ad: name,
    saatler: Array.from({ length: okul.saat }, (_, hour) => ({ no: hour + 1, saat: okul.zil?.[hour]?.join('–') })),
    ogle: okul.ogle,
    gunler: okul.gunler.map((ad, day) => ({ ad: t(ad), saatler: cells[day]! })),
    basliklar: [t('Dersin adı'), t('Saat'), teachers || rooms ? t('Sınıf') : t('Öğretmen'), rooms ? t('Öğretmen') : t('Derslik')],
    dersler,
    toplam: own.reduce((sum, course) => sum + courseHours(course), 0),
  };
}
