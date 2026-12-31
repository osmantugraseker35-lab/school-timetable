import { shortDay, t } from './dil.ts';
import { gradeName, short } from './mufredat.ts';
import { countOf, extraName, range, type Student, WEEK } from './ogrenci.ts';
import { Picture, type Tint, widthOf } from './resim.ts';

/** Sayfadaki ders renklerinin açık temadaki karşılıkları. */
const COLORS: [number, number, number][] = [
  [213, 235, 196],
  [255, 223, 184],
  [204, 226, 251],
  [236, 211, 239],
  [249, 211, 211],
  [200, 233, 228],
  [236, 236, 185],
  [218, 214, 246],
];
const HEAD: [number, number, number] = [236, 236, 236];

export function drawStudent(student: Student, shape: 'telefon' | 'kagit'): { picture: Picture; tints: Tint[] } {
  const phone = shape === 'telefon';
  const hours = student.zil.length;
  const rowHeight = Math.max(phone ? 56 : 48, Math.min(phone ? 96 : 92, Math.floor((phone ? 1150 : 900) / hours)));
  // Satır çoksa resim uzar, satırlar ezilmez.
  const width = phone ? 1080 : 2339;
  // Telefonda okul dışı saatlerin hepsi iki sütuna sığmalı.
  const height = phone ? Math.max(2340, rowHeight * hours + 960 + Math.ceil(student.disi.length / 2) * 40) : Math.max(1654, rowHeight * hours + 760);
  const picture = new Picture(width, height);
  const tints: Tint[] = [];
  const edge = phone ? 36 : 90;
  const wide = width - 2 * edge;
  const lessons = new Map(student.dersler.map((lesson) => [lesson.no, lesson]));

  // Telefonda üst taraf kilit ekranının saatine kalır.
  const title = phone ? 590 : 130;
  picture.text(student.ad ? t('{0}, ders programı', student.ad) : t('Ders programım'), edge, title, phone ? 48 : 56, { weight: 'kalin', room: wide - 260 });
  if (student.duzey) picture.text(gradeName(student.duzey), width - edge, title, phone ? 32 : 36, { align: 'sag' });

  const top = title + (phone ? 40 : 50);
  const side = phone ? 100 : 190;
  const headHeight = phone ? 60 : 70;
  const column = (wide - side) / student.gunler.length;
  const bottom = top + headHeight + rowHeight * hours;
  const size = phone ? 28 : 32;

  tints.push([edge, top, wide, headHeight, HEAD], [edge, top, side, bottom - top, HEAD]);
  student.gunler.forEach((gun, day) => {
    const name = !phone && widthOf(t(gun), size, 'kalin') < column - 16 ? t(gun) : shortDay(gun);
    picture.text(name, edge + side + (day + 0.5) * column, top + headHeight - 22, size, { weight: 'kalin', align: 'orta', room: column - 10 });
  });
  student.zil.forEach(([bas, bit], hour) => {
    const y = top + headHeight + hour * rowHeight;
    picture.text(`${hour + 1}`, edge + 10, y + rowHeight / 2 + 10, size, { weight: 'kalin' });
    picture.text(phone ? bas : `${bas}-${bit}`, edge + side - 8, y + rowHeight / 2 + 8, phone ? 20 : 24, { align: 'sag', room: side - 40 });
    student.gunler.forEach((gun, day) => {
      const here = student.yerler.filter((item) => item.gun === gun && item.saat === hour).flatMap((item) => lessons.get(item.ders) ?? []);
      const x = edge + side + day * column;
      if (hour >= countOf(student, gun)) tints.push([x, y, column, rowHeight, HEAD]);
      here.forEach((lesson, at) => {
        const part = rowHeight / here.length;
        tints.push([x, y + at * part, column, part, COLORS[lesson.renk % COLORS.length]!]);
        const room = column - 10;
        const where = student.yerler.find((item) => item.gun === gun && item.saat === hour && item.ders === lesson.no)?.derslik || lesson.derslik;
        const name = widthOf(lesson.ad, size * 0.8, 'kalin') <= room ? lesson.ad : short(lesson.ad);
        const room2 = here.length === 1 && where && rowHeight >= 60;
        const own = here.length > 1 ? Math.min(size * 0.8, part * 0.75) : size * 0.85;
        picture.text(name, x + column / 2, y + at * part + part / 2 + own * 0.35 - (room2 ? 14 : 0), own, { weight: 'kalin', align: 'orta', room });
        if (room2) picture.text(where!, x + column / 2, y + rowHeight / 2 + 30, size * 0.7, { align: 'orta', room });
      });
    });
  });
  for (let row = 0; row <= hours; row++) picture.rect(edge, top + headHeight + row * rowHeight, wide, row === student.ogle && row > 0 ? 6 : 2, 90);
  picture.rect(edge, top, wide, 2, 0);
  picture.rect(edge, bottom, wide, 2, 0);
  for (let day = 0; day <= student.gunler.length; day++) picture.rect(edge + side + day * column, top, 2, bottom - top, 90);
  picture.rect(edge, top, 2, bottom - top, 0);
  picture.rect(edge + wide - 2, top, 2, bottom - top + 2, 0);

  const days = WEEK.map((gun) => ({ gun, list: student.disi.filter((extra) => extra.gun === gun).sort((a, b) => a.bas - b.bas) })).filter((day) => day.list.length > 0);
  if (days.length === 0) return { picture, tints };
  const start = bottom + (phone ? 66 : 80);
  picture.text(t('Okul dışı'), edge, start, phone ? 36 : 40, { weight: 'kalin' });
  const floor = height - (phone ? 120 : 50);

  if (phone) {
    // İki sütun: önce soldaki dolar.
    const lines = days.flatMap(({ gun, list }) => list.map((extra, at) => [at === 0 ? shortDay(gun) : '', `${range(extra.bas, extra.bit)} ${extraName(extra)}`] as const));
    const fit = Math.floor((floor - start) / 40);
    const shown = lines.length > fit * 2 ? fit * 2 - 1 : lines.length;
    const rows = Math.max(Math.min(fit, lines.length), Math.ceil(shown / 2));
    const spot = (at: number) => [edge + Math.floor(at / rows) * (wide / 2), start + 48 + (at % rows) * 40] as const;
    lines.slice(0, shown).forEach(([gun, text], at) => {
      const [x, y] = spot(at);
      // Sütun başında gün adı yeniden yazılır.
      const day = gun || (at % rows === 0 ? shortDay(days.flatMap((item) => item.list.map(() => item.gun))[at]!) : '');
      picture.text(day, x, y, 27, { weight: 'kalin' });
      picture.text(text, x + 72, y, 27, { room: wide / 2 - 88 });
    });
    if (shown < lines.length) {
      const [x, y] = spot(shown);
      picture.text(t('ve {0} saat daha', lines.length - shown), x + 72, y, 27);
    }
  } else {
    const each = wide / 7;
    const fit = Math.floor((floor - start - 50) / 64);
    days.forEach(({ gun, list }) => {
      const x = edge + WEEK.indexOf(gun) * each;
      picture.text(t(gun), x, start + 50, 28, { weight: 'kalin' });
      const shown = list.length > fit ? fit - 1 : list.length;
      list.slice(0, shown).forEach((extra, at) => {
        picture.text(range(extra.bas, extra.bit), x, start + 88 + at * 64, 22, { room: each - 16 });
        picture.text(extraName(extra), x, start + 115 + at * 64, 24, { room: each - 16 });
      });
      if (shown < list.length) picture.text(t('+{0} saat daha', list.length - shown), x, start + 88 + shown * 64, 22);
    });
  }
  return { picture, tints };
}
