import assert from 'node:assert/strict';
import { test } from 'node:test';

import { branchOf, KINDS, lessonsOf, short } from '../src/mufredat.ts';

const sum = (list: [string, number][]) => list.reduce((total, [, hours]) => total + hours, 0);

test('her düzeyin saatleri karardaki haftalık toplamı verir', () => {
  for (const [tur, kind] of Object.entries(KINDS)) {
    assert.ok(kind.dersler.every(([, hours]) => hours.length === kind.duzeyler.length), tur);
    kind.duzeyler.forEach((duzey, at) => {
      assert.equal(sum(lessonsOf(tur, duzey)), kind.toplam[at], `${tur} ${duzey}`);
      for (const alan of Object.keys(kind.alanlar ?? {})) assert.equal(sum(lessonsOf(tur, duzey, alan)), kind.toplam[at], `${tur} ${duzey} ${alan}`);
    });
  }
});

test('bir düzeyde aynı ders iki kez yazmaz', () => {
  for (const [tur, kind] of Object.entries(KINDS)) {
    for (const duzey of kind.duzeyler) {
      const names = lessonsOf(tur, duzey, 'Sayısal').map(([ad]) => ad);
      assert.equal(new Set(names).size, names.length, `${tur} ${duzey}`);
    }
  }
});

test('branşlar', () => {
  const pairs: [string, string | undefined, string | null][] = [
    ['Seçmeli Matematik', 'anadolu', 'Matematik'],
    ['T.C. İnkılap Tarihi ve Atatürkçülük', 'anadolu', 'Tarih'],
    ['T.C. İnkılap Tarihi ve Atatürkçülük', 'ortaokul', 'Sosyal Bilgiler'],
    ['Fen Bilimleri', 'ilkokul', 'Sınıf Öğretmenliği'],
    ['İngilizce', 'ilkokul', 'İngilizce'],
    ['Görsel Sanatlar/Müzik', 'fen', 'Görsel Sanatlar'],
    ['Müzik', 'ortaokul', 'Müzik'],
    ['Türk ve Batı Müziği Tarihi', 'muzik', 'Müzik'],
    ['Beden Eğitimi/Görsel Sanatlar/Müzik', 'sosyal', 'Beden Eğitimi'],
    ['Osmanlı Türkçesi', 'sosyal', 'Türk Dili ve Edebiyatı'],
    ['Türkçe', 'iho', 'Türkçe'],
    ['Dinler Tarihi', 'imamhatip', 'İHL Meslek Dersleri'],
    ['Sanat Tarihi', 'sosyal', 'Görsel Sanatlar'],
    ['Seçmeli Tarih', 'anadolu', 'Tarih'],
    ['Rehberlik ve Yönlendirme', 'fen', null],
    ['Seçmeli ders 2', 'fen', null],
    ['Satranç', undefined, 'Satranç'],
  ];
  assert.deepEqual(pairs.map(([ad, tur]) => branchOf(ad, tur)), pairs.map(([, , brans]) => brans));
});

test('kısa adlar', () => {
  assert.deepEqual(['Matematik', 'Seçmeli Fizik', 'Seçmeli Türk Dili ve Edebiyatı', 'Seçmeli ders 2', 'Seçmeli'].map(short), ['Mat', 'S.Fiz', 'S.TDE', 'Seç2', 'Seç']);
});
