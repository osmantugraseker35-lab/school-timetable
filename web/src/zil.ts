import { t } from './dil.ts';
import type { Bell } from './types.ts';

/** Günün düzeni, dakika olarak: ilk dersin başlaması, dersin, teneffüsün ve öğle arasının uzunluğu. */
export interface Rhythm {
  ilk: number;
  ders: number;
  teneffus: number;
  ogle: number;
}

export const usual: Rhythm = { ilk: 510, ders: 40, teneffus: 10, ogle: 45 };

/** `8:30` ya da `08.30` */
export function minutes(text: string): number | null {
  const [, hour, minute] = /^(\d{1,2})[:.]?(\d{2})$/.exec(text.trim()) ?? [];
  return hour && Number(hour) < 24 && Number(minute) < 60 ? Number(hour) * 60 + Number(minute) : null;
}

export const clock = (total: number) => `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

const DAY = 1440;

/** Bir saatten ötekine dakika. İkincisi küçükse ertesi gündür. */
export const span = (from: number, to: number) => (((to - from) % DAY) + DAY) % DAY;

/** Yarım günden uzun görünen bir aralık neredeyse hep yanlış yazılmıştır. */
const HALF = DAY / 2;

/** Saatlerde göze çarpan tuhaflıklar. Uyarılır, hiçbiri engellenmez. */
export function timeWarnings(bells: Bell[]): string[] {
  return bells.flatMap(([from, to], hour) => {
    const [bas, bit] = [minutes(from), minutes(to)];
    if (bas === null || bit === null) return [];
    const lines = span(bas, bit) > HALF ? [t('{0}. ders {1} saatinde başlayıp {2} saatinde bitiyor.', hour + 1, from, to)] : [];
    const before = minutes(bells[hour - 1]?.[1] ?? '');
    if (before !== null && span(before, bas) > HALF) lines.push(t('{0}. ders, {1}. ders bitmeden başlıyor.', hour + 1, hour));
    return lines;
  });
}

/** İlk dersin başlangıcı değişince bütün satırlar aynı kadar kayar. */
export function shiftBells(bells: Bell[], ilk: number): Bell[] {
  const by = ilk - (minutes(bells[0]?.[0] ?? '') ?? ilk);
  const move = (time: string) => clock((minutes(time)! + by + DAY) % DAY);
  return bells.map(([from, to]): Bell => [move(from), move(to)]);
}

export function ring(saat: number, ogle: number | undefined, { ilk, ders, teneffus, ogle: lunch }: Rhythm): Bell[] {
  let at = ilk;
  return Array.from({ length: saat }, (_, hour): Bell => {
    if (hour > 0) at += hour === ogle ? lunch : teneffus;
    const start = at;
    at += ders;
    return [clock(start), clock(at)];
  });
}

/** Elle değiştirilmiş saatlerden günün düzeni: ilk dersin ve ilk teneffüsün uzunluğu geçerli sayılır. */
export function rhythm(bells: Bell[], ogle: number | undefined): Rhythm {
  const at = (hour: number, end: 0 | 1) => minutes(bells[hour]?.[end] ?? '');
  const between = (hour: number) => {
    const [before, after] = [at(hour - 1, 1), at(hour, 0)];
    return before === null || after === null || span(before, after) > HALF ? null : span(before, after);
  };
  const [start, end] = [at(0, 0), at(0, 1)];
  return {
    ilk: start ?? usual.ilk,
    ders: start !== null && end !== null ? span(start, end) : usual.ders,
    teneffus: between(ogle === 1 ? 2 : 1) ?? usual.teneffus,
    ogle: (ogle && between(ogle)) || usual.ogle,
  };
}

/** Günlük ders sayısı değişince eldeki saatler korunur, eksik kalanlar aynı düzenle uzatılır. */
export function fitBells(bells: Bell[], before: number | undefined, saat: number, ogle: number | undefined): Bell[] {
  const pattern = rhythm(bells, before);
  if (before !== ogle) return ring(saat, ogle, pattern);
  const next = bells.slice(0, saat);
  while (next.length < saat) {
    const start = (minutes(next.at(-1)?.[1] ?? '') ?? pattern.ilk) + (next.length === ogle ? pattern.ogle : pattern.teneffus);
    next.push([clock(start), clock(start + pattern.ders)]);
  }
  return next;
}

/** Bir dersin başlangıcını ya da bitişini değiştirir. Uzayan ders sonrakine taşarsa sonrakiler o kadar ileri kayar. */
export function setBell(bells: Bell[], hour: number, end: 0 | 1, value: number): Bell[] {
  const next = bells.with(hour, bells[hour]!.with(end, clock(value)) as Bell);
  const [start, stop] = next[hour]!.map((time) => minutes(time)!);
  const after = minutes(next[hour + 1]?.[0] ?? '');
  const length = span(start!, stop!);
  if (after === null || length > HALF) return next;
  const gap = span(start!, after);
  const push = gap < length && gap <= HALF ? length - gap : 0;
  return push === 0 ? next : next.map(([from, to], at): Bell => (at > hour ? [clock((minutes(from)! + push) % DAY), clock((minutes(to)! + push) % DAY)] : [from, to]));
}
