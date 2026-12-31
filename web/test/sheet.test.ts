import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addCourses, emptyDoc } from '../src/edit.ts';
import { toCsv } from '../src/export.ts';
import { rows, shortName, tints } from '../src/sheet.ts';

const { okul } = addCourses({ ...emptyDoc, okul: { ...emptyDoc.okul, gunler: ['Pzt', 'Sal'], saat: 4, zil: undefined } }, [
  { ad: 'Seçmeli Fizik', siniflar: ['10-A'], ogretmenler: ['Işık Su Kara'], dagilim: [2, 1] },
  { ad: 'Fizik; "ileri"', siniflar: ['9-B'], ogretmenler: ['Işık Su Kara'], dagilim: [1] },
]);
const program = [
  { ders: 0, yer: 4, boy: 2 },
  { ders: 0, yer: 0, boy: 1 },
  { ders: 1, yer: 3, boy: 1 },
];

test('satırlar, boş saatler ve çakışmalar', () => {
  const [row] = rows(okul, program, 'ogretmenler');
  assert.equal(row!.load, 4);
  assert.deepEqual([...row!.gaps], [1, 2]);
  assert.deepEqual(row!.segments.map((segment) => [segment.start, segment.length, segment.blocks.map((item) => item.id)]), [[0, 1, [1]], [3, 1, [2]], [4, 2, [0]]]);
  const [clash] = rows(okul, [...program, { ders: 1, yer: 5, boy: 1 }], 'ogretmenler');
  assert.deepEqual(clash!.segments.at(-1)!.blocks.map((item) => item.id), [0, 3]);
});

test('kısaltmalar', () => {
  assert.deepEqual(['Işık Su Kara', 'Platon', 'Türk Dili ve Edebiyatı öğretmeni 2'].map(shortName), ['I. Kara', 'Platon', 'TDE 2']);
});

test('renk düzeye göre verilir', () => {
  assert.deepEqual(okul.dersler.map(tints(okul)), [1, 0]);
});

test('Excel dosyası', () => {
  assert.equal(
    toCsv({ okul, program }, 'ogretmenler'),
    '\ufeff;Pzt 1;Pzt 2;Pzt 3;Pzt 4;Sal 1;Sal 2;Sal 3;Sal 4\r\nIşık Su Kara;10-A Seçmeli Fizik;;;"9-B Fizik; ""ileri""";10-A Seçmeli Fizik;10-A Seçmeli Fizik;;\r\n',
  );
  assert.match(toCsv({ okul: { ...okul, zil: [['08:30', '09:10']] }, program }, 'siniflar'), /;Pzt 1 \(08:30\);Pzt 2;/);
});
