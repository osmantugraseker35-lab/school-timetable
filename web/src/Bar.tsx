import type { ReactNode } from 'react';

import { t } from './dil.ts';
import { courseHours } from './edit.ts';
import { fillStaff } from './share.ts';
import type { State, Store } from './store.ts';
import type { Faults } from './types.ts';
import { warnings } from './uyari.ts';

function faultText({ pencere, tekDers, istenmeyen, dersYeri }: Faults): string {
  const parts = [
    pencere > 0 && t('iki ders arasında {0} boş saat', pencere),
    tekDers > 0 && t('tek ders için gelinen {0} gün', tekDers),
    istenmeyen > 0 && t('istenmeyen saate konmuş {0} ders', istenmeyen),
  ].filter(Boolean);
  const teachers = parts.length > 0 ? t('Öğretmenlerde {0} var.', parts.join(', ')) : t('Hiçbir öğretmenin dersleri arasında boş saat yok.');
  return dersYeri > 0 ? `${teachers} ${t('{0} ders saati istediğin yere sığmadı.', dersYeri)}` : teachers;
}

function statusText({ doc: { okul, program }, faults, violations, solving, outcome, moved }: State): string {
  if (solving?.state === 'araniyor') return solving.repair ? t('Düzeltiliyor…') : t('Program yapılıyor…');
  if (solving?.repair) return t('Düzeldi, {0} dersin yeri değişti. Daha azı deneniyor.', moved.size);
  if (solving) return t('Program hazır, daha iyisi deneniyor. {0}', faultText(faults));
  if (outcome?.kind === 'error') return t('Bir hata oldu: {0}', outcome.message);
  if (outcome?.kind === 'impossible') return t('Bu haliyle program yapılamıyor.');
  const open = okul.dersler.reduce((sum, course) => sum + (course.ogretmenler.length === 0 ? courseHours(course) : 0), 0);
  if (open > 0) return t('{0} saat dersin öğretmeni yok.', open);
  if (program.length === 0) return t('{0} sınıf ve {1} öğretmen hazır. Sırada programı yapmak var.', okul.siniflar.length, okul.ogretmenler.length);
  if (violations.length > 0) return t('Programda sorun var. Dersler koyduğun yerde duruyor.');
  if (outcome?.kind === 'done' && outcome.repaired) return t('Düzeldi, {0} dersin yeri değişti.', outcome.moved);
  return t('Program hazır. {0}', faultText(faults));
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
          <summary>{folded ? t('{0} uyarı', lines.length) : t('{0} uyarı daha', lines.length - open)}</summary>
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
              <a href="#program">{t('Nedenini gör')}</a>
            </>
          )}
        </p>
        <div className="eylem">
          {solving ? (
            <button type="button" className="ana" onClick={() => store.stop()}>
              {solving.state === 'araniyor' ? t('Durdur') : t('Yeter, böyle kalsın')}
            </button>
          ) : (
            <>
              {open && (
                <button type="button" className="ana" onClick={() => store.edit(fillStaff)}>
                  {t('Öğretmenleri ekle, dersleri dağıt')}
                </button>
              )}
              {broken && (
                <button type="button" className={open ? undefined : 'ana'} disabled={blocked} title={t('Olabildiğince az dersin yerini değiştirir')} onClick={() => store.repair()}>
                  {t('Programı düzelt')}
                </button>
              )}
              <button
                type="button"
                className={made || open ? undefined : 'ana'}
                disabled={blocked}
                title={made ? t('Yalnızca kilitli dersler yerinde kalır') : undefined}
                onClick={solve}
              >
                {made ? t('Baştan yap') : t('Programı yap')}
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
