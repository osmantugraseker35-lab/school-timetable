import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

import { Courses } from './Courses.tsx';
import { emptyDoc, readDoc } from './edit.ts';
import { download, toCsv } from './export.ts';
import { People } from './People.tsx';
import { PrintSheets } from './Print.tsx';
import { Program } from './Program.tsx';
import { SchoolSettings } from './Settings.tsx';
import type { Side } from './sheet.ts';
import type { Store } from './store.ts';
import type { Doc } from './types.ts';

const TABS = { program: 'Program', dersler: 'Dersler', ogretmenler: 'Öğretmenler', siniflar: 'Sınıflar', okul: 'Okul' } as const;
type Tab = keyof typeof TABS;

/** Adres `#ogretmenler/3` gibi: sekme ve o sekmede açık olan satır. */
function useRoute(): [Tab, number] {
  const hash = useSyncExternalStore(
    (listener) => {
      addEventListener('hashchange', listener);
      return () => removeEventListener('hashchange', listener);
    },
    () => location.hash,
  );
  const [tab = '', item] = hash.slice(1).split('/');
  return [tab in TABS ? (tab as Tab) : 'program', Number(item) || 0];
}

export function App({ store, example }: { store: Store; example: Doc }) {
  const state = useSyncExternalStore(store.subscribe, store.get);
  const [tab, item] = useRoute();
  const [side, setSide] = useState<Side>('ogretmenler');
  const [printing, setPrinting] = useState<Side | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || (event.target as Element).matches('input, textarea')) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) store.undo();
      else if (key === 'y' || key === 'z') store.redo();
      else return;
      event.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [store]);

  const printOneByOne = (who: Side) => {
    flushSync(() => setPrinting(who));
    print();
    setPrinting(null);
  };

  return (
    <>
      <div className="ekran" data-print={printing ? 'gizle' : undefined}>
        <header className="ust">
          <h1>çizelge</h1>
          <nav aria-label="Bölümler">
            {Object.entries(TABS).map(([key, label]) => (
              <a key={key} href={`#${key}`} aria-current={key === tab ? 'page' : undefined}>
                {label}
              </a>
            ))}
          </nav>
          <div className="islemler">
            <button type="button" disabled={!state.canUndo} onClick={() => store.undo()}>
              Geri al
            </button>
            <button type="button" disabled={!state.canRedo} onClick={() => store.redo()}>
              Yinele
            </button>
            <FileMenu store={store} doc={state.doc} example={example} side={side} printOneByOne={printOneByOne} />
          </div>
        </header>
        <main>
          {state.invalid && <p className="uyari">Okulun verisinde sorun var: {state.invalid}</p>}
          {tab === 'program' && <Program store={store} state={state} side={side} setSide={setSide} />}
          {tab === 'dersler' && <Courses store={store} state={state} open={item} />}
          {(tab === 'ogretmenler' || tab === 'siniflar') && <People key={tab} store={store} state={state} side={tab} selected={item} />}
          {tab === 'okul' && <SchoolSettings store={store} state={state} />}
        </main>
      </div>
      {printing && <PrintSheets doc={state.doc} side={printing} />}
    </>
  );
}

interface FileMenuProps {
  store: Store;
  doc: Doc;
  example: Doc;
  side: Side;
  printOneByOne: (side: Side) => void;
}

function FileMenu({ store, doc, example, side, printOneByOne }: FileMenuProps) {
  const menu = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');

  const item = (label: string, run: () => void) => (
    <button
      type="button"
      onClick={() => {
        menu.current?.hidePopover();
        run();
      }}
    >
      {label}
    </button>
  );

  const open = async (file: File | undefined) => {
    if (!file) return;
    try {
      const next = readDoc(await file.text());
      store.edit(() => next);
      setError(store.get().invalid ?? '');
    } catch (problem) {
      setError(problem instanceof SyntaxError ? 'Bu dosya okunamadı, JSON değil.' : (problem as Error).message);
    }
  };

  return (
    <>
      <button type="button" className="dosya" popoverTarget="dosya-menu">
        Dosya
      </button>
      <div ref={menu} id="dosya-menu" popover="auto">
        {item('Aç…', () => picker.current?.click())}
        {item('Kaydet', () => download('cizelge.json', JSON.stringify(doc), 'application/json'))}
        {item(side === 'ogretmenler' ? 'Excel’e aktar (öğretmenler)' : 'Excel’e aktar (sınıflar)', () =>
          download('ders-programi.csv', toCsv(doc, side), 'text/csv'),
        )}
        <hr />
        {item('Çarşaf listeyi yazdır', () => {
          location.hash = 'program';
          setTimeout(() => print());
        })}
        {item('Sınıf programlarını yazdır', () => printOneByOne('siniflar'))}
        {item('Öğretmen programlarını yazdır', () => printOneByOne('ogretmenler'))}
        <hr />
        {item('Yeni okul', () => {
          store.edit(() => emptyDoc);
          location.hash = 'dersler';
        })}
        {item('Örnek okulu aç', () => {
          store.edit(() => example);
          location.hash = 'program';
        })}
      </div>
      <input ref={picker} type="file" accept=".json,application/json" hidden onChange={(event) => {
        void open(event.target.files?.[0]);
        event.target.value = '';
      }} />
      {error && (
        <p className="dosya-hata" role="alert">
          {error}{' '}
          <button type="button" onClick={() => setError('')}>
            Kapat
          </button>
        </p>
      )}
    </>
  );
}
