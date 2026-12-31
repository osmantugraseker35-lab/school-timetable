import assert from 'node:assert/strict';
import test from 'node:test';

import { addCourses, emptyDoc, resize } from '../src/edit.ts';
import { candidates, fillCovers, openLessons } from '../src/yerine.ts';

const base = addCourses(emptyDoc, [
  { ad: 'Fizik', siniflar: ['9-A'], ogretmenler: ['Ali'], dagilim: [2] },
  { ad: 'Fizik', siniflar: ['9-B'], ogretmenler: ['Banu'], dagilim: [2] },
  { ad: 'Müzik', siniflar: ['9-C'], ogretmenler: ['Cem'], dagilim: [1] },
  { ad: 'Fizik', siniflar: ['9-C'], ogretmenler: ['Ali', 'Deniz'], dagilim: [1] },
  { ad: 'Resim', siniflar: ['9-D'], ogretmenler: ['Ali'], dagilim: [1] },
]);
const doc = {
  okul: { ...base.okul, nobet: [{ yer: 'Bahçe', kisi: 1, gunler: [['Cem'], [], [], [], []] }] },
  program: [
    { ders: 0, yer: 0, boy: 2 },
    { ders: 1, yer: 2, boy: 2 },
    { ders: 2, yer: 1, boy: 1 },
    { ders: 3, yer: 5, boy: 1 },
    { ders: 4, yer: 2, boy: 1 },
  ],
};
const absence = { gun: 0, yok: ['Ali'], yerine: {} };

test('iki öğretmenli derste öteki geldiyse ders boş kalmaz', () => {
  assert.deepEqual(openLessons(doc, absence).map((lesson) => lesson.key), ['0/0', '4/2']);
  assert.deepEqual(openLessons(doc, { ...absence, yok: ['Ali', 'Deniz'] }).map((lesson) => lesson.key), ['0/0', '4/2', '3/5']);
  assert.deepEqual(openLessons(doc, { ...absence, gun: 1 }), []);
});

test('o saatte dersi olan yazılmaz, nöbetçi, aynı branş ve dersi az olan öne geçer', () => {
  const [physics, art] = openLessons(doc, absence);
  assert.deepEqual(candidates(doc, absence, physics!).map((item) => item.ad), ['Deniz', 'Banu']);
  assert.deepEqual(candidates(doc, absence, art!).map((item) => item.ad), ['Cem', 'Deniz']);
  assert.deepEqual(candidates(doc, absence, art!)[0]!.nedenler, ['nöbetçi', 'o gün 1 saat']);
});

test('elle yapılan seçim korunur, aynı kişi iki yere yazılmaz', () => {
  assert.deepEqual(fillCovers(doc, absence).yerine, { '0/0': 'Deniz', '4/2': 'Cem' });
  assert.deepEqual(fillCovers(doc, { ...absence, yerine: { '0/0': 'Banu', '4/2': '' } }).yerine, { '0/0': 'Banu', '4/2': '' });
  assert.deepEqual(fillCovers(doc, { ...absence, yerine: { '4/2': 'Banu' } }).yerine, { '0/0': 'Deniz', '4/2': 'Cem' });
});

test('hafta değişince derslerin istenmediği saatler kendi gününde kalır', () => {
  const wished = { ...doc, okul: { ...doc.okul, tercih: { Fizik: [1, 9, 15], Müzik: 'sabah' as const } } };
  assert.deepEqual(resize(wished, wished.okul.gunler, 7, 4).okul.tercih, { Fizik: [1, 8], Müzik: 'sabah' });
});
