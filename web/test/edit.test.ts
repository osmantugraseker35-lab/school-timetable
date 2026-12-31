import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addCourses,
  blockProblem,
  dayCounts,
  emptyDoc,
  fewerHours,
  moreHours,
  parseBlocks,
  parsePasted,
  readDoc,
  removeCourses,
  removePerson,
  rename,
  resize,
  setCourse,
  setDays,
  spread,
} from '../src/edit.ts';
import type { Doc } from '../src/types.ts';

const doc: Doc = {
  ...addCourses(emptyDoc, [
    { ad: 'Fizik', siniflar: ['9-A'], ogretmenler: ['Işık Kara'], dagilim: [2] },
    { ad: 'Tarih', siniflar: ['9-A'], ogretmenler: ['Bora Taş'], dagilim: [2, 1], derslik: 'Salon' },
    { ad: 'Koro', siniflar: ['9-A', '9-B'], ogretmenler: ['Bora Taş'], dagilim: [1] },
  ]),
  program: [
    { ders: 0, yer: 0, boy: 2 },
    { ders: 1, yer: 9, boy: 2, kilitli: true },
    { ders: 1, yer: 39, boy: 1 },
    { ders: 2, yer: 7, boy: 1 },
  ],
};

test('saat dağılımı', () => {
  assert.deepEqual([1, 2, 3, 5, 6, 12, 20].map((hours) => spread(hours)), [[1], [2], [2, 1], [2, 2, 1], [2, 2, 2], [3, 3, 2, 2, 2], [4, 4, 4, 4, 4]]);
  assert.deepEqual(spread(6, 2), [3, 3]);
  assert.deepEqual(['5', '2+2+1', ' 3 + 1 ', '0', 'iki', ''].map((text) => parseBlocks(text)), [[2, 2, 1], [2, 2, 1], [3, 1], null, null, null]);
});

test('saat artırıp azaltma', () => {
  assert.deepEqual([[2, 2, 1], [2, 2], [2, 2, 2], [4, 4, 4, 4, 4]].map((blocks) => moreHours(blocks, 5)), [[2, 2, 2], [2, 2, 1], [2, 2, 2, 1], [5, 4, 4, 4, 4]]);
  assert.deepEqual(moreHours([2, 2], 2), [3, 2]);
  assert.deepEqual([[2, 2, 1], [2, 2], [2], [1]].map(fewerHours), [[2, 2], [2, 1], [1], [1]]);
  assert.match(blockProblem(doc.okul, [5])!, /en çok 4 saat/);
  assert.match(blockProblem(doc.okul, [1, 1, 1, 1, 1, 1])!, /5 gün/);
  assert.equal(blockProblem(doc.okul, [4, 2]), null);
});

test('derslerde geçen adlar listelere eklenir', () => {
  assert.deepEqual(doc.okul.siniflar, [{ ad: '9-A' }, { ad: '9-B' }]);
  assert.deepEqual(doc.okul.ogretmenler, [{ ad: 'Işık Kara' }, { ad: 'Bora Taş' }]);
  assert.deepEqual(doc.okul.derslikler, [{ ad: 'Salon', adet: 1 }]);
});

test('ders silinince ötekilerin programdaki numarası kayar', () => {
  const next = removeCourses(doc, (course) => course.ad === 'Fizik');
  assert.deepEqual(next.program, [
    { ders: 0, yer: 9, boy: 2, kilitli: true },
    { ders: 0, yer: 39, boy: 1 },
    { ders: 1, yer: 7, boy: 1 },
  ]);
});

test('saati değişen dersin uyan yerleri kalır', () => {
  const history = doc.okul.dersler[1]!;
  const places = (dagilim: number[]) => setCourse(doc, 1, { ...history, dagilim }).program.filter((block) => block.ders === 1);
  assert.equal(setCourse(doc, 1, { ...history, dagilim: [1, 2] }).program, doc.program);
  assert.deepEqual(places([2, 2]), [{ ders: 1, yer: 9, boy: 2, kilitli: true }]);
  assert.deepEqual(places([1, 1]), [{ ders: 1, yer: 9, boy: 1, kilitli: true }, { ders: 1, yer: 39, boy: 1 }]);
  assert.deepEqual(places([3]), []);
});

test('sınıf dersleriyle silinir, öğretmenin dersleri öğretmensiz kalır', () => {
  const noClass = removePerson(doc, 'siniflar', '9-A');
  assert.deepEqual(noClass.okul.dersler.map((course) => [course.ad, course.siniflar]), [['Koro', ['9-B']]]);
  assert.deepEqual(noClass.program, [{ ders: 0, yer: 7, boy: 1 }]);
  const noTeacher = removePerson(doc, 'ogretmenler', 'Bora Taş');
  assert.deepEqual(noTeacher.okul.dersler.map((course) => course.ogretmenler), [['Işık Kara'], [], []]);
  assert.equal(noTeacher.program, doc.program);
});

test('gün gün ders sayısı sınıfa göre değişir', () => {
  const only = (ad: string) => (item: { ad: string }) => item.ad === ad;
  const shorter = setDays(doc, only('9-A'), [8, 8, 8, 8, 6]);
  assert.equal(shorter.okul.saat, 8);
  assert.deepEqual(shorter.okul.siniflar[0]!.kapali, [38, 39]);
  assert.deepEqual(shorter.okul.siniflar[1]!.kapali, []);

  const longer = setDays(doc, only('9-B'), [9, 8, 8, 8, 8]);
  assert.equal(longer.okul.saat, 9);
  assert.deepEqual(longer.okul.siniflar.map((item) => dayCounts(longer.okul, item)), [[8, 8, 8, 8, 8], [9, 8, 8, 8, 8]]);
  assert.deepEqual(longer.program.map((block) => block.yer), [0, 10, 43, 7]);
  assert.equal(longer.okul.zil!.length, 9);

  const back = setDays(longer, () => true, [7, 7, 7, 7, 7]);
  assert.equal(back.okul.saat, 7);
  assert.deepEqual(back.okul.siniflar.map((item) => item.kapali), [[], []]);
});

test('gün kısalırken aradaki kapalı saat yerinde kalır', () => {
  const closed = { ...doc, okul: { ...doc.okul, siniflar: [{ ad: '9-A', kapali: [2, 7] }, { ad: '9-B' }] } };
  assert.deepEqual(setDays(closed, (item) => item.ad === '9-A', [6, 8, 8, 8, 8]).okul.siniflar[0]!.kapali, [2, 6, 7]);
  assert.deepEqual(setDays(closed, (item) => item.ad === '9-A', [8, 8, 8, 8, 8]).okul.siniflar[0]!.kapali, [2]);
});

test('ad değişince dersler de değişir', () => {
  const { okul } = rename(rename(doc, 'siniflar', '9-A', '9/A'), 'derslikler', 'Salon', 'Spor salonu');
  assert.deepEqual(okul.siniflar.map((item) => item.ad), ['9/A', '9-B']);
  assert.deepEqual(okul.dersler.map((course) => course.siniflar), [['9/A'], ['9/A'], ['9/A', '9-B']]);
  assert.equal(okul.dersler[1]!.derslik, 'Spor salonu');
});

test('günlük ders sayısı değişince bloklar aynı gün ve saatte kalır', () => {
  const next = resize(doc, doc.okul.gunler, 7, 4);
  assert.deepEqual(next.program, [
    { ders: 0, yer: 0, boy: 2 },
    { ders: 1, yer: 8, boy: 2, kilitli: true },
  ]);
  assert.deepEqual(resize(doc, doc.okul.gunler, 8, 1).program.map((block) => block.yer), [9, 39, 7]);
  const shorter = resize(doc, ['Pazartesi', 'Cuma', 'Cumartesi'], 8, 4);
  assert.deepEqual(shorter.program.map((block) => block.yer), [0, 15, 7]);
});

test('Excel satırları', () => {
  const { courses, errors } = parsePasted('Sınıf\tDers\tÖğretmen\tSaat\tDerslik\n9/A\tMatematik\tEce  Ak\t6\t\n9/A+9/B\tKoro\tCan Er, Su Ay\t1+1\tSalon\n\n9/C\tFizik\tCan Er\n9/C\tFizik\tCan Er\tçok');
  assert.deepEqual(courses, [
    { ad: 'Matematik', siniflar: ['9/A'], ogretmenler: ['Ece Ak'], dagilim: [2, 2, 2] },
    { ad: 'Koro', siniflar: ['9/A', '9/B'], ogretmenler: ['Can Er', 'Su Ay'], dagilim: [1, 1], derslik: 'Salon' },
  ]);
  assert.deepEqual(errors, ['5. satırda 3 sütun var, en az 4 olmalı.', '6. satırdaki saat anlaşılmadı: "çok"']);
});

test('dosya hem okul hem çizelge biçiminde açılır', () => {
  assert.deepEqual(readDoc(JSON.stringify(doc)), JSON.parse(JSON.stringify(doc)));
  assert.deepEqual(readDoc(JSON.stringify(doc.okul)).program, []);
  assert.throws(() => readDoc('{"a": 1}'), /benzemiyor/);
});
