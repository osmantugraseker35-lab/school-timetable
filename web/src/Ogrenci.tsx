import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { BenBugun } from './BenBugun.tsx';
import { BenCikti } from './BenCikti.tsx';
import { BenDersler } from './BenDersler.tsx';
import { BenDisi } from './BenDisi.tsx';
import { BenHafta } from './BenHafta.tsx';
import { BenKurulum } from './BenKurulum.tsx';
import { t } from './dil.ts';
import { readDoc } from './edit.ts';
import { download } from './export.ts';
import type { Shelf } from './kayit.ts';
import { ModeBar, type ModeProps } from './Kip.tsx';
import { clashes, readStudent, type Student } from './ogrenci.ts';
import type { StudentStore } from './ogrenciKayit.ts';
import type { Doc } from './types.ts';

const TABS = { bugun: t('Bugün'), hafta: t('Haftam'), dersler: t('Derslerim'), disari: t('Okul dışı'), cikti: t('Kaydet, yazdır') };
type Tab = keyof typeof TABS;

export interface BenProps {
  student: Student;
  edit: (change: (student: Student) => Student) => void;
}

const save = (student: Student) =>
  download(`${student.ad ? `${student.ad} ` : ''}${t('ders programım.json')}`.replaceAll(/[\\/:*?"<>|]/g, '-'), JSON.stringify(student), 'application/json');

function useTab(first: Tab): Tab {
  const hash = useSyncExternalStore(
    (listener) => {
      addEventListener('hashchange', listener);
      return () => removeEventListener('hashchange', listener);
    },
    () => location.hash,
  );
  const tab = hash.slice(5);
  return hash.startsWith('#ben-') && tab in TABS ? (tab as Tab) : first;
}

export function Ogrenci({ store, shelf, school, mode, setMode }: { store: StudentStore; shelf: Shelf; school: () => Doc } & ModeProps) {
  const { student, canUndo, canRedo, problem } = useSyncExternalStore(store.subscribe, store.get);
  const [first] = useState<Tab>(() => (student.yerler.length > 0 ? 'bugun' : 'hafta'));
  const tab = useTab(first);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState<{ name: string; doc: Doc } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const edit = (change: (student: Student) => Student) => store.edit(change);
  const started = student.okulTuru !== '' || student.dersler.length > 0 || student.disi.length > 0;
  const lines = clashes(student);

  const toFile = () => save(student);
  const openFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setOpened(null);
    try {
      const text = await file.text();
      const next = readStudent(text);
      if (next) store.edit(() => next);
      else setOpened({ name: file.name, doc: readDoc(text) });
    } catch (failure) {
      setError(failure instanceof SyntaxError ? t('{0} açılamadı. Bu sayfadan kaydedilmiş, adı .json ile biten bir dosya seç.', file.name) : (failure as Error).message);
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || document.querySelector('dialog[open]')) return;
      const key = event.key.toLowerCase();
      if (key === 's') {
        (document.activeElement as HTMLElement | null)?.blur();
        save(store.get().student);
      } else if (key === 'o') picker.current?.click();
      else if ((event.target as Element).matches('input, textarea')) return;
      else if (key === 'z' && !event.shiftKey) store.undo();
      else if (key === 'y' || key === 'z') store.redo();
      else return;
      event.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [store]);

  const setup = <BenKurulum student={student} edit={edit} shelf={shelf} school={school} opened={opened} done={() => setOpened(null)} pick={() => picker.current?.click()} />;

  return (
    <div
      className="ekran ben"
      onDragOver={(event) => event.dataTransfer.types.includes('Files') && event.preventDefault()}
      onDrop={(event) => {
        if (event.dataTransfer.files.length === 0) return;
        event.preventDefault();
        void openFile(event.dataTransfer.files[0]);
      }}
    >
      <header className="ust">
        <div className="acik-program">
          <h1>{t('çizelge')}</h1>
          <ModeBar mode={mode} setMode={setMode} />
        </div>
        {started && (
          <nav aria-label={t('Bölümler')}>
            {Object.entries(TABS).map(([key, label]) => (
              <a key={key} href={`#ben-${key}`} aria-current={key === tab ? 'page' : undefined}>
                {label}
              </a>
            ))}
          </nav>
        )}
        <div className="islemler">
          <button type="button" title="Ctrl+S" disabled={!started} onClick={toFile}>
            {t('Dosyaya kaydet')}
          </button>
          <button type="button" title="Ctrl+O" onClick={() => picker.current?.click()}>
            {t('Aç')}
          </button>
          <button type="button" disabled={!canUndo} onClick={() => store.undo()}>
            {t('Geri al')}
          </button>
          <button type="button" disabled={!canRedo} onClick={() => store.redo()}>
            {t('Yinele')}
          </button>
        </div>
      </header>
      <main>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          aria-label={t('Program dosyası')}
          hidden
          onChange={(event) => {
            void openFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        {(error || problem) && (
          <p className="uyari" role="alert">
            {error || problem}
          </p>
        )}
        <div role="status">
          {lines.length > 0 && (
            <div className="uyari">
              <p>{t('Bir bak. Hiçbir şey kendiliğinden değiştirilmedi.')}</p>
              <ul>
                {lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {!started || opened ? (
          setup
        ) : (
          <>
            {tab === 'bugun' && <BenBugun student={student} />}
            {tab === 'hafta' && <BenHafta student={student} edit={edit} />}
            {tab === 'dersler' && (
              <>
                <BenDersler student={student} edit={edit} />
                <details className="bolum">
                  <summary>{t('Sınıfımı değiştir ya da okulun programından al')}</summary>
                  {setup}
                </details>
              </>
            )}
            {tab === 'disari' && <BenDisi student={student} edit={edit} />}
            {tab === 'cikti' && <BenCikti student={student} edit={edit} />}
          </>
        )}
      </main>
    </div>
  );
}
