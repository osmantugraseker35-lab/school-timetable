/** Dil değişince sayfa yeniden yüklenir. Henüz eklenmemiş yazılar o bir yüklemede korunur. */
const KEY = 'school-timetable:taslak';

interface Box {
  value?: string;
  dataset: { koru?: string; deger?: string };
}

function take(): Record<string, string> {
  try {
    const text = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return text ? (JSON.parse(text) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

const drafts = take();

/** `data-koru` taşıyan kutuların yazdığını, kutu değilse `data-deger`ini saklar. */
export function keepDrafts(boxes: Iterable<Box>): void {
  const found: Record<string, string> = {};
  for (const { value, dataset } of boxes) {
    const text = value ?? dataset.deger;
    if (dataset.koru && text) found[dataset.koru] = text;
  }
  try {
    sessionStorage.setItem(KEY, JSON.stringify(found));
  } catch {
    // Depolama kapalıysa taslak yenilemede gider.
  }
}

export function takeDraft(key: string): string | undefined {
  const text = drafts[key];
  delete drafts[key];
  return text;
}
