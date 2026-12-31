import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';

import { paperOf } from '../src/cikti.ts';
import { addCourses, emptyDoc } from '../src/edit.ts';
import { draw, Picture, toPng, widthOf } from '../src/resim.ts';
import { crc32, zip } from '../src/zip.ts';

const { okul } = addCourses({ ...emptyDoc, okul: { ...emptyDoc.okul, ad: 'Deneme Lisesi', mudur: 'Işık Su' } }, [
  { ad: 'Matematik', siniflar: ['9-C'], ogretmenler: ['Ece Ağaç'], dagilim: [2, 2] },
  { ad: 'Görsel Sanatlar/Müzik', siniflar: ['9-C'], ogretmenler: ['Can Öz', 'Su İnce'], dagilim: [2] },
  { ad: 'Matematik', siniflar: ['10-A'], ogretmenler: ['Ece Ağaç'], dagilim: [1], derslik: 'Z-3' },
]);
const program = [
  { ders: 0, yer: 0, boy: 2 },
  { ders: 1, yer: 12, boy: 2 },
  { ders: 2, yer: 39, boy: 1 },
];
const doc = { okul, program };

test('sınıfın kâğıdı', () => {
  const paper = paperOf(doc, 'siniflar', '9-C', new Date(2026, 11, 31));
  assert.equal(paper.okul, 'DENEME LİSESİ MÜDÜRLÜĞÜ');
  assert.equal(paper.tarih, '31.12.2026');
  assert.equal(paper.saatler[0]!.saat, '08:30–09:10');
  assert.deepEqual(paper.gunler[0]!.saatler.slice(0, 3), [['MAT', 'E. Ağaç'], ['MAT', 'E. Ağaç'], []]);
  assert.deepEqual(paper.gunler[1]!.saatler[4]![1], 'C. Öz + S. İnce');
  assert.deepEqual(paper.dersler, [
    ['Görsel Sanatlar/Müzik', '2', 'Can Öz', ''],
    ['Görsel Sanatlar/Müzik', '2', 'Su İnce', ''],
    ['Matematik', '4', 'Ece Ağaç', ''],
  ]);
  assert.equal(paper.toplam, 6);
});

test('öğretmenin kâğıdı', () => {
  const paper = paperOf(doc, 'ogretmenler', 'Ece Ağaç');
  assert.deepEqual(paper.gunler[4]!.saatler[7], ['10-A', 'MAT']);
  assert.deepEqual(paper.dersler, [
    ['Matematik', '4', '9-C', ''],
    ['Matematik', '1', '10-A', 'Z-3'],
  ]);
  assert.equal(paper.toplam, 5);
});

test('harfler doğru alanı kaplar', () => {
  const ink = (text: string, size: number) => {
    const picture = new Picture(400, 200);
    picture.text(text, 20.3, 150.6, size);
    return picture.pixels.reduce((sum, shade) => sum + 255 - shade, 0) / 255;
  };
  // Dikdörtgen olan I harfinin alanı yazı tipinden bellidir, harf büyüdükçe alan karesiyle büyür.
  assert.ok(Math.abs(ink('I', 100) / ink('I', 50) - 4) < 0.05);
  for (const char of 'OğŞ8') assert.ok(Math.abs(ink(char, 120) / ink(char, 60) - 4) < 0.1, char);
  assert.ok(ink('İ', 100) > ink('I', 100));
  assert.equal(ink(' ', 100), 0);
  assert.ok(widthOf('Çok uzun bir ad', 30, 'kalin') > widthOf('Çok', 30, 'kalin'));
});

test('sığmayan yazı kutusundan taşmaz', () => {
  const picture = new Picture(300, 60);
  picture.text('Mustafa Kemal Karaosmanoğlu', 10, 40, 30, { room: 150 });
  let right = 0;
  picture.pixels.forEach((shade, at) => {
    if (shade < 250) right = Math.max(right, at % 300);
  });
  assert.ok(right > 120 && right <= 161, String(right));
});

test('PNG başka çözücüyle aynı resme açılır', async () => {
  const picture = draw(paperOf(doc, 'siniflar', '9-C'));
  const png = Buffer.from(await toPng(picture));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  const parts = new Map<string, Buffer>();
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    assert.equal(png.readUInt32BE(at + 8 + length), crc32(png.subarray(at + 4, at + 8 + length)));
    parts.set(png.subarray(at + 4, at + 8).toString(), png.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  assert.deepEqual([...parts.keys()], ['IHDR', 'pHYs', 'IDAT', 'IEND']);
  const raw = inflateSync(parts.get('IDAT')!);
  const { width, height } = picture;
  const row = new Uint8Array(width);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) row[x]! += raw[y * (width + 1) + 1 + x]!;
    assert.ok(Buffer.from(row).equals(picture.pixels.subarray(y * width, (y + 1) * width)));
  }
});

test('zip', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const bytes = Buffer.from(zip([{ name: '9-Ç.png', data: new Uint8Array([1, 2, 3]) }, { name: 'b.png', data: new Uint8Array([4]) }]));
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  const list = bytes.readUInt32LE(end + 16);
  assert.equal(bytes.readUInt32LE(list), 0x02014b50);
  assert.equal(list + bytes.readUInt32LE(end + 12), end);
  assert.equal(bytes.subarray(30, 38).toString(), '9-Ç.png');
});
