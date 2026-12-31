import { type List, officeOf, type Paper, today } from './cikti.ts';
import { t } from './dil.ts';
import { crc32, join } from './zip.ts';
import glyphs from './harfler.json' with { type: 'json' };

type Weight = 'normal' | 'kalin';
type Align = 'sol' | 'orta' | 'sag';
/** İlk sayı harfin genişliği, gerisi 0 git, 1 doğru, 2 eğri diye işaretli noktalar. Bir em 1000 birim. */
type Glyph = number[];
const fonts = glyphs as Record<Weight, Record<string, Glyph>>;

/** Yazı tipinde olmayan harfin yerine aksansızı, o da yoksa soru işareti. */
function glyphOf(char: string, weight: Weight): Glyph {
  const font = fonts[weight];
  return font[char] ?? font[char.normalize('NFD')[0]!] ?? font['?']!;
}

export const widthOf = (text: string, size: number, weight: Weight) =>
  [...text].reduce((sum, char) => sum + glyphOf(char, weight)[0]!, 0) * (size / 1000);

/**
 * Gri tonlu resim. Tuval kullanılmaz: gizlilik ayarı sıkı tarayıcılar (Firefox’un resistFingerprinting ayarı) tuvalden
 * okunan resmi bozuyor.
 */
export class Picture {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8Array(width * height).fill(255);
  }

  rect(x: number, y: number, width: number, height: number, shade: number): void {
    const [left, right] = [Math.round(x), Math.round(x + width)];
    for (let row = Math.round(y); row < Math.round(y + height); row++) this.pixels.fill(shade, row * this.width + left, row * this.width + right);
  }

  /** `y` yazının taban çizgisidir. Sığmayan yazı önce küçülür, yine sığmazsa kısalır. */
  text(text: string, x: number, y: number, size: number, { weight = 'normal', align = 'sol', room = Infinity }: { weight?: Weight; align?: Align; room?: number } = {}): void {
    let fitted = text;
    let own = size;
    const full = widthOf(text, size, weight);
    if (full > room) {
      own = size * Math.max(0.72, room / full);
      while (fitted.length > 1 && widthOf(`${fitted}…`, own, weight) > room && widthOf(text, own, weight) > room + 0.5) fitted = fitted.slice(0, -1).trimEnd();
      if (fitted !== text) fitted += '…';
    }
    const width = widthOf(fitted, own, weight);
    let at = align === 'sol' ? x : align === 'orta' ? x - width / 2 : x - width;
    for (const char of fitted) {
      const glyph = glyphOf(char, weight);
      this.#glyph(glyph, at, y, own / 1000);
      at += glyph[0]! * (own / 1000);
    }
  }

  /** Her pikselin harfin içinde kalan alanı, kenarların piksel piksel işaretli alanlarından toplanır. */
  #glyph(glyph: Glyph, x: number, y: number, scale: number): void {
    const lines: number[] = [];
    let [startX, startY, nowX, nowY] = [0, 0, 0, 0];
    const line = (toX: number, toY: number) => {
      lines.push(nowX, nowY, toX, toY);
      [nowX, nowY] = [toX, toY];
    };
    const px = (value: number) => x + value * scale;
    const py = (value: number) => y - value * scale;
    for (let at = 1; at < glyph.length; ) {
      const kind = glyph[at++];
      const [toX, toY] = [px(glyph[at++]!), py(glyph[at++]!)];
      if (kind === 0) {
        line(startX, startY);
        [startX, startY, nowX, nowY] = [toX, toY, toX, toY];
      } else if (kind === 1) {
        line(toX, toY);
      } else {
        const [endX, endY, fromX, fromY] = [px(glyph[at++]!), py(glyph[at++]!), nowX, nowY];
        const steps = Math.max(2, Math.ceil(Math.sqrt(Math.hypot(fromX - 2 * toX + endX, fromY - 2 * toY + endY))) * 2);
        for (let step = 1; step <= steps; step++) {
          const t = step / steps;
          line((1 - t) ** 2 * fromX + 2 * t * (1 - t) * toX + t * t * endX, (1 - t) ** 2 * fromY + 2 * t * (1 - t) * toY + t * t * endY);
        }
      }
    }
    line(startX, startY);
    if (glyph.length < 2) return;

    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let at = 4; at < lines.length; at += 2) {
      left = Math.min(left, lines[at]!);
      right = Math.max(right, lines[at]!);
      top = Math.min(top, lines[at + 1]!);
      bottom = Math.max(bottom, lines[at + 1]!);
    }
    [left, top, right, bottom] = [Math.max(0, Math.floor(left)), Math.max(0, Math.floor(top)), Math.min(this.width - 1, Math.ceil(right)), Math.min(this.height, Math.ceil(bottom))];
    if (right <= left || bottom <= top) return;
    const wide = right - left + 2;
    const cover = new Float32Array(wide * (bottom - top));
    for (let at = 4; at < lines.length; at += 4) {
      const [x0, y0, x1, y1] = [lines[at]! - left, lines[at + 1]! - top, lines[at + 2]! - left, lines[at + 3]! - top];
      if (y0 === y1) continue;
      const sign = y0 < y1 ? 1 : -1;
      const [topX, topY, lowX, lowY] = sign > 0 ? [x0, y0, x1, y1] : [x1, y1, x0, y0];
      const slope = (lowX - topX) / (lowY - topY);
      for (let row = Math.max(0, Math.floor(topY)); row < Math.min(bottom - top, Math.ceil(lowY)); row++) {
        const [from, to] = [Math.max(topY, row), Math.min(lowY, row + 1)];
        const [a, b] = [topX + (from - topY) * slope, topX + (to - topY) * slope];
        const [near, far] = a < b ? [a, b] : [b, a];
        // Pikselin kenarın sağında kalan payı. Her sütuna öncekinden farkı yazılır, sonda soldan sağa toplanır.
        let before = 0;
        for (let column = Math.max(0, Math.floor(near)); column <= Math.ceil(far) && column < wide; column++) {
          const share = area(near, far, column + 1) - area(near, far, column);
          cover[row * wide + column]! += (to - from) * sign * (share - before);
          before = share;
        }
      }
    }
    for (let row = 0; row < bottom - top; row++) {
      let sum = 0;
      for (let column = 0; column <= right - left; column++) {
        sum += cover[row * wide + column]!;
        const at = (top + row) * this.width + left + column;
        this.pixels[at] = this.pixels[at]! * (1 - Math.min(1, Math.abs(sum))) + 0.5;
      }
    }
  }
}

/** `near` ile `far` arasında eğik inen kenarın sağında `x` sütununa kadar kalan alan. */
function area(near: number, far: number, x: number): number {
  if (x <= near) return 0;
  if (x >= far) return x - (near + far) / 2;
  return (x - near) ** 2 / (2 * (far - near));
}

/** 200 dpi’de A4’ün eni. */
const [WIDTH, DPI] = [1654, 200];
const EDGE = 110;

export function draw(paper: Paper): Picture {
  // Ders saati çoksa kâğıt yana doğru büyür.
  const width = Math.max(WIDTH, 2 * EDGE + 190 + paper.saatler.length * 96);
  const wide = width - 2 * EDGE;
  const [tableTop, headHeight, rowHeight, listRow] = [400, 92, 108, 46];
  const tableHeight = headHeight + rowHeight * paper.gunler.length;
  const listTop = tableTop + tableHeight + 90;
  const picture = new Picture(width, listTop + listRow * (paper.dersler.length + 1) + EDGE);

  if (paper.okul) picture.text(paper.okul, width / 2, 150, 38, { weight: 'kalin', align: 'orta', room: wide });
  picture.text(t('Haftalık ders programı'), EDGE, 250, 28);
  picture.text(`${paper.kim}:`, EDGE, 325, 28);
  picture.text(paper.ad, EDGE + widthOf(`${paper.kim}:  `, 28, 'normal'), 325, 46, { weight: 'kalin', room: 680 });
  const right = width - EDGE;
  picture.text(paper.tarih, right, 210, 26, { align: 'sag' });
  if (paper.mudur) {
    picture.text(paper.mudur, right, 320, 26, { align: 'sag', room: 420 });
    picture.text(t('Okul Müdürü'), right, 354, 24, { align: 'sag' });
  }

  const dayWidth = 190;
  const column = (wide - dayWidth) / paper.saatler.length;
  const left = (hour: number) => EDGE + dayWidth + hour * column;
  picture.rect(EDGE, tableTop, wide, headHeight, 236);
  picture.rect(EDGE, tableTop, dayWidth, tableHeight, 236);
  paper.saatler.forEach(({ no, saat }, hour) => {
    const middle = left(hour) + column / 2;
    picture.text(String(no), middle, tableTop + (saat ? 42 : 58), 32, { weight: 'kalin', align: 'orta' });
    if (saat) picture.text(saat, middle, tableTop + 75, 21, { align: 'orta', room: column - 10 });
  });
  paper.gunler.forEach(({ ad, saatler }, day) => {
    const top = tableTop + headHeight + day * rowHeight;
    picture.text(ad, EDGE + 14, top + 64, 28, { weight: 'kalin', room: dayWidth - 24 });
    saatler.forEach(([first = '', second = ''], hour) => {
      const middle = left(hour) + column / 2;
      picture.text(first, middle, top + 50, 32, { weight: 'kalin', align: 'orta', room: column - 14 });
      picture.text(second, middle, top + 84, 24, { align: 'orta', room: column - 14 });
    });
  });
  for (let row = 0; row <= paper.gunler.length; row++) picture.rect(EDGE, tableTop + headHeight + row * rowHeight, wide, 2, 0);
  picture.rect(EDGE, tableTop, wide, 2, 0);
  for (let hour = 0; hour <= paper.saatler.length; hour++) {
    const thick = hour === paper.ogle ? 6 : 2;
    picture.rect(left(hour) - thick / 2, tableTop, thick, tableHeight, 0);
  }
  picture.rect(EDGE - 1, tableTop, 2, tableHeight + 2, 0);

  const columns: { x: number; room: number; align?: Align }[] = [
    { x: EDGE, room: 610 },
    { x: EDGE + 670, room: 80, align: 'orta' },
    { x: EDGE + 740, room: 380 },
    { x: EDGE + 1140, room: wide - 1140 },
  ];
  const line = (cells: string[], y: number, weight: Weight) =>
    cells.forEach((cell, at) => picture.text(cell, columns[at]!.x, y, 27, { weight, align: columns[at]!.align, room: columns[at]!.room }));
  line(paper.basliklar, listTop, 'kalin');
  picture.rect(EDGE, listTop + 14, wide, 2, 0);
  paper.dersler.forEach((cells, at) => line(cells, listTop + (at + 1) * listRow + 4, 'normal'));
  const end = listTop + (paper.dersler.length + 1) * listRow;
  picture.rect(EDGE, end - 28, wide, 2, 0);
  line([t('Toplam'), String(paper.toplam)], end + 6, 'kalin');
  return picture;
}

/** Yazıyı sütunun enine göre satırlara böler. Sığmayan tek kelime sonradan sıkıştırılır. */
function wrap(text: string, size: number, room: number): string[] {
  return text.split('\n').flatMap((part) => {
    const lines = [''];
    for (const word of part.split(' ')) {
      const longer = `${lines.at(-1)} ${word}`.trim();
      if (lines.at(-1) === '' || widthOf(longer, size, 'normal') <= room) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    return lines;
  });
}

export function drawList({ okul, baslik, alt, basliklar, enler, satirlar }: List): Picture {
  const wide = WIDTH - 2 * EDGE;
  const [size, line, pad] = [27, 36, 14];
  const whole = enler.reduce((sum, share) => sum + share, 0);
  const widths = enler.map((share) => (wide * share) / whole);
  const lefts = widths.map((_, at) => EDGE + widths.slice(0, at).reduce((sum, width) => sum + width, 0));
  const rows = [basliklar, ...satirlar].map((cells) => cells.map((cell, at) => wrap(cell, size, widths[at]! - 2 * pad)));
  const heights = rows.map((cells) => Math.max(...cells.map((lines) => lines.length)) * line + 2 * pad);
  const under = alt ? wrap(alt, 28, wide) : [];
  const office = officeOf(okul);
  const head = office ? 240 : 140;
  const top = head + 50 + under.length * 38;
  const height = heights.reduce((sum, own) => sum + own, 0);
  const picture = new Picture(WIDTH, top + height + EDGE);

  if (office) picture.text(office, WIDTH / 2, 130, 38, { weight: 'kalin', align: 'orta', room: wide });
  picture.text(baslik, EDGE, head, 40, { weight: 'kalin', room: wide - 220 });
  picture.text(today(), WIDTH - EDGE, head, 26, { align: 'sag' });
  under.forEach((text, at) => picture.text(text, EDGE, head + 52 + at * 38, 28));
  picture.rect(EDGE, top, wide, heights[0]!, 236);
  let y = top;
  rows.forEach((cells, row) => {
    picture.rect(EDGE, y, wide, 2, 0);
    cells.forEach((lines, at) => lines.forEach((text, down) => picture.text(text, lefts[at]! + pad, y + pad + 27 + down * line, size, { weight: row === 0 ? 'kalin' : 'normal', room: widths[at]! - 2 * pad })));
    y += heights[row]!;
  });
  picture.rect(EDGE, y, wide, 2, 0);
  for (const x of [...lefts, EDGE + wide]) picture.rect(x - 1, top, 2, height + 2, 0);
  return picture;
}

/** Renkli kutu: sol, üst, en, boy ve rengi. Yazı üstüne siyah basılır. */
export type Tint = [x: number, y: number, width: number, height: number, rgb: [number, number, number]];

function colored(gray: Uint8Array, width: number, tints: Tint[]): Uint8Array {
  const rgb = new Uint8Array(gray.length * 3).fill(255);
  for (const [x, y, w, h, color] of tints) {
    for (let row = Math.round(y); row < Math.round(y + h); row++) {
      for (let column = Math.round(x); column < Math.round(x + w); column++) rgb.set(color, (row * width + column) * 3);
    }
  }
  for (let at = 0; at < rgb.length; at++) rgb[at] = (rgb[at]! * gray[(at / 3) | 0]!) / 255;
  return rgb;
}

export async function toPng({ width, height, pixels }: Picture, tints?: Tint[]): Promise<Uint8Array<ArrayBuffer>> {
  // Her satır üstündekinden farkıyla yazılır, çoğu satır üstünün aynısı.
  const bytes = tints ? colored(pixels, width, tints) : pixels;
  const line = tints ? width * 3 : width;
  const raw = new Uint8Array((line + 1) * height);
  for (let row = 0; row < height; row++) {
    const at = row * (line + 1);
    raw[at] = 2;
    for (let x = 0; x < line; x++) raw[at + 1 + x] = bytes[row * line + x]! - (row > 0 ? bytes[(row - 1) * line + x]! : 0);
  }
  const packed = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();

  const chunk = (type: string, data: Uint8Array) => {
    const bytes = new Uint8Array(data.length + 12);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, data.length);
    bytes.set(new TextEncoder().encode(type), 4);
    bytes.set(data, 8);
    view.setUint32(data.length + 8, crc32(bytes.subarray(4, data.length + 8)));
    return bytes;
  };
  const header = new DataView(new ArrayBuffer(13));
  header.setUint32(0, width);
  header.setUint32(4, height);
  // 8 bit, gri tonlu ya da renkli.
  header.setUint8(8, 8);
  header.setUint8(9, tints ? 2 : 0);
  const density = new DataView(new ArrayBuffer(9));
  const perMeter = Math.round(DPI / 0.0254);
  density.setUint32(0, perMeter);
  density.setUint32(4, perMeter);
  density.setUint8(8, 1);
  return join([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', new Uint8Array(header.buffer)),
    chunk('pHYs', new Uint8Array(density.buffer)),
    chunk('IDAT', new Uint8Array(packed)),
    chunk('IEND', new Uint8Array()),
  ]);
}
