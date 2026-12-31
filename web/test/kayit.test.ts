import assert from 'node:assert/strict';
import test from 'node:test';

import { emptyDoc } from '../src/edit.ts';
import { Shelf, suggestName } from '../src/kayit.ts';

class Box {
  #map = new Map<string, string>();
  room = Infinity;
  get length() {
    return this.#map.size;
  }
  key = (at: number) => [...this.#map.keys()][at] ?? null;
  getItem = (key: string) => this.#map.get(key) ?? null;
  removeItem = (key: string) => void this.#map.delete(key);
  setItem = (key: string, value: string) => {
    if (value.length > this.room) throw new Error('QuotaExceededError');
    this.#map.set(key, value);
  };
}

const school = (ad: string) => ({ ...emptyDoc, okul: { ...emptyDoc.okul, ad } });

test('kaydedilen program adıyla geri açılır, yeniden kaydedince üstüne yazılır', () => {
  const box = new Box();
  box.setItem('cizelge', '{}');
  const shelf = new Shelf(box);
  shelf.put('1. dönem', school('A'), 1);
  shelf.put('2. dönem', school('B'), 2);
  shelf.put('1. dönem', school('C'), 3);
  assert.deepEqual(shelf.list().map(({ ad, tarih }) => [ad, tarih]), [['1. dönem', 3], ['2. dönem', 2]]);
  assert.deepEqual(shelf.get('1. dönem')!.doc, school('C'));
  shelf.remove('1. dönem');
  assert.equal(shelf.get('1. dönem'), null);
  assert.equal(shelf.list().length, 1);
});

test('yer kalmayınca eski kayıt durur, bozuk kayıt listeyi bozmaz', () => {
  const box = new Box();
  const shelf = new Shelf(box);
  shelf.put('a', school('A'), 1);
  box.setItem('cizelge-kayit:bozuk', '{"tarih":1');
  box.room = 10;
  assert.throws(() => shelf.put('a', school('B')), /yer kalmadı/);
  assert.deepEqual(shelf.list().map((item) => item.doc.okul.ad), ['A']);
  assert.throws(() => new Shelf(null).put('a', school('A')), /izin vermiyor/);
  assert.deepEqual(new Shelf(null).list(), []);
});

test('önerilen ad eğitim yılını yazar, alınmışsa sayı ekler', () => {
  const at = (month: number) => new Date(2026, month, 15);
  assert.equal(suggestName(emptyDoc, [], at(5)), '2025-2026 ders programı');
  assert.equal(suggestName(school('Örnek Lisesi'), [], at(8)), 'Örnek Lisesi 2026-2027 ders programı');
  assert.equal(suggestName(emptyDoc, ['2026-2027 ders programı', '2026-2027 ders programı 2'], at(8)), '2026-2027 ders programı 3');
});
