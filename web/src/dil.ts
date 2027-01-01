/**
 * Arayüz dili. Metinlerin Türkçesi kodda durur ve anahtar olarak kullanılır, İngilizcesi `en.ts` içindedir.
 * Dili sayfa çizilmeden önce index.html seçer.
 */
import { en } from './en.ts';
import { keepDrafts } from './taslak.ts';

export type Dil = 'tr' | 'en';

export const DIL_KEY = 'school-timetable:language';

/** Testlerde ve işçide sayfa yoktur, Türkçe geçerlidir. */
export let dil: Dil = typeof document === 'undefined' || document.documentElement.lang === 'tr' ? 'tr' : 'en';

export const setDil = (next: Dil) => {
  dil = next;
};

/** `t('{0} saat', 3)` */
export function t(text: string, ...args: (string | number)[]): string {
  const found = dil === 'en' && Object.hasOwn(en, text) ? en[text] : undefined;
  if (typeof found === 'function') return found(...args);
  return (found ?? text).replace(/\{(\d)\}/g, (_, at: string) => String(args[Number(at)]));
}

const SHORT_DAYS: Record<string, string> = { Pazartesi: 'Pzt', Salı: 'Sal', Çarşamba: 'Çar', Perşembe: 'Per', Cuma: 'Cum', Cumartesi: 'Cmt', Pazar: 'Paz' };

/** Kayıtlarda günler Türkçe adlarıyla durur, yalnızca gösterirken çevrilir. */
export const shortDay = (day: string) => (dil === 'tr' ? (SHORT_DAYS[day] ?? day.slice(0, 3)) : t(day).slice(0, 3));

/** Seçimi saklayıp sayfayı yeni dille açar. */
export function switchDil(next: Dil): void {
  const url = new URL(location.href);
  url.searchParams.delete('lang');
  try {
    localStorage.setItem(DIL_KEY, next);
  } catch {
    url.searchParams.set('lang', next);
  }
  history.replaceState(null, '', url);
  keepDrafts(document.querySelectorAll<HTMLInputElement>('[data-koru]'));
  location.reload();
}
