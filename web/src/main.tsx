import '@fontsource-variable/sofia-sans/wght.css';
import '@fontsource-variable/sofia-sans-extra-condensed/wght.css';
import './style.css';

import { createRoot } from 'react-dom/client';

import exampleText from '../../ornekler/lise.json?raw';
import { App } from './App.tsx';
import wasmUrl from './cizelge.wasm?url';
import { readDoc } from './edit.ts';
import { Engine } from './engine.ts';
import { Store } from './store.ts';
import type { Doc } from './types.ts';

const KEY = 'cizelge';
const root = document.getElementById('kok')!;
const example = readDoc(exampleText);

function saved(): Doc | null {
  try {
    const text = localStorage.getItem(KEY);
    return text ? readDoc(text) : null;
  } catch {
    return null;
  }
}

try {
  const engine = await Engine.load(wasmUrl);
  const own = saved();
  const store = new Store(engine, own ?? example, () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
  if (!own) store.solve();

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
    document.body.textContent = 'Sayfada bir hata oldu. Verin kayıtlı, sayfayı yenileyince geri gelir.';
  };
  createRoot(root, { onUncaughtError }).render(<App store={store} example={example} />);
} catch (error) {
  root.textContent = `Sayfa açılamadı. ${error instanceof Error ? error.message : error}`;
}
