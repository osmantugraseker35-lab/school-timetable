const uiEnglish = typeof document !== 'undefined' && document.documentElement.lang === 'en';
import type { ReactNode } from 'react';

import { courseHours } from './edit.ts';
import { fillStaff } from './share.ts';
import type { State, Store } from './store.ts';
import type { Faults } from './types.ts';
import { warnings } from './uyari.ts';

function faultText({ pencere, tekDers, istenmeyen, dersYeri }: Faults): string {
  const parts = [
    pencere > 0 && (uiEnglish ? `Gaps between lessons: ${pencere}` : `iki ders arasında ${pencere} boş saat`),
    tekDers > 0 && (uiEnglish ? `Days with a single lesson: ${tekDers}` : `tek ders için gelinen ${tekDers} gün`),
    istenmeyen > 0 && (uiEnglish ? `Lessons in unwanted time slots: ${istenmeyen}` : `istenmeyen saate konmuş ${istenmeyen} ders`),
  ].filter(Boolean);
  const teachers = parts.length > 0 ? (uiEnglish ? `Teacher schedules — ${parts.join(", ")}.` : `Öğretmenlerde ${parts.join(', ')} var.`) : (uiEnglish ? "No teachers have gaps between lessons." : 'Hiçbir öğretmenin dersleri arasında boş saat yok.');
  return dersYeri > 0 ? (uiEnglish ? `${teachers} Lesson periods outside preferred slots: ${dersYeri}.` : `${teachers} ${dersYeri} ders saati istediğin yere sığmadı.`) : teachers;
}

function statusText({ doc: { okul, program }, faults, violations, solving, outcome, moved }: State): string {
  if (solving?.state === 'araniyor') return solving.repair ? (uiEnglish ? "Repairing…" : 'Düzeltiliyor…') : (uiEnglish ? "Building timetable…" : 'Program yapılıyor…');
  if (solving?.repair) return (uiEnglish ? `Timetable repaired. Lessons moved: ${moved.size}. Trying to move fewer.` : `Düzeldi, ${moved.size} dersin yeri değişti. Daha azı deneniyor.`);
  if (solving) return (uiEnglish ? `Timetable ready. Looking for improvements. ${faultText(faults)}` : `Program hazır, daha iyisi deneniyor. ${faultText(faults)}`);
  if (outcome?.kind === 'error') return (uiEnglish ? `Error: ${outcome.message}` : `Bir hata oldu: ${outcome.message}`);
  if (outcome?.kind === 'impossible') return (uiEnglish ? "These constraints prevent a valid timetable." : 'Bu haliyle program yapılamıyor.');
  const open = okul.dersler.reduce((sum, course) => sum + (course.ogretmenler.length === 0 ? courseHours(course) : 0), 0);
  if (open > 0) return (uiEnglish ? `Unassigned teaching hours: ${open}.` : `${open} saat dersin öğretmeni yok.`);
  if (program.length === 0) return (uiEnglish ? `Classes: ${okul.siniflar.length}. Teachers: ${okul.ogretmenler.length}. You can now build the timetable.` : `${okul.siniflar.length} sınıf ve ${okul.ogretmenler.length} öğretmen hazır. Sırada programı yapmak var.`);
  if (violations.length > 0) return (uiEnglish ? "There are scheduling conflicts. Lessons remain where you placed them." : 'Programda sorun var. Dersler koyduğun yerde duruyor.');
  if (outcome?.kind === 'done' && outcome.repaired) return (uiEnglish ? `Timetable repaired. Lessons moved: ${outcome.moved}.` : `Düzeldi, ${outcome.moved} dersin yeri değişti.`);
  return (uiEnglish ? `Timetable ready. ${faultText(faults)}` : `Program hazır. ${faultText(faults)}`);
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
          <summary>{folded ? (uiEnglish ? `Warnings (${lines.length})` : `${lines.length} uyarı`) : (uiEnglish ? `More warnings (${lines.length - open})` : `${lines.length - open} uyarı daha`)}</summary>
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
              <a href="#program">{uiEnglish ? "See why" : "Nedenini gör"}</a>
            </>
          )}
        </p>
        <div className="eylem">
          {solving ? (
            <button type="button" className="ana" onClick={() => store.stop()}>
              {solving.state === 'araniyor' ? (uiEnglish ? "Stop" : 'Durdur') : (uiEnglish ? "Keep this timetable" : 'Yeter, böyle kalsın')}
            </button>
          ) : (
            <>
              {open && (
                <button type="button" className="ana" onClick={() => store.edit(fillStaff)}>
                  {uiEnglish ? "Add teachers and assign courses" : "Öğretmenleri ekle, dersleri dağıt"}
                </button>
              )}
              {broken && (
                <button type="button" className={open ? undefined : 'ana'} disabled={blocked} title={uiEnglish ? "Move as few lessons as possible" : "Olabildiğince az dersin yerini değiştirir"} onClick={() => store.repair()}>
                  {uiEnglish ? "Repair timetable" : "Programı düzelt"}
                </button>
              )}
              <button
                type="button"
                className={made || open ? undefined : 'ana'}
                disabled={blocked}
                title={made ? (uiEnglish ? "Only locked lessons will stay in place" : 'Yalnızca kilitli dersler yerinde kalır') : undefined}
                onClick={solve}
              >
                {made ? (uiEnglish ? "Rebuild" : 'Baştan yap') : (uiEnglish ? "Build timetable" : 'Programı yap')}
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
