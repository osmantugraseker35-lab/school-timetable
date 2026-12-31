import assert from 'node:assert/strict';
import { test } from 'node:test';

import { courseHours, dayCounts, emptyDoc, setCourse } from '../src/edit.ts';
import { KINDS } from '../src/mufredat.ts';
import { dutyCounts, fillDuties, lessonsPerDay } from '../src/nobet.ts';
import { addSection, applyCurriculum, crowded, makeRoom, nextName, removeSection, sections, splitMore, uneven } from '../src/setup.ts';
import { fillStaff, staff } from '../src/share.ts';
import type { Doc } from '../src/types.ts';

const total = (doc: Doc, sinif: string) => doc.okul.dersler.reduce((sum, course) => sum + (course.siniflar.includes(sinif) ? courseHours(course) : 0), 0);

test('sıradaki şube adı', () => {
  const school = (...names: string[]) => ({ ...emptyDoc.okul, siniflar: names.map((ad) => ({ ad })) });
  assert.equal(nextName(school(), 9), '9-A');
  assert.equal(nextName(school('9/A', '9/C'), 9), '9/B');
  assert.equal(nextName(school('9A', '9B'), 9), '9C');
  assert.equal(nextName(school('9-A'), 0), 'Hz-A');
});

test('her okul türü kurulur: saatler tam, günler yeter, öğretmenler sınırı aşmaz', () => {
  for (const [tur, kind] of Object.entries(KINDS)) {
    let doc: Doc = emptyDoc;
    for (const duzey of kind.duzeyler) doc = addSection(addSection(doc, tur, duzey), tur, duzey);
    doc = fillStaff(doc);
    const { okul } = doc;
    assert.equal(okul.siniflar.length, kind.duzeyler.length * 2, tur);
    for (const item of okul.siniflar) {
      const room = dayCounts(okul, item).reduce((sum, count) => sum + count, 0);
      assert.ok(total(doc, item.ad) <= room, `${tur} ${item.ad}: ${total(doc, item.ad)} saat, ${room} yer`);
    }
    assert.equal(okul.saat, Math.ceil(Math.max(...kind.toplam) / 5), tur);
    assert.deepEqual(okul.dersler.filter((course) => course.ogretmenler.length === 0).map((course) => course.siniflar + course.ad), [], tur);
    assert.deepEqual([...crowded(okul), ...uneven(okul)], [], tur);
    assert.ok(staff(okul).every((member) => member.yuk <= member.sinir), tur);
    assert.ok(okul.dersler.every((course) => course.dagilim.length <= 5 && Math.max(...course.dagilim) <= 4), tur);
  }
});

test('ilkokulla ortaokul bir arada, her birinin günü kendine göre', () => {
  const doc = addSection(addSection(emptyDoc, 'ilkokul', 1), 'ortaokul', 5);
  assert.equal(doc.okul.saat, 7);
  assert.deepEqual(doc.okul.siniflar.map((item) => dayCounts(doc.okul, item)), [[6, 6, 6, 6, 6], [7, 7, 7, 7, 7]]);
});

test('yeni şube aynı düzeydekinin değiştirilmiş saatlerini alır', () => {
  let doc = addSection(emptyDoc, 'fen', 9);
  const at = doc.okul.dersler.findIndex((course) => course.ad === 'Matematik');
  doc = setCourse(doc, at, { ...doc.okul.dersler[at]!, dagilim: [2, 2, 2, 1] });
  doc = addSection(doc, 'fen', 9);
  assert.equal(total(doc, '9-B'), 41);
  const [group] = sections(doc.okul);
  assert.deepEqual(group, { tur: 'fen', duzey: 9, siniflar: ['9-A', '9-B'] });
  const less = removeSection(doc, group!);
  assert.deepEqual(less.okul.siniflar.map((item) => item.ad), ['9-A']);
  assert.ok(less.okul.dersler.every((course) => course.siniflar[0] === '9-A'));
});

test('okul türü değişince aynı adlı dersin öğretmeni ve yeri kalır', () => {
  let doc = fillStaff(addSection(emptyDoc, 'anadolu', 11));
  const id = doc.okul.dersler.findIndex((course) => course.ad === 'Tarih');
  doc = { ...doc, program: [{ ders: id, yer: 3 - 3, boy: 2 }] };
  const teacher = doc.okul.dersler[id]!.ogretmenler[0];
  const next = applyCurriculum(doc, '11-A', 'fen', 11);
  assert.equal(total(next, '11-A'), 40);
  const history = next.okul.dersler.findIndex((course) => course.ad === 'Tarih');
  assert.equal(next.okul.dersler[history]!.ogretmenler[0], teacher);
  assert.deepEqual(next.program, [{ ders: history, yer: 0, boy: 2 }]);
  assert.ok(!next.okul.dersler.some((course) => course.ad.startsWith('Seçmeli Matematik')));
  assert.equal(total(applyCurriculum(next, '11-A', 'anadolu', 11, 'Sözel'), '11-A'), 40);
});

test('sığmayan sınıfın yalnızca kendi günleri uzar', () => {
  let doc = addSection(addSection(emptyDoc, 'ortaokul', 5), 'ortaokul', 6);
  assert.deepEqual(crowded(doc.okul), []);
  const id = doc.okul.dersler.findIndex((course) => course.siniflar[0] === '6-A');
  const course = doc.okul.dersler[id]!;
  doc = setCourse(doc, id, { ...course, dagilim: [...course.dagilim.slice(1), 4] });
  const [first] = crowded(doc.okul);
  assert.equal(first!.ad, '6-A');
  const next = makeRoom(doc);
  assert.deepEqual(crowded(next.okul), []);
  assert.deepEqual(dayCounts(next.okul, next.okul.siniflar[0]!), [7, 7, 7, 7, 7]);
  assert.equal(dayCounts(next.okul, next.okul.siniflar[1]!).reduce((sum, count) => sum + count, 0), 35 + first!.fazla);
});

test('dolu haftada tek sayılı yarım günlere yetecek tek saat bırakılır', () => {
  const okul = {
    ...emptyDoc.okul,
    gunler: ['Pzt', 'Sal'],
    saat: 9,
    siniflar: [{ ad: '9-A' }],
    dersler: ['A', 'B', 'C', 'D', 'E'].map((ad, at) => ({ ad, siniflar: ['9-A'], ogretmenler: [ad], dagilim: at < 4 ? [2, 2] : [2] })),
  };
  assert.deepEqual(uneven(okul), [{ ad: '9-A', eksik: 2 }]);
  const next = splitMore({ okul, program: [] });
  assert.deepEqual(uneven(next.okul), []);
  assert.deepEqual(next.okul.dersler.map((course) => course.dagilim), [[3, 1], [2, 2], [2, 2], [2, 2], [2]]);
  assert.deepEqual(uneven({ ...okul, dersler: okul.dersler.slice(0, 4) }), []);
});

test('nöbet dersi olan güne ve herkese eşit yazılır', () => {
  const okul = {
    ...emptyDoc.okul,
    ogretmenler: [{ ad: 'Ece' }, { ad: 'Can' }, { ad: 'Su' }, { ad: 'Efe' }, { ad: 'Nil' }, { ad: 'Muaf', nobetsiz: true }],
    dersler: ['Ece', 'Can', 'Su', 'Efe', 'Nil', 'Muaf'].map((ad) => ({ ad: 'Ders', siniflar: ['9-A'], ogretmenler: [ad], dagilim: [1, 1, 1, 1] })),
    siniflar: [{ ad: '9-A' }],
    nobet: [{ yer: 'Bahçe', kisi: 1, gunler: [['Nil'], [], [], [], []] }],
  };
  // Her öğretmenin bir günü boş: Ece pazartesi, Can salı gelmez.
  const program = okul.dersler.flatMap((_, ders) => [0, 1, 2, 3, 4].filter((day) => day !== ders % 5).map((day) => ({ ders, yer: day * 8 + ders, boy: 1 })));
  const next = fillDuties({ okul, program });
  assert.equal(next.okul.nobet![0]!.gunler[0]![0], 'Nil');
  assert.deepEqual([...dutyCounts(next.okul)], [['Ece', 1], ['Can', 1], ['Su', 1], ['Efe', 1], ['Nil', 1], ['Muaf', 0]]);
  const lessons = lessonsPerDay(next);
  next.okul.nobet![0]!.gunler.forEach((names, day) => assert.ok(lessons.get(names[0]!)![day]! > 0));
});
