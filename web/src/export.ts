import { rows, type Side } from './sheet.ts';
import type { Doc } from './types.ts';

/** Excel'in Türkçe kurulumu noktalı virgül bekler, harfleri doğru okuması için de başta BOM ister. */
export function toCsv({ okul, program }: Doc, side: Side): string {
  const quote = (text: string) => (/[;"\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
  const hours = okul.gunler.flatMap((day) => Array.from({ length: okul.saat }, (_, hour) => `${day} ${hour + 1}`));
  const lines = rows(okul, program, side).map((row) => {
    const cells: string[] = Array(hours.length).fill('');
    for (const { block } of row.segments.flatMap((segment) => segment.blocks)) {
      const course = okul.dersler[block.ders]!;
      const text = side === 'ogretmenler' ? `${course.siniflar.join('+')} ${course.ad}` : `${course.ad} (${course.ogretmenler.join(', ')})`;
      for (let slot = block.yer; slot < block.yer + block.boy; slot++) cells[slot] = [cells[slot], text].filter(Boolean).join(' / ');
    }
    return [row.name, ...cells];
  });
  return `\ufeff${[['', ...hours], ...lines].map((line) => line.map(quote).join(';')).join('\r\n')}\r\n`;
}

export function download(name: string, text: string, type: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
