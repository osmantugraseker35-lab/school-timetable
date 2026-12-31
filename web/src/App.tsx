import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

import { Reminder } from './Bar.tsx';
import type { List, Who } from './cikti.ts';
import { Courses } from './Courses.tsx';
import { Cover } from './Cover.tsx';
import { Duties } from './Duties.tsx';
import { t } from './dil.ts';
import { download, downloadPictures, listPicture, pictures, toCsv } from './export.ts';
import { type Files, useFiles } from './Files.tsx';
import { Help } from './Help.tsx';
import { isEmpty, type Shelf } from './kayit.ts';
import { ModeBar, type ModeProps } from './Kip.tsx';
import { Output } from './Output.tsx';
import { People } from './People.tsx';
import { PrintPictures } from './Print.tsx';
import { Program } from './Program.tsx';
import { SchoolSettings } from './Settings.tsx';
import { crowded, makeRoom, splitMore, uneven } from './setup.ts';
import type { Side } from './sheet.ts';
import type { Store } from './store.ts';
import type { Doc } from './types.ts';
import { Welcome } from './Welcome.tsx';

/** Soldan sağa işin yapıldığı sırada. */
const TABS = { okul: t('Okul'), siniflar: t('Sınıflar'), ogretmenler: t('Öğretmenler'), dersler: t('Dersler'), program: t('Program'), nobet: t('Nöbet'), gelmeyen: t('Gelmeyen'), yardim: t('Yardım') } as const;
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

const SIDE = 'cizelge-satir';

function savedSide(): Side {
  try {
    return localStorage.getItem(SIDE) === 'siniflar' ? 'siniflar' : 'ogretmenler';
  } catch {
    return 'ogretmenler';
  }
}

export function App({ store, shelf, example, mode, setMode }: { store: Store; shelf: Shelf; example: Doc } & ModeProps) {
  const state = useSyncExternalStore(store.subscribe, store.get);
  const [tab, item] = useRoute();
  const [side, setSide] = useState(savedSide);
  const [printing, setPrinting] = useState<string[] | null>(null);
  const [output, setOutput] = useState<Side | null>(null);
  const files = useFiles(store, shelf, state.doc, example);
  const { save, askOpen } = files;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || document.querySelector('dialog[open]')) return;
      const key = event.key.toLowerCase();
      const typing = (event.target as Element).matches('input, textarea');
      if (key === 's') {
        // Yazılmakta olan kutu, değerini odaktan çıkınca bırakır.
        (document.activeElement as HTMLElement | null)?.blur();
        save();
      } else if (key === 'o') askOpen();
      else if (typing) return;
      else if (key === 'z' && !event.shiftKey) store.undo();
      else if (key === 'y' || key === 'z') store.redo();
      else return;
      event.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [store, save, askOpen]);

  const printPictures = async (images: Uint8Array<ArrayBuffer>[]) => {
    const urls = images.map((data) => URL.createObjectURL(new Blob([data], { type: 'image/png' })));
    flushSync(() => setPrinting(urls));
    await Promise.all([...document.querySelectorAll<HTMLImageElement>('.kagitlar img')].map((image) => image.decode()));
    print();
    setPrinting(null);
    urls.forEach((url) => URL.revokeObjectURL(url));
  };
  const printPeople = async (who: Who, names: string[]) => printPictures((await pictures(state.doc, who, names)).map(({ data }) => data));
  const lists = {
    save: async (list: List) => download(`${list.baslik}.png`, await listPicture(list), 'image/png'),
    print: async (list: List) => printPictures([await listPicture(list)]),
  };
  const chooseSide = (next: Side) => {
    setSide(next);
    try {
      localStorage.setItem(SIDE, next);
    } catch {
      // Depolama kapalıysa seçim yalnızca bu açılışta geçerli.
    }
  };

  const empty = isEmpty(state.doc);

  return (
    <>
      <div
        className="ekran"
        data-print={printing ? 'gizle' : undefined}
        onDragOver={(event) => event.dataTransfer.types.includes('Files') && event.preventDefault()}
        onDrop={(event) => {
          if (event.dataTransfer.files.length === 0) return;
          event.preventDefault();
          void files.openFile(event.dataTransfer.files[0]);
        }}
      >
        <header className="ust">
          <div className="acik-program">
            <h1>{t('çizelge')}</h1>
            {!empty && (
              <p role="status">
                <b>{files.name ?? t('Adsız program')}</b>
                <span>{files.dirty ? (files.name === null ? t('kaydedilmedi') : t('son değişiklikler kaydedilmedi')) : t('kaydedildi')}</span>
              </p>
            )}
            <ModeBar mode={mode} setMode={setMode} />
          </div>
          <nav aria-label={t('Bölümler')}>
            {Object.entries(TABS).map(([key, label]) => (
              <a key={key} href={`#${key}`} aria-current={key === tab ? 'page' : undefined}>
                {label}
              </a>
            ))}
          </nav>
          <div className="islemler">
            <button type="button" className={files.dirty ? 'ana' : undefined} disabled={!files.dirty} title="Ctrl+S" onClick={save}>
              {t('Kaydet')}
            </button>
            <button type="button" title="Ctrl+O" onClick={askOpen}>
              {t('Aç')}
            </button>
            <button type="button" disabled={!state.canUndo} onClick={() => store.undo()}>
              {t('Geri al')}
            </button>
            <button type="button" disabled={!state.canRedo} onClick={() => store.redo()}>
              {t('Yinele')}
            </button>
            <FileMenu doc={state.doc} side={side} files={files} openOutput={() => setOutput(side)} />
          </div>
        </header>
        <main>
          {files.error && (
            <p className="uyari satir" role="alert">
              <span>{files.error}</span>
              <button type="button" onClick={files.clearError}>
                {t('Kapat')}
              </button>
            </p>
          )}
          {state.invalid && <p className="uyari">{t('Okulun verisinde sorun var: {0}', state.invalid)}</p>}
          {tab !== 'program' && tab !== 'yardim' && <Reminder store={store} state={state} />}
          {tab !== 'yardim' && <Crowded store={store} doc={state.doc} />}
          {tab === 'program' && empty && <Welcome example={files.startExample} open={askOpen} />}
          {tab === 'yardim' && <Help />}
          {tab === 'program' && !empty && <Program store={store} state={state} side={side} setSide={chooseSide} openOutput={() => setOutput(side)} />}
          {tab === 'dersler' && <Courses store={store} state={state} open={item} />}
          {(tab === 'ogretmenler' || tab === 'siniflar') && (
            <People
              key={tab}
              store={store}
              state={state}
              side={tab}
              selected={item}
              save={(name) => void downloadPictures(state.doc, tab, [name])}
              print={(name) => void printPeople(tab, [name])}
            />
          )}
          {tab === 'nobet' && <Duties store={store} state={state} {...lists} />}
          {tab === 'gelmeyen' && <Cover doc={state.doc} {...lists} />}
          {tab === 'okul' && <SchoolSettings store={store} state={state} />}
        </main>
      </div>
      {files.dialogs}
      {output && <Output store={store} doc={state.doc} first={output} print={printPeople} close={() => setOutput(null)} />}
      {printing && <PrintPictures urls={printing} />}
    </>
  );
}

function Crowded({ store, doc }: { store: Store; doc: Doc }) {
  const list = crowded(doc.okul);
  const odd = uneven(doc.okul);
  if (list.length === 0 && odd.length > 0) {
    const names = odd.slice(0, 6).map((item) => item.ad);
    return (
      <p className="uyari satir">
        <span>{t('{0}: haftası dolu ama dersleri hep ikişer saatlik, tek sayılı günler dolmaz.', `${names.join(', ')}${odd.length > names.length ? ` ${t('ve ötekiler')}` : ''}`)}</span>
        <button type="button" onClick={() => store.edit((old) => splitMore(old))}>
          {t('Birkaç dersi böl')}
        </button>
      </p>
    );
  }
  if (list.length === 0) return null;
  const shown = list.slice(0, 4).map(({ ad, fazla }) => t('{0} ({1} saat fazla)', ad, fazla));
  return (
    <p className="uyari satir">
      <span>
        {list.length === 1
          ? t('Dersleri haftaya sığmayan sınıf var: {0}.', shown[0]!)
          : t('Dersleri haftaya sığmayan {0} sınıf var: {1}.', list.length, `${shown.join(', ')}${list.length > shown.length ? ` ${t('ve ötekiler')}` : ''}`)}
      </span>
      <button type="button" onClick={() => store.edit(makeRoom)}>
        {t('Bu sınıfların günlerini uzat')}
      </button>
    </p>
  );
}

interface FileMenuProps {
  doc: Doc;
  side: Side;
  files: Files;
  openOutput: () => void;
}

function FileMenu({ doc, side, files, openOutput }: FileMenuProps) {
  const menu = useRef<HTMLDivElement>(null);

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

  return (
    <>
      <button type="button" className="dosya" popoverTarget="dosya-menu">
        {t('Dosya')}
      </button>
      <div ref={menu} id="dosya-menu" popover="auto">
        {item(t('Yeni program'), files.startNew)}
        {item(t('Başka adla kaydet'), files.askName)}
        <hr />
        {item(t('Dosya olarak indir'), files.toFile)}
        {item(t('Bilgisayardaki dosyayı aç'), files.pick)}
        {item(side === 'ogretmenler' ? t('Excel’e aktar (öğretmenler)') : t('Excel’e aktar (sınıflar)'), () =>
          download(t('ders-programi.csv'), toCsv(doc, side), 'text/csv'),
        )}
        <hr />
        {item(t('Sınıf ve öğretmen programları (PNG, yazdır)'), openOutput)}
        {item(t('Çarşaf listeyi yazdır'), () => {
          location.hash = 'program';
          setTimeout(() => print());
        })}
        <hr />
        {item(t('Örnek okulu aç'), files.startExample)}
      </div>
    </>
  );
}
