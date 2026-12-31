import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fitBells, minutes, rhythm, ring, setBell, usual } from '../src/zil.ts';

test('saat okuma', () => {
  assert.deepEqual(['8:30', '08.30', '0830', '24:00', '8:75', 'sabah', ''].map(minutes), [510, 510, 510, null, null, null, null]);
});

test('zil saatleri ve geri okunan düzen', () => {
  const bells = ring(6, 4, usual);
  assert.deepEqual(bells, [
    ['08:30', '09:10'],
    ['09:20', '10:00'],
    ['10:10', '10:50'],
    ['11:00', '11:40'],
    ['12:25', '13:05'],
    ['13:15', '13:55'],
  ]);
  assert.deepEqual(rhythm(bells, 4), usual);
  assert.deepEqual(rhythm(ring(3, 1, { ...usual, ogle: 60 }), 1), { ...usual, ogle: 60 });
  assert.deepEqual(rhythm(ring(1, undefined, usual), undefined), usual);
});

test('ders sayısı değişince elle yazılan saatler kalır', () => {
  const own = ring(3, undefined, usual).with(2, ['10:20', '11:05']);
  assert.deepEqual(fitBells(own, undefined, 4, undefined), [...own, ['11:15', '11:55']]);
  assert.deepEqual(fitBells(own, undefined, 2, undefined), own.slice(0, 2));
  assert.deepEqual(fitBells(own, undefined, 3, 2)[2], ['10:45', '11:25']);
});

test('uzayan ders sonrakileri ancak taştığı kadar iter', () => {
  const bells = ring(3, undefined, usual);
  assert.deepEqual(setBell(bells, 0, 1, 555), bells.with(0, ['08:30', '09:15']));
  assert.deepEqual(setBell(bells, 0, 1, 570), [['08:30', '09:30'], ['09:30', '10:10'], ['10:20', '11:00']]);
  assert.match(setBell(bells, 1, 0, 545) as string, /1. ders 09:10/);
  assert.match(setBell(bells, 1, 0, 600) as string, /Bitiş/);
  assert.deepEqual(setBell(bells, 2, 1, 660), bells.with(2, ['10:10', '11:00']));
});
