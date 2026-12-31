import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { readDoc } from '../src/edit.ts';
import { at, bag, clashes, emptyStudent, fromSchool, hoursPerDay, movePlaced, nowAndNext, dayOf, place, placedHours, readStudent, removeLesson, schoolSpan, setGrade, setHours, suggest, today, usualPlan, type Student, WEEK } from '../src/ogrenci.ts';
import { KINDS } from '../src/mufredat.ts';
import { StudentStore } from '../src/ogrenciKayit.ts';

const school = readDoc(readFileSync(new URL('../../ornekler/lise.json', import.meta.url), 'utf8'));
const base = setGrade(emptyStudent, 'anadolu', 9);
const filled = base.gunler.reduce((student, gun) => [0, 1, 2, 3, 4, 5, 6, 7].reduce((s, saat) => place(s, { gun, saat, ders: 1 }), student), base);

test('okul türü günlük ders sayısını belirler', () => {
  assert.equal(hoursPerDay('ilkokul', 1), 6);
  assert.equal(hoursPerDay('ortaokul', 5), 7);
  assert.equal(hoursPerDay('anadolu', 9), 8);
  assert.equal(hoursPerDay('fen', 12), 8);
  for (const [tur, kind] of Object.entries(KINDS)) {
    for (const duzey of kind.duzeyler) {
      const student = setGrade(emptyStudent, tur, duzey);
      assert.equal(student.zil.length, hoursPerDay(tur, duzey));
      assert.ok(student.zil.length * student.gunler.length >= student.dersler.reduce((sum, l) => sum + l.saat, 0), `${tur} ${duzey}`);
    }
  }
});

test('aynı saate ikinci ders yazılınca ilki yerinde kalır ve uyarılır', () => {
  let student = place(base, { gun: 'Salı', saat: 2, ders: 1 });
  student = place(student, { gun: 'Salı', saat: 3, ders: 2 });
  student = movePlaced(student, { gun: 'Salı', saat: 3, ders: 2 }, 'Salı', 2);
  assert.deepEqual(at(student, 'Salı', 2).map((item) => item.ders), [1, 2]);
  assert.equal(at(student, 'Salı', 3).length, 0);
  assert.equal(clashes(student).length, 1);
  assert.match(clashes(student)[0]!, /Salı 3\. ders/);
  assert.equal(place(student, { gun: 'Salı', saat: 2, ders: 1 }), student);
});

test('okul dışı iş okul saatine ya da başka işe denk gelirse uyarılır', () => {
  const extra = (no: number, bas: number, bit: number) => ({ no, gun: 'Pazartesi', bas, bit, tur: 'kurs' as const, ad: '' });
  const student: Student = { ...filled, disi: [extra(1, 600, 660), extra(2, 1100, 1160), extra(3, 1150, 1200)] };
  const lines = clashes(student);
  assert.equal(lines.length, 2);
  assert.match(lines[0]!, /okul saatine/);
  assert.match(lines[1]!, /aynı saatte/);
});

test('önerilen çalışma dolu yere yazılmaz ve günlük sınırı aşmaz', () => {
  const busy = WEEK.map((gun, index) => ({ no: index + 1, gun, bas: 17 * 60 + 20, bit: 18 * 60 + 35, tur: 'kurs' as const, ad: 'Kurs' }));
  const own = { no: 20, gun: 'Pazar', bas: 600, bit: 690, tur: 'calisma' as const, ad: 'Kendi çalışmam' };
  const student: Student = { ...filled, disi: [...busy, own] };
  const plan = { ...usualPlan, dersler: [1, 2, 3], sinir: 130, haftaIci: [15 * 60, 21 * 60] as [number, number] };
  const next = suggest(student, plan);
  const added = next.disi.filter((extra) => extra.oneri);
  assert.ok(added.length > 0);
  for (const extra of added) {
    const [from, to] = ['Cumartesi', 'Pazar'].includes(extra.gun) ? plan.haftaSonu : plan.haftaIci;
    assert.ok(extra.bas >= from && extra.bit <= to);
    const span = schoolSpan(student, extra.gun);
    for (const [bas, bit] of [...student.disi.filter((o) => o.gun === extra.gun).map((o) => [o.bas, o.bit]), ...(span ? [span] : [])]) assert.ok(extra.bit <= bas! || extra.bas >= bit!, `${extra.gun} ${extra.bas}`);
  }
  for (const gun of WEEK) {
    const sum = next.disi.filter((e) => e.gun === gun && e.tur === 'calisma').reduce((total, e) => total + e.bit - e.bas, 0);
    assert.ok(sum <= 130, `${gun} ${sum}`);
  }
  assert.equal(clashes(next).length, clashes(student).length);
  assert.deepEqual(next.disi.slice(0, 8), student.disi);
  assert.deepEqual(suggest(next, plan).disi, next.disi);
  assert.deepEqual(suggest(next, { ...plan, dersler: [] }).disi, student.disi);
});

test('ders silinince yerleri, ders sayısı azalınca fazla saatler gider', () => {
  assert.equal(removeLesson(filled, 1).yerler.length, 0);
  assert.equal(setHours(filled, 6, filled.zil.slice(0, 6), 4).yerler.length, 30);
});

test('okulun programından sınıfın dersleri, yerleri ve saatleri gelir', () => {
  const sinif = school.okul.siniflar[0]!.ad;
  const id = school.okul.dersler.findIndex((course) => course.siniflar.includes(sinif));
  const program = [{ ders: id, yer: school.okul.saat + 1, boy: 2 }];
  const student = fromSchool({ ...emptyStudent, ad: 'Deneme' }, { okul: school.okul, program }, sinif);
  const total = school.okul.dersler.filter((c) => c.siniflar.includes(sinif)).reduce((sum, c) => sum + c.dagilim.reduce((a, b) => a + b, 0), 0);
  assert.equal(student.dersler.reduce((sum, lesson) => sum + lesson.saat, 0), total);
  assert.equal(student.ad, 'Deneme');
  assert.equal(student.zil.length, school.okul.saat);
  const lesson = student.dersler.find((item) => item.ad === school.okul.dersler[id]!.ad)!;
  assert.equal(placedHours(student, lesson.no), 2);
  assert.deepEqual(student.yerler.map((item) => [item.gun, item.saat]), [['Salı', 1], ['Salı', 2]]);
});

test('bugün, sıradaki ders ve yarının çantası', () => {
  const student = place(place(base, { gun: 'Pazartesi', saat: 0, ders: 1 }), { gun: 'Pazartesi', saat: 1, ders: 2 });
  const entries = dayOf(student, 'Pazartesi');
  assert.equal(nowAndNext(entries, 515).simdi[0]!.ad, student.dersler[0]!.ad);
  assert.equal(nowAndNext(entries, 515).siradaki!.ad, student.dersler[1]!.ad);
  assert.equal(nowAndNext(entries, 1200).siradaki, undefined);
  assert.equal(bag(student, 'Cuma')!.gun, 'Pazartesi');
  assert.equal(bag(student, 'Pazar')!.dersler.length, 2);
  assert.equal(bag(base, 'Pazar'), null);
  // 2026-09-14 Pazartesi, Türkiye saatiyle 00.30
  assert.deepEqual(today(new Date('2026-09-13T21:30:00Z')), { gun: 'Pazartesi', dakika: 30 });
});

test('öğrenci dosyası ve okul dosyası birbirine karışmaz', () => {
  assert.deepEqual(readStudent(JSON.stringify(filled)), filled);
  assert.equal(readStudent(JSON.stringify(school)), null);
  assert.throws(() => readDoc(JSON.stringify(filled)), /öğrenci/);
  assert.throws(() => readStudent('{"tur":"ogrenci","yerler":5}'));
});

test('öğrenci kaydı okul kaydına dokunmaz, yeniden açılınca aynen gelir', () => {
  const box = new Map<string, string>([['cizelge', 'okulun kaydı']]);
  const storage = { getItem: (key: string) => box.get(key) ?? null, setItem: (key: string, value: string) => void box.set(key, value) };
  const store = new StudentStore(storage);
  store.edit(() => filled);
  store.edit((old) => removeLesson(old, 1));
  store.undo();
  assert.deepEqual(new StudentStore(storage).get().student, filled);
  assert.equal(box.get('cizelge'), 'okulun kaydı');
  box.set('cizelge-ogrenci', '{bozuk');
  const broken = new StudentStore(storage);
  assert.ok(broken.get().problem);
  assert.equal(box.get('cizelge-ogrenci-yedek'), '{bozuk');
});
