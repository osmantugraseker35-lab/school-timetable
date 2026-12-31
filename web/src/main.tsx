import '@fontsource-variable/sofia-sans/wght.css';
import '@fontsource-variable/sofia-sans-extra-condensed/wght.css';
import './style.css';

import { createRoot } from 'react-dom/client';

import exampleText from '../../ornekler/lise.json?raw';
import wasmUrl from './cizelge.wasm?url';
import { t } from './dil.ts';
import { emptyDoc, readDoc } from './edit.ts';
import { Engine } from './engine.ts';
import { Shelf } from './kayit.ts';
import { Root } from './Kip.tsx';
import { StudentStore } from './ogrenciKayit.ts';
import { Store } from './store.ts';
import type { Doc } from './types.ts';

const KEY = 'cizelge';
const root = document.getElementById('kok')!;
const example = localize(readDoc(exampleText));

/** Sayfanın ilk sürümündeki örnek okul mu? Öğretmen saatleri dengesizdi, elle değiştirilmemişse yenisi açılır. */
function isOldExample({ okul }: Doc): boolean {
  let hash = 0x811c9dc5;
  for (const char of okul.dersler.map((course) => [course.ad, course.siniflar, course.ogretmenler, course.dagilim].join()).join('|')) {
    hash = Math.imul(hash ^ char.codePointAt(0)!, 0x1000193) >>> 0;
  }
  return hash === 2797272030;
}

/** Örnek okulun ders ve derslik adları seçili dilde açılır. */
function localize(doc: Doc): Doc {
  const { okul } = doc;
  return {
    ...doc,
    okul: {
      ...okul,
      derslikler: okul.derslikler.map((room) => ({ ...room, ad: t(room.ad) })),
      dersler: okul.dersler.map((course) => ({ ...course, ad: t(course.ad), derslik: course.derslik && t(course.derslik) })),
      ogretmenler: okul.ogretmenler.map((teacher) => ({ ...teacher, verebildigi: teacher.verebildigi?.map((lesson) => t(lesson)) })),
      tercih: okul.tercih && Object.fromEntries(Object.entries(okul.tercih).map(([lesson, wish]) => [t(lesson), wish])),
    },
  };
}

/** Depolama kapalıysa ona dokunmak bile hata atar. */
function storage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

function saved(): Doc | null {
  try {
    const text = localStorage.getItem(KEY);
    const doc = text ? readDoc(text) : null;
    return doc && isOldExample(doc) ? null : doc;
  } catch {
    return null;
  }
}

try {
  const engine = await Engine.load(wasmUrl);
  const store = new Store(engine, saved() ?? emptyDoc, () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));

  let written = store.get().doc;
  const save = () => {
    const { doc } = store.get();
    if (doc === written) return;
    written = doc;
    try {
      localStorage.setItem(KEY, JSON.stringify(doc));
    } catch {
      // Depolama kapalıysa dosyaya kaydetmek hâlâ mümkün.
    }
  };
  let timer = 0;
  store.subscribe(() => {
    clearTimeout(timer);
    timer = window.setTimeout(save, 400);
  });
  addEventListener('pagehide', save);

  const onUncaughtError = (error: unknown) => {
    console.error(error);
    document.body.textContent = t('Sayfada bir hata oldu. Verin kayıtlı, sayfayı yenileyince geri gelir.');
  };
  createRoot(root, { onUncaughtError }).render(<Root store={store} shelf={new Shelf(storage())} example={example} student={new StudentStore(storage())} box={storage()} />);
} catch (error) {
  root.textContent = t('Sayfa açılamadı. {0}', error instanceof Error ? error.message : String(error));
}
