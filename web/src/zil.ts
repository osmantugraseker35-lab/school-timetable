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
    return before === null || after === null ? null : after - before;
  };
  const [start, end] = [at(0, 0), at(0, 1)];
  return {
    ilk: start ?? usual.ilk,
    ders: start !== null && end !== null ? end - start : usual.ders,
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
export function setBell(bells: Bell[], hour: number, end: 0 | 1, value: number): Bell[] | string {
  const times = bells.map((bell) => bell.map((time) => minutes(time)!) as [number, number]);
  times[hour]![end] = value;
  const [start, stop] = times[hour]!;
  if (start >= stop) return 'Bitiş başlangıçtan sonra olmalı';
  if (hour > 0 && start < times[hour - 1]![1]) return `${hour}. ders ${bells[hour - 1]![1]} saatinde bitiyor`;
  const push = hour + 1 < times.length ? Math.max(0, stop - times[hour + 1]![0]) : 0;
  return times.map(([from, to], at): Bell => (at > hour ? [clock(from + push), clock(to + push)] : [clock(from), clock(to)]));
}
