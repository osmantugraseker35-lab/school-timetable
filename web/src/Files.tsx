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
      setError(problem instanceof SyntaxError ? `${file.name} açılamadı. Bu sayfadan kaydedilmiş, adı .json ile biten bir dosya seç.` : (problem as Error).message);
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
        aria-label="Program dosyası"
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
    <Dialog title="Programı kaydet" close={close}>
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
          Programın adı
          <input value={text} onChange={(event) => setText(event.target.value)} autoFocus required maxLength={80} />
        </label>
        {over && <p className="hata">Bu adda bir kayıt var. Kaydedersen eskisinin yerine geçer.</p>}
        {error && (
          <p className="hata" role="alert">
            {error}
          </p>
        )}
        <div className="dugmeler">
          <button type="submit" className="ana" disabled={!ad}>
            {over ? 'Eskisinin üstüne kaydet' : 'Kaydet'}
          </button>
          <button type="button" onClick={close}>
            Vazgeç
          </button>
        </div>
      </form>
      <p>
        Bu bilgisayarda, bu tarayıcıda saklanır. Başka bilgisayarda açacaksan ya da yedek istiyorsan{' '}
        <button type="button" className="bag" onClick={toFile}>
          dosya olarak indir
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
    <Dialog title="Kayıtlı programlar" close={close}>
      {list.length === 0 ? (
        <p>Bu tarayıcıda kayıtlı program yok. Üstteki “Kaydet” ile sakladıkların burada durur.</p>
      ) : (
        <ul className="kayit-listesi">
          {list.map((item) => (
            <li key={item.ad}>
              <div>
                <b>{item.ad}</b>
                <span>
                  {when(item.tarih)}, {item.doc.okul.siniflar.length} sınıf, {item.doc.okul.ogretmenler.length} öğretmen{item.ad === current && ', şu an açık'}
                </span>
              </div>
              {asked === item.ad ? (
                <div className="dugmeler">
                  <button type="button" className="tehlike" onClick={() => remove(item.ad)}>
                    Evet, sil
                  </button>
                  <button type="button" onClick={() => setAsked(null)}>
                    Silme
                  </button>
                </div>
              ) : (
                <div className="dugmeler">
                  <button type="button" className="ana" aria-label={`${item.ad}: aç`} onClick={() => open(item)}>
                    Aç
                  </button>
                  <button type="button" aria-label={`${item.ad}: sil`} onClick={() => setAsked(item.ad)}>
                    Sil
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="dugmeler">
        <button type="button" onClick={pick}>
          Bilgisayardaki dosyayı aç
        </button>
        <button type="button" onClick={close}>
          Kapat
        </button>
      </div>
    </Dialog>
  );
}

function LeaveDialog({ name, keep, leave, close }: { name: string | null; keep: () => void; leave: () => void; close: () => void }) {
  const [error, setError] = useState('');
  return (
    <Dialog title="Şu anki programı kaydedelim mi?" close={close}>
      <p>{name === null ? 'Şu an açık olan program daha kaydedilmedi.' : `“${name}” programında kaydedilmemiş değişiklik var.`} Kaydetmezsen geri gelmez.</p>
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
          Kaydet ve devam et
        </button>
        <button type="button" onClick={leave}>
          Kaydetmeden devam et
        </button>
        <button type="button" onClick={close}>
          Vazgeç
        </button>
      </div>
    </Dialog>
  );
}
