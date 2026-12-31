import { useState, useSyncExternalStore } from 'react';

import { App } from './App.tsx';
import type { Shelf } from './kayit.ts';
import { Ogrenci } from './Ogrenci.tsx';
import type { StudentStore } from './ogrenciKayit.ts';
import type { Store } from './store.ts';
import type { Doc } from './types.ts';

export type Mode = 'okul' | 'ogrenci';

export interface ModeProps {
  mode: Mode;
  setMode: (mode: Mode) => void;
}

const MODE = 'cizelge-kip';
const THEME = 'cizelge-tema';
const NAMES: Record<Mode, string> = { okul: 'Okulun programı', ogrenci: 'Kendi programım' };

/** Seçim yapılmadıysa: bu cihazda okul kaydı olan kullanıcı eskisi gibi okulun programını görür. */
function firstMode(box: Storage | null): Mode | null {
  try {
    const mode = box?.getItem(MODE);
    if (mode === 'okul' || mode === 'ogrenci') return mode;
    const used = box && Object.keys(box).some((key) => key === 'cizelge' || key.startsWith('cizelge-kayit:'));
    return used || location.hash ? 'okul' : null;
  } catch {
    return null;
  }
}

interface Props {
  store: Store;
  shelf: Shelf;
  example: Doc;
  student: StudentStore;
  box: Storage | null;
}

export function Root({ store, shelf, example, student, box }: Props) {
  const [mode, setState] = useState(() => firstMode(box));
  const setMode = (next: Mode) => {
    if (next === mode) return;
    try {
      box?.setItem(MODE, next);
    } catch {
      // Depolama kapalıysa seçim yalnızca bu açılışta geçerli.
    }
    history.replaceState(null, '', location.pathname + location.search);
    setState(next);
  };

  if (mode === 'okul') return <App store={store} shelf={shelf} example={example} mode={mode} setMode={setMode} />;
  if (mode === 'ogrenci') return <Ogrenci store={student} shelf={shelf} school={() => store.get().doc} mode={mode} setMode={setMode} />;
  return (
    <main className="ilk-secim">
      <section className="karsilama">
        <h1>çizelge</h1>
        <p>Hangisini yapacaksın?</p>
        <ul>
          <li>
            <button type="button" onClick={() => setMode('ogrenci')}>
              <b>{NAMES.ogrenci}</b>
              <span>Öğrenciyim. Derslerimi, kursumu ve çalışma saatlerimi yazacağım.</span>
            </button>
          </li>
          <li>
            <button type="button" onClick={() => setMode('okul')}>
              <b>{NAMES.okul}</b>
              <span>Bütün sınıfların ve öğretmenlerin ders programını hazırlayacağım.</span>
            </button>
          </li>
        </ul>
        <p className="soluk">İstediğin zaman ötekine geçebilirsin.</p>
        <ThemeButton />
      </section>
    </main>
  );
}

export function ModeBar({ mode, setMode }: ModeProps) {
  return (
    <div className="kip">
      <div role="group" aria-label="Hangi program">
        {(Object.keys(NAMES) as Mode[]).map((key) => (
          <button key={key} type="button" aria-pressed={key === mode} onClick={() => setMode(key)}>
            {NAMES[key]}
          </button>
        ))}
      </div>
      <ThemeButton />
    </div>
  );
}

const systemDark = matchMedia('(prefers-color-scheme: dark)');
const themeListeners = new Set<() => void>();
const isDark = () => (document.documentElement.dataset.tema ? document.documentElement.dataset.tema === 'koyu' : systemDark.matches);

function watchTheme(listener: () => void) {
  themeListeners.add(listener);
  systemDark.addEventListener('change', listener);
  return () => {
    themeListeners.delete(listener);
    systemDark.removeEventListener('change', listener);
  };
}

function ThemeButton() {
  const dark = useSyncExternalStore(watchTheme, isDark);
  const toggle = () => {
    const next = dark ? 'acik' : 'koyu';
    document.documentElement.dataset.tema = next;
    try {
      localStorage.setItem(THEME, next);
    } catch {
      // Depolama kapalıysa seçim yalnızca bu açılışta geçerli.
    }
    themeListeners.forEach((listener) => listener());
  };
  return (
    <button type="button" className="tema" onClick={toggle}>
      {dark ? 'Açık tema' : 'Koyu tema'}
    </button>
  );
}
