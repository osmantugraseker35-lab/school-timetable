import { t } from './dil.ts';
import { short } from './mufredat.ts';
import { branches, staff, teaches } from './share.ts';
import type { Doc } from './types.ts';

/** Bir günün gelmeyen öğretmenleri ve boş kalan derslere girecekler. */
export interface Absence {
  gun: number;
  yok: string[];
  /** Blok anahtarından öğretmene. Boş yazı, bilerek boş bırakılan derstir. */
  yerine: Record<string, string>;
}

export interface OpenLesson {
  key: string;
  ders: number;
  yer: number;
  boy: number;
  yok: string[];
}

export interface Candidate {
  ad: string;
  /** Neden uygun: nöbetçi, aynı branştan, o gün kaç dersi var. */
  nedenler: string[];
}

/** O gün öğretmeni gelmediği için boş kalan dersler. İki öğretmenli derste biri geldiyse ders boş sayılmaz. */
export function openLessons({ okul, program }: Doc, { gun, yok }: Absence): OpenLesson[] {
  return program
    .flatMap(({ ders, yer, boy }): OpenLesson[] => {
      const { ogretmenler } = okul.dersler[ders]!;
      if (Math.floor(yer / okul.saat) !== gun || ogretmenler.length === 0 || !ogretmenler.every((ad) => yok.includes(ad))) return [];
      return [{ key: `${ders}/${yer}`, ders, yer, boy, yok: ogretmenler }];
    })
    .sort((a, b) => a.yer - b.yer || a.ders - b.ders);
}

/** O saatte boş olan öğretmenler, en uygunu başta: nöbetçi, aynı branş, zaten okulda olan, dersi az olan. */
export function candidates(doc: Doc, absence: Absence, lesson: OpenLesson): Candidate[] {
  const { okul, program } = doc;
  const course = okul.dersler[lesson.ders]!;
  const wanted = branches(okul)(course);
  const members = new Map(staff(okul).map((member) => [member.ad, member]));
  const covers = openLessons(doc, absence).filter((other) => other.key !== lesson.key);
  const overlaps = (yer: number, boy: number) => yer < lesson.yer + lesson.boy && lesson.yer < yer + boy;

  return okul.ogretmenler
    .flatMap(({ ad, kapali = [] }) => {
      const lessons = program.filter((block) => Math.floor(block.yer / okul.saat) === absence.gun && okul.dersler[block.ders]!.ogretmenler.includes(ad));
      const extra = covers.filter((other) => absence.yerine[other.key] === ad);
      const away = absence.yok.includes(ad) || kapali.some((slot) => overlaps(slot, 1));
      if (away || lessons.some((block) => overlaps(block.yer, block.boy)) || extra.some((other) => overlaps(other.yer, other.boy))) return [];
      const count = [...lessons, ...extra].reduce((sum, block) => sum + block.boy, 0);
      const duty = (okul.nobet ?? []).some((item) => item.gunler[absence.gun]?.includes(ad));
      const same = teaches(members.get(ad)!, wanted ?? course.ad, course.ad);
      const nedenler = [duty && t('nöbetçi'), same && t('{0} öğretmeni', short(wanted ?? course.ad)), lessons.length > 0 ? t('o gün {0} saat', count) : t('o gün dersi yok')].filter((text) => text !== false);
      return [{ ad, nedenler, price: (duty ? 0 : 400) + (same ? 0 : 200) + (lessons.length > 0 ? 0 : 100) + count }];
    })
    .sort((a, b) => a.price - b.price || a.ad.localeCompare(b.ad, 'tr'))
    .map(({ ad, nedenler }) => ({ ad, nedenler }));
}

/** Elle seçilmemiş derslere en uygun boş öğretmeni yazar. Elle seçilen artık uygun değilse o da değişir. */
export function fillCovers(doc: Doc, absence: Absence): Absence {
  const next: Absence = { ...absence, yerine: {} };
  const lessons = openLessons(doc, absence);
  for (const lesson of lessons) {
    const chosen = absence.yerine[lesson.key];
    if (chosen === '' || (chosen && candidates(doc, next, lesson).some((item) => item.ad === chosen))) next.yerine[lesson.key] = chosen;
  }
  for (const lesson of lessons) {
    if (next.yerine[lesson.key] === undefined) next.yerine[lesson.key] = candidates(doc, next, lesson)[0]?.ad ?? '';
  }
  return next;
}
