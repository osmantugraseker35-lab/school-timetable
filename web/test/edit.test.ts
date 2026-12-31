import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addCourses, emptyDoc, parseBlocks, parsePasted, readDoc, removeCourses, rename, resize, setCourse, spread } from '../src/edit.ts';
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
  assert.deepEqual([1, 2, 3, 5, 6].map(spread), [[1], [2], [2, 1], [2, 2, 1], [2, 2, 2]]);
  assert.deepEqual(['5', '2+2+1', ' 3 + 1 ', '0', 'iki', ''].map(parseBlocks), [[2, 2, 1], [2, 2, 1], [3, 1], null, null, null]);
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

test('yalnızca blokları değişen dersin yeri silinir', () => {
  const history = doc.okul.dersler[1]!;
  assert.equal(setCourse(doc, 1, { ...history, dagilim: [1, 2] }).program, doc.program);
  assert.deepEqual(setCourse(doc, 1, { ...history, dagilim: [1, 1, 1] }).program.map((block) => block.ders), [0, 2]);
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
