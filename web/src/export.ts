import { type List, paperOf, type Who } from './cikti.ts';
import { dil, t } from './dil.ts';
import { rows, type Side } from './sheet.ts';
import type { Doc } from './types.ts';
import { zip } from './zip.ts';

/** Excel Türkçe kurulumda noktalı virgül, İngilizcede virgül bekler. Harfleri doğru okuması için de başta BOM ister. */
export function toCsv({ okul, program }: Doc, side: Side): string {
  const comma = dil === 'en' ? ',' : ';';
  const quote = (text: string) => (/[;,"\n]/.test(text) && (text.includes(comma) || /["\n]/.test(text)) ? `"${text.replaceAll('"', '""')}"` : text);
  const hours = okul.gunler.flatMap((day) => Array.from({ length: okul.saat }, (_, hour) => `${t(day)} ${hour + 1}${okul.zil?.[hour] ? ` (${okul.zil[hour][0]})` : ''}`));
  const lines = rows(okul, program, side).map((row) => {
    const cells: string[] = Array(hours.length).fill('');
    for (const { block } of row.segments.flatMap((segment) => segment.blocks)) {
      const course = okul.dersler[block.ders]!;
      const text = side === 'ogretmenler' ? `${course.siniflar.join('+')} ${course.ad}` : `${course.ad} (${course.ogretmenler.join(', ')})`;
      for (let slot = block.yer; slot < block.yer + block.boy; slot++) cells[slot] = [cells[slot], text].filter(Boolean).join(' / ');
    }
    return [row.name, ...cells];
  });
  return `\ufeff${[['', ...hours], ...lines].map((line) => line.map(quote).join(comma)).join('\r\n')}\r\n`;
}

export function download(name: string, content: BlobPart, type: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Her sınıfın ya da öğretmenin kâğıdı, PNG olarak. */
export async function pictures(doc: Doc, side: Who, names: string[]): Promise<{ name: string; data: Uint8Array<ArrayBuffer> }[]> {
  // Harflerin çizgileri büyük, ancak resim istenince iner.
  const { draw, toPng } = await import('./resim.ts');
  const files = [];
  for (const name of names) files.push({ name: `${name.replaceAll(/[\\/:*?"<>|]/g, '-')}.png`, data: await toPng(draw(paperOf(doc, side, name))) });
  return files;
}

export async function listPicture(list: List): Promise<Uint8Array<ArrayBuffer>> {
  const { drawList, toPng } = await import('./resim.ts');
  return toPng(drawList(list));
}

/** Tek kişi seçildiyse PNG, birkaç kişi seçildiyse hepsini içeren zip iner. */
export async function downloadPictures(doc: Doc, side: Who, names: string[]): Promise<void> {
  const files = await pictures(doc, side, names);
  const [only] = files;
  if (files.length === 1) download(only!.name, only!.data, 'image/png');
  else download(t({ ogretmenler: 'ogretmen-programlari.zip', siniflar: 'sinif-programlari.zip', derslikler: 'derslik-programlari.zip' }[side]), zip(files), 'application/zip');
}
