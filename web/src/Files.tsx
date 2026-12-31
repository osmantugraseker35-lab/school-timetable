const uiEnglish = typeof document !== 'undefined' && document.documentElement.lang === 'en';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { emptyDoc, readDoc } from './edit.ts';
import { download } from './export.ts';
import { isEmpty, type Saved, type Shelf, suggestName, when } from './kayit.ts';
import type { Store } from './store.ts';
import type { Doc } from './types.ts';

type Asking =
  | { kind: 'save' }
  | { kind: 'open' }
  /** Kaydedilmemiş değişiklik varken başka program açılacak. */
  | { kind: 'leave'; next: () => void };

const fileName = (ad: string) => `${ad.replaceAll(/[\\/:*?"<>|]/g, '-')}.json`;

/** Kaydetme, açma ve bunların pencereleri. */
export function useFiles(store: Store, shelf: Shelf, doc: Doc, example: Doc) {
  const [name, setName] = useState<string | null>(() => shelf.last);
  const [kept, setKept] = useState<Doc | null>(() => {
    const last = shelf.last === null ? null : shelf.get(shelf.last);
    return last && JSON.stringify(last.doc) === JSON.stringify(doc) ? doc : null;
  });
  const [asking, setAsking] = useState<Asking | null>(null);
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const dirty = doc !== kept && !isEmpty(doc);

  const settle = (ad: string | null, saved: Doc | null) => {
    setName(ad);
    setKept(saved);
    shelf.last = ad;
  };
  const saveAs = (ad: string) => {
    const { doc: current } = store.get();
    shelf.put(ad, current);
    settle(ad, current);
  };
  const save = () => {
    if (name === null) return setAsking({ kind: 'save' });
    try {
      saveAs(name);
      setError('');
    } catch (problem) {
      setError((problem as Error).message);
    }
  };

  /** Başka programa geçer. Şu ankinde kaydedilmemiş iş varsa önce sorar. */
  const guard = (next: () => void) => (dirty ? setAsking({ kind: 'leave', next }) : next());
  const show = (next: Doc, ad: string | null, saved: boolean, hash = 'program') => {
    store.open(next);
    settle(ad, saved ? store.get().doc : null);
    setError(store.get().invalid ?? '');
    setAsking(null);
    location.hash = hash;
  };
  const openFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const next = readDoc(await file.text());
      guard(() => show(next, null, false));
    } catch (problem) {
      setAsking(null);
      setError(problem instanceof SyntaxError ? (uiEnglish ? `Could not open ${file.name}. Choose a .json file saved from this page.` : `${file.name} açılamadı. Bu sayfadan kaydedilmiş, adı .json ile biten bir dosya seç.`) : (problem as Error).message);
    }
  };
  const pick = () => picker.current?.click();
  const toFile = () => download(fileName(name ?? suggestName(doc, [])), JSON.stringify(store.get().doc), 'application/json');

  const dialogs: ReactNode = (
    <>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        aria-label={uiEnglish ? "Timetable file" : "Program dosyası"}
        hidden
        onChange={(event) => {
          void openFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      {asking?.kind === 'save' && <SaveDialog doc={doc} shelf={shelf} name={name} save={saveAs} toFile={toFile} close={() => setAsking(null)} />}
      {asking?.kind === 'open' && (
        <OpenDialog shelf={shelf} current={name} open={(item) => guard(() => show(item.doc, item.ad, true))} removed={(ad) => ad === name && settle(null, null)} pick={pick} close={() => setAsking(null)} />
      )}
      {asking?.kind === 'leave' && (
        <LeaveDialog
          name={name}
          keep={() => {
            saveAs(name ?? suggestName(doc, shelf.list().map((item) => item.ad)));
            asking.next();
          }}
          leave={asking.next}
          close={() => setAsking(null)}
        />
      )}
    </>
  );

  return {
    name,
    dirty,
    error,
    dialogs,
    clearError: () => setError(''),
    save,
    askName: () => setAsking({ kind: 'save' }),
    askOpen: () => setAsking({ kind: 'open' }),
    openFile,
    pick,
    toFile,
    startNew: () => guard(() => show(emptyDoc, null, false)),
    startExample: () =>
      guard(() => {
        show(example, null, false);
        store.solve();
      }),
  };
}

export type Files = ReturnType<typeof useFiles>;

export function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} className="kayitlar" onClose={close} aria-labelledby="kayit-baslik">
      <h2 id="kayit-baslik">{title}</h2>
      {children}
    </dialog>
  );
}

interface SaveProps {
  doc: Doc;
  shelf: Shelf;
  name: string | null;
  save: (ad: string) => void;
  toFile: () => void;
  close: () => void;
}

function SaveDialog({ doc, shelf, name, save, toFile, close }: SaveProps) {
  const [taken] = useState(() => shelf.list().map((item) => item.ad));
  const [text, setText] = useState(() => name ?? suggestName(doc, taken));
  const [error, setError] = useState('');
  const ad = text.trim();
  const over = taken.includes(ad) && ad !== name;
  return (
    <Dialog title={uiEnglish ? "Save timetable" : "Programı kaydet"} close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            save(ad);
            close();
          } catch (problem) {
            setError((problem as Error).message);
          }
        }}
      >
        <label>
          {uiEnglish ? "Timetable name" : "Programın adı"}
          <input value={text} onChange={(event) => setText(event.target.value)} autoFocus required maxLength={80} />
        </label>
        {over && <p className="hata">{uiEnglish ? "Saving will overwrite the existing timetable with this name." : "Bu adda bir kayıt var. Kaydedersen eskisinin yerine geçer."}</p>}
        {error && (
          <p className="hata" role="alert">
            {error}
          </p>
        )}
        <div className="dugmeler">
          <button type="submit" className="ana" disabled={!ad}>
            {over ? (uiEnglish ? "Overwrite" : 'Eskisinin üstüne kaydet') : (uiEnglish ? "Save" : 'Kaydet')}
          </button>
          <button type="button" onClick={close}>
            {uiEnglish ? "Cancel" : "Vazgeç"}
          </button>
        </div>
      </form>
      <p>
        {uiEnglish ? 'Saved in this browser only. To back up your timetable or use it on another computer,' : 'Bu bilgisayarda, bu tarayıcıda saklanır. Başka bilgisayarda açacaksan ya da yedek istiyorsan'}{' '}
        <button type="button" className="bag" onClick={toFile}>
          {uiEnglish ? "download a copy" : "dosya olarak indir"}
        </button>
        .
      </p>
    </Dialog>
  );
}

interface OpenProps {
  shelf: Shelf;
  current: string | null;
  open: (item: Saved) => void;
  removed: (ad: string) => void;
  pick: () => void;
  close: () => void;
}

function OpenDialog({ shelf, current, open, removed, pick, close }: OpenProps) {
  const [list, setList] = useState(() => shelf.list());
  const [asked, setAsked] = useState<string | null>(null);
  const remove = (ad: string) => {
    shelf.remove(ad);
    removed(ad);
    setAsked(null);
    setList(shelf.list());
  };
  return (
    <Dialog title={uiEnglish ? "Saved timetables" : "Kayıtlı programlar"} close={close}>
      {list.length === 0 ? (
        <p>{uiEnglish ? "No timetables saved in this browser yet. Select Save to keep a timetable here." : "Bu tarayıcıda kayıtlı program yok. Üstteki “Kaydet” ile sakladıkların burada durur."}</p>
      ) : (
        <ul className="kayit-listesi">
          {list.map((item) => (
            <li key={item.ad}>
              <div>
                <b>{item.ad}</b>
                <span>
                  {when(item.tarih)}, {item.doc.okul.siniflar.length} {uiEnglish ? "classes" : "sınıf"}, {item.doc.okul.ogretmenler.length} {uiEnglish ? "teachers" : "öğretmen"}{item.ad === current && (uiEnglish ? ", currently open" : ', şu an açık')}
                </span>
              </div>
              {asked === item.ad ? (
                <div className="dugmeler">
                  <button type="button" className="tehlike" onClick={() => remove(item.ad)}>
                    {uiEnglish ? "Confirm deletion" : "Evet, sil"}
                  </button>
                  <button type="button" onClick={() => setAsked(null)}>
                    {uiEnglish ? "Cancel" : "Silme"}
                  </button>
                </div>
              ) : (
                <div className="dugmeler">
                  <button type="button" className="ana" aria-label={(uiEnglish ? `Open ${item.ad}` : `${item.ad}: aç`)} onClick={() => open(item)}>
                    {uiEnglish ? "Open" : "Aç"}
                  </button>
                  <button type="button" aria-label={(uiEnglish ? `Delete ${item.ad}` : `${item.ad}: sil`)} onClick={() => setAsked(item.ad)}>
                    {uiEnglish ? "Delete" : "Sil"}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="dugmeler">
        <button type="button" onClick={pick}>
          {uiEnglish ? "Open a local file" : "Bilgisayardaki dosyayı aç"}
        </button>
        <button type="button" onClick={close}>
          {uiEnglish ? "Close" : "Kapat"}
        </button>
      </div>
    </Dialog>
  );
}

function LeaveDialog({ name, keep, leave, close }: { name: string | null; keep: () => void; leave: () => void; close: () => void }) {
  const [error, setError] = useState('');
  return (
    <Dialog title={uiEnglish ? "Save the current timetable?" : "Şu anki programı kaydedelim mi?"} close={close}>
      <p>{name === null ? (uiEnglish ? "The current timetable has not been saved yet." : 'Şu an açık olan program daha kaydedilmedi.') : (uiEnglish ? `“${name}” has unsaved changes.` : `“${name}” programında kaydedilmemiş değişiklik var.`)} {uiEnglish ? 'Unsaved changes will be lost.' : 'Kaydetmezsen geri gelmez.'}</p>
      {error && (
        <p className="hata" role="alert">
          {error}
        </p>
      )}
      <div className="dugmeler">
        <button
          type="button"
          className="ana"
          onClick={() => {
            try {
              keep();
            } catch (problem) {
              setError((problem as Error).message);
            }
          }}
        >
          {uiEnglish ? "Save and continue" : "Kaydet ve devam et"}
        </button>
        <button type="button" onClick={leave}>
          {uiEnglish ? "Discard changes and continue" : "Kaydetmeden devam et"}
        </button>
        <button type="button" onClick={close}>
          {uiEnglish ? "Cancel" : "Vazgeç"}
        </button>
      </div>
    </Dialog>
  );
}
