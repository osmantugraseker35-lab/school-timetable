import { useEffect, useRef, useState } from 'react';

import type { Who } from './cikti.ts';
import { t } from './dil.ts';
import { downloadPictures, pictures } from './export.ts';
import { Names } from './Settings.tsx';
import type { Side } from './sheet.ts';
import type { Store } from './store.ts';
import type { Doc } from './types.ts';

interface Props {
  store: Store;
  doc: Doc;
  first: Side;
  print: (side: Who, names: string[]) => Promise<void>;
  close: () => void;
}

/** Sınıfların ve öğretmenlerin kâğıtları: bir tanesi, seçilenler ya da hepsi. */
export function Output({ store, doc, first, print, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [side, setSide] = useState<Who>(first);
  const names = doc.okul[side].map((item) => item.ad);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(names.slice(0, 1)));
  const [shown, setShown] = useState(names[0]);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (!shown) return setUrl('');
    let own = '';
    let left = false;
    void pictures(doc, side, [shown]).then(([file]) => {
      if (left) return;
      own = URL.createObjectURL(new Blob([file!.data], { type: 'image/png' }));
      setUrl(own);
    });
    return () => {
      left = true;
      URL.revokeObjectURL(own);
    };
  }, [doc, side, shown]);

  const change = (next: Who) => {
    const [ad] = doc.okul[next].map((item) => item.ad);
    setSide(next);
    setShown(ad);
    setChosen(new Set(ad ? [ad] : []));
  };
  const toggle = (name: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(name);
    else next.delete(name);
    setChosen(next);
    if (on) setShown(name);
  };
  const run = async (work: (list: string[]) => Promise<void>) => {
    setBusy(true);
    try {
      await work(names.filter((name) => chosen.has(name)));
    } finally {
      setBusy(false);
    }
  };
  const ready = chosen.size > 0 && !busy;

  return (
    <dialog ref={dialog} className="cikti" onClose={close} aria-labelledby="cikti-baslik">
      <h2 id="cikti-baslik">{t('Program çıktısı')}</h2>
      <Names store={store} school={doc.okul} />
      <div className="satir">
        <fieldset className="ikili" aria-label={t('Kimin programı')}>
          {(['siniflar', 'ogretmenler', 'derslikler'] as const).filter((key) => key !== 'derslikler' || doc.okul.derslikler.length > 0).map((key) => (
            <label key={key}>
              <input type="radio" name="cikti-kim" checked={side === key} onChange={() => change(key)} />
              {{ siniflar: t('Sınıflar'), ogretmenler: t('Öğretmenler'), derslikler: t('Derslikler') }[key]}
            </label>
          ))}
        </fieldset>
        <button type="button" onClick={() => setChosen(new Set(chosen.size === names.length ? [] : names))}>
          {chosen.size === names.length ? t('Seçimi kaldır') : t('Hepsini seç')}
        </button>
      </div>
      <div className="cikti-ici">
        <ul>
          {names.map((name) => (
            <li key={name}>
              <label className="kutu">
                <input type="checkbox" checked={chosen.has(name)} onChange={(event) => toggle(name, event.target.checked)} />
                {name}
              </label>
            </li>
          ))}
        </ul>
        <div className="onizleme">{url && <img src={url} alt={t('{0} programının çıktısı', shown!)} />}</div>
      </div>
      <div className="dugmeler">
        <button type="button" className="ana" disabled={!ready} onClick={() => void run((list) => downloadPictures(doc, side, list))}>
          {chosen.size > 1 ? t('{0} PNG indir (zip)', chosen.size) : t('PNG indir')}
        </button>
        <button type="button" disabled={!ready} onClick={() => void run((list) => print(side, list))}>
          {t('Yazdır')}
        </button>
        <button type="button" onClick={close}>
          {t('Kapat')}
        </button>
      </div>
    </dialog>
  );
}
