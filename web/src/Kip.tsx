import { useState, useSyncExternalStore } from 'react';

import { App } from './App.tsx';
import { dil, switchDil, t } from './dil.ts';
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
const NAMES: Record<Mode, string> = { okul: t('Okulun programı'), ogrenci: t('Kendi programım') };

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
        <h1>{t('çizelge')}</h1>
        <p>{t('Hangisini yapacaksın?')}</p>
        <ul>
          <li>
            <button type="button" onClick={() => setMode('ogrenci')}>
              <b>{NAMES.ogrenci}</b>
              <span>{t('Öğrenciyim. Derslerimi, kursumu ve çalışma saatlerimi yazacağım.')}</span>
            </button>
          </li>
          <li>
            <button type="button" onClick={() => setMode('okul')}>
              <b>{NAMES.okul}</b>
              <span>{t('Bütün sınıfların ve öğretmenlerin ders programını hazırlayacağım.')}</span>
            </button>
          </li>
        </ul>
        <p className="soluk">{t('İstediğin zaman ötekine geçebilirsin.')}</p>
        <p className="satir">
          <LangButton />
          <ThemeButton />
        </p>
      </section>
    </main>
  );
}

export function ModeBar({ mode, setMode }: ModeProps) {
  return (
    <div className="kip">
      <div role="group" aria-label={t('Hangi program')}>
        {(Object.keys(NAMES) as Mode[]).map((key) => (
          <button key={key} type="button" aria-pressed={key === mode} onClick={() => setMode(key)}>
            {NAMES[key]}
          </button>
        ))}
      </div>
      <LangButton />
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

/** Düğme, geçilecek dilin kendi adını taşır. */
function LangButton() {
  const next = dil === 'en' ? 'tr' : 'en';
  return (
    <button type="button" className="tema" lang={next} onClick={() => switchDil(next)}>
      {next === 'tr' ? 'Türkçe' : 'English'}
    </button>
  );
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
      {dark ? t('Açık tema') : t('Koyu tema')}
    </button>
  );
}
