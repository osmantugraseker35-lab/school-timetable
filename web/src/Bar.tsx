import type { ReactNode } from 'react';

import { courseHours } from './edit.ts';
import { fillStaff } from './share.ts';
import type { State, Store } from './store.ts';
import type { Faults } from './types.ts';
import { warnings } from './uyari.ts';

function faultText({ pencere, tekDers, istenmeyen, dersYeri }: Faults): string {
  const parts = [
    pencere > 0 && `iki ders arasında ${pencere} boş saat`,
    tekDers > 0 && `tek ders için gelinen ${tekDers} gün`,
    istenmeyen > 0 && `istenmeyen saate konmuş ${istenmeyen} ders`,
  ].filter(Boolean);
  const teachers = parts.length > 0 ? `Öğretmenlerde ${parts.join(', ')} var.` : 'Hiçbir öğretmenin dersleri arasında boş saat yok.';
  return dersYeri > 0 ? `${teachers} ${dersYeri} ders saati istediğin yere sığmadı.` : teachers;
}

function statusText({ doc: { okul, program }, faults, violations, solving, outcome, moved }: State): string {
  if (solving?.state === 'araniyor') return solving.repair ? 'Düzeltiliyor…' : 'Program yapılıyor…';
  if (solving?.repair) return `Düzeldi, ${moved.size} dersin yeri değişti. Daha azı deneniyor.`;
  if (solving) return `Program hazır, daha iyisi deneniyor. ${faultText(faults)}`;
  if (outcome?.kind === 'error') return `Bir hata oldu: ${outcome.message}`;
  if (outcome?.kind === 'impossible') return 'Bu haliyle program yapılamıyor.';
  const open = okul.dersler.reduce((sum, course) => sum + (course.ogretmenler.length === 0 ? courseHours(course) : 0), 0);
  if (open > 0) return `${open} saat dersin öğretmeni yok.`;
  if (program.length === 0) return `${okul.siniflar.length} sınıf ve ${okul.ogretmenler.length} öğretmen hazır. Sırada programı yapmak var.`;
  if (violations.length > 0) return 'Programda sorun var. Dersler koyduğun yerde duruyor.';
  if (outcome?.kind === 'done' && outcome.repaired) return `Düzeldi, ${outcome.moved} dersin yeri değişti.`;
  return `Program hazır. ${faultText(faults)}`;
}

function Warnings({ state: { doc, violations }, folded }: { state: State; folded: boolean }) {
  const lines = warnings(doc, violations);
  const open = folded ? 0 : 3;
  const item = (line: string) => <li key={line}>{line}</li>;
  return (
    <div className="uyari" role="alert">
      {open > 0 && <ul>{lines.slice(0, open).map(item)}</ul>}
      {lines.length > open && (
        <details>
          <summary>{folded ? `${lines.length} uyarı` : `${lines.length - open} uyarı daha`}</summary>
          <ul>{lines.slice(open).map(item)}</ul>
        </details>
      )}
    </div>
  );
}

interface BarProps {
  store: Store;
  state: State;
  before?: ReactNode;
  after?: ReactNode;
  /** Uyarılar tıklanınca açılır. */
  folded?: boolean;
}

/** Programın durumu, uyarıları ve şimdi yapılacak iş. */
export function Bar({ store, state, before, after, folded = false }: BarProps) {
  const { doc, solving, violations, outcome } = state;
  const made = doc.program.length > 0;
  const broken = made && violations.length > 0;
  const open = doc.okul.dersler.some((course) => course.ogretmenler.length === 0);
  const blocked = state.invalid !== null;
  const solve = () => {
    location.hash = 'program';
    store.solve();
  };
  return (
    <>
      <div className="serit">
        {before}
        <p className="durum" role="status">
          {statusText(state)}
          {outcome?.kind === 'impossible' && !location.hash.startsWith('#program') && location.hash !== '' && (
            <>
              {' '}
              <a href="#program">Nedenini gör</a>
            </>
          )}
        </p>
        <div className="eylem">
          {solving ? (
            <button type="button" className="ana" onClick={() => store.stop()}>
              {solving.state === 'araniyor' ? 'Durdur' : 'Yeter, böyle kalsın'}
            </button>
          ) : (
            <>
              {open && (
                <button type="button" className="ana" onClick={() => store.edit(fillStaff)}>
                  Öğretmenleri ekle, dersleri dağıt
                </button>
              )}
              {broken && (
                <button type="button" className={open ? undefined : 'ana'} disabled={blocked} title="Olabildiğince az dersin yerini değiştirir" onClick={() => store.repair()}>
                  Programı düzelt
                </button>
              )}
              <button
                type="button"
                className={made || open ? undefined : 'ana'}
                disabled={blocked}
                title={made ? 'Yalnızca kilitli dersler yerinde kalır' : undefined}
                onClick={solve}
              >
                {made ? 'Baştan yap' : 'Programı yap'}
              </button>
            </>
          )}
          {after}
        </div>
      </div>
      {broken && !solving && outcome?.kind !== 'impossible' && <Warnings state={state} folded={folded} />}
    </>
  );
}

/** Öteki sekmelerde yapılacak bir iş kaldıysa görünür. */
export function Reminder({ store, state }: { store: Store; state: State }) {
  const { doc, violations, solving, outcome } = state;
  if (doc.okul.dersler.length === 0) return null;
  const open = doc.okul.dersler.some((course) => course.ogretmenler.length === 0);
  const settled = doc.program.length > 0 && violations.length === 0 && !open;
  const news = outcome && (outcome.kind !== 'done' || outcome.repaired);
  if (settled && !solving && !news) return null;
  return (
    <div className="hatirlat">
      <Bar store={store} state={state} folded />
    </div>
  );
}
