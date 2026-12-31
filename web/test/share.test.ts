import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { addCourses, courseHours, emptyDoc, readDoc } from '../src/edit.ts';
import { balance, branchList, fillIn, handOver, needed, relieve, setStaff, staff } from '../src/share.ts';
import type { Course, Doc, Teacher } from '../src/types.ts';

const course = (sinif: string, ad: string, hours: number[], ...ogretmenler: string[]): Course => ({ ad, siniflar: [sinif], ogretmenler, dagilim: hours });
const make = (courses: Course[], teachers: Teacher[] = []): Doc => addCourses({ ...emptyDoc, okul: { ...emptyDoc.okul, ogretmenler: teachers } }, courses);
const loads = (doc: Doc) => Object.fromEntries(staff(doc.okul).map((member) => [member.ad, member.yuk]));

test('dengeleme az derslik öğretmene de ders verir, branş dışına çıkmaz', () => {
  const doc = make([
    ...['9-A', '9-B', '9-C', '9-D'].map((name) => course(name, 'Matematik', [2, 2, 2], 'Ece')),
    course('12-C', 'Seçmeli Matematik', [2, 2], 'Rana'),
    course('9-A', 'Fizik', [2], 'Can'),
  ]);
  const { doc: next, moved } = balance(doc);
  assert.deepEqual(loads(next), { Ece: 12, Rana: 16, Can: 2 });
  assert.equal(moved.length, 2);
  assert.equal(balance(next).doc, next);
});

test('haftalık sınır, kapalı gün ve günlük sınır aşılmaz', () => {
  const lessons = ['9-A', '9-B', '9-C', '9-D', '9-E'].map((name) => course(name, 'Matematik', [2, 2, 2]));
  const full = make(lessons, [
    { ad: 'Ece', verebildigi: ['Matematik'], haftadaEnCok: 12 },
    { ad: 'Can', verebildigi: ['Matematik'], gundeEnCok: 3, bosGun: 1 },
    { ad: 'Su', verebildigi: ['Fizik'] },
  ]);
  const next = fillIn(full).doc;
  assert.deepEqual(loads(next), { Ece: 12, Can: 12, Su: 0 });
  assert.equal(next.okul.dersler.filter((item) => item.ogretmenler.length === 0).length, 1);
});

test('fazlası olan öğretmenin yalnızca gereken dersi el değiştirir', () => {
  const doc = make(
    [
      ...['9-A', '9-B', '9-C'].map((name) => course(name, 'Matematik', [2, 2, 2], 'Ece')),
      course('9-D', 'Matematik', [2, 2], 'Ece'),
      course('9-E', 'Matematik', [2, 2, 2], 'Can'),
    ],
    [{ ad: 'Ece', haftadaEnCok: 18 }],
  );
  const { doc: next, moved } = relieve(doc, 'Ece');
  assert.deepEqual(loads(next), { Ece: 18, Can: 10 });
  assert.deepEqual(moved, [3]);
  const alone = make([course('9-A', 'Matematik', [2, 2, 2], 'Ece')], [{ ad: 'Ece', haftadaEnCok: 4 }]);
  assert.equal(relieve(alone, 'Ece').doc, alone);
});

test('rehberlik, sınıfın derslerine giren ve saati az olan öğretmene düşer', () => {
  const doc = make([
    course('9-A', 'Matematik', [2, 2, 2], 'Ece'),
    course('9-A', 'Fizik', [2], 'Can'),
    course('9-B', 'Kimya', [2], 'Su'),
    course('9-A', 'Rehberlik ve Yönlendirme', [1]),
  ]);
  assert.deepEqual(fillIn(doc).doc.okul.dersler[3]!.ogretmenler, ['Can']);
});

test('ilkokulda sınıfın dersleri tek öğretmende kalır', () => {
  const classes = ['1-A', '1-B', '2-A'];
  const doc = make(classes.flatMap((name) => [course(name, 'Türkçe', [2, 2, 2, 2, 2]), course(name, 'Matematik', [2, 2, 1]), course(name, 'Müzik', [1])]));
  const school = { ...doc.okul, siniflar: classes.map((ad) => ({ ad, tur: 'ilkokul' })) };
  assert.equal(needed(school, { ad: 'Sınıf Öğretmenliği', saat: 48 }), 3);
  const next = setStaff({ ...doc, okul: school }, 'Sınıf Öğretmenliği', 3);
  for (const name of classes) {
    const own = next.okul.dersler.filter((item) => item.siniflar[0] === name).flatMap((item) => item.ogretmenler);
    assert.equal(own.length, 3);
    assert.equal(new Set(own).size, 1);
  }
});

test('dersin bir kısmı devredilince programdaki yerleri bozulmaz', () => {
  const doc: Doc = {
    ...make([course('9-A', 'Matematik', [2, 2, 2], 'Ece')]),
    program: [
      { ders: 0, yer: 0, boy: 2 },
      { ders: 0, yer: 8, boy: 2 },
      { ders: 0, yer: 16, boy: 2 },
    ],
  };
  const slots = (table: Doc['program']) => table.flatMap((block) => Array.from({ length: block.boy }, (_, at) => block.yer + at)).sort((a, b) => a - b);

  const two = handOver(doc, 0, 'Ece', 'Can', 2);
  assert.deepEqual(two.okul.dersler.map((item) => [item.ogretmenler, item.dagilim]), [[['Ece'], [2, 2]], [['Can'], [2]]]);
  assert.deepEqual(slots(two.program), slots(doc.program));
  assert.deepEqual(two.program.map((block) => block.ders), [1, 0, 0]);

  const three = handOver(doc, 0, 'Ece', 'Can', 3);
  assert.deepEqual(three.okul.dersler.map((item) => item.dagilim), [[1, 2], [2, 1]]);
  assert.deepEqual(slots(three.program), slots(doc.program));
  for (const [id, item] of three.okul.dersler.entries()) {
    assert.deepEqual(three.program.filter((block) => block.ders === id).map((block) => block.boy).sort(), item.dagilim.toSorted());
  }

  assert.deepEqual(handOver(doc, 0, 'Ece', null, 6).okul.dersler[0]!.ogretmenler, []);
});

test('branşın öğretmen sayısı değişince saatler yeniden bölüşülür', () => {
  const doc = make(['9-A', '9-B', '9-C', '9-D', '9-E', '9-F'].map((name) => course(name, 'Matematik', [2, 2, 2])));
  const two = setStaff(doc, 'Matematik', 2);
  assert.deepEqual(Object.values(loads(two)), [18, 18]);
  const three = setStaff(two, 'Matematik', 3);
  assert.deepEqual(Object.values(loads(three)), [12, 12, 12]);
  const back = setStaff(three, 'Matematik', 2);
  assert.deepEqual(Object.values(loads(back)), [18, 18]);
  assert.equal(branchList(back.okul)[0]!.bos, 0);
});

test('örnek okulda öğretmeni olmayan ders ve sınırı aşan öğretmen yok', () => {
  const { okul } = readDoc(readFileSync(new URL('../../ornekler/lise.json', import.meta.url), 'utf8'));
  assert.ok(okul.dersler.every((item) => item.ogretmenler.length === 1));
  assert.ok(staff(okul).every((member) => member.yuk <= member.sinir && member.yuk >= 10));
  for (const { ad } of okul.siniflar) {
    assert.equal(okul.dersler.filter((item) => item.siniflar[0] === ad).reduce((sum, item) => sum + courseHours(item), 0), 40);
  }
});
