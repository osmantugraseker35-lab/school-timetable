import { useDeferredValue, useEffect, useMemo, useState } from 'react';

import { courseHours, courseName, slotName } from './edit.ts';
import { Inspector } from './Inspector.tsx';
import { Sheet } from './Sheet.tsx';
import type { Side } from './sheet.ts';
import { blockKey, type Failure, type State, type Store } from './store.ts';
import type { Block, Faults, Line, School } from './types.ts';

interface Props {
  store: Store;
  state: State;
  side: Side;
  setSide: (side: Side) => void;
}

export function Program({ store, state, side, setSide }: Props) {
  const { doc, violations, solving } = state;
  const [selected, setSelected] = useState<Block | null>(null);
  const at = selected ? doc.program.findIndex((block) => blockKey(block) === blockKey(selected)) : -1;
  const places = useMemo(() => (at < 0 || solving ? [] : store.places(at)), [store, at, doc, solving]);
  // Çözücü saniyede onlarca program bulabilir, tablo yetişebildiği kadarını çizer.
  const table = useDeferredValue(doc);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setSelected(null);
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  if (doc.okul.dersler.length === 0) {
    return (
      <section className="bos">
        <h2>Önce dersleri gir</h2>
        <p>
          Her satırda sınıf, ders, öğretmen ve haftalık saat olan bir Excel listen varsa olduğu gibi yapıştırabilirsin. Program ondan sonra
          çıkarılır.
        </p>
        <a className="dugme ana" href="#dersler">
          Dersleri gir
        </a>
      </section>
    );
  }

  const move = (id: number, slot: number) => {
    const block = doc.program[id]!;
    setSelected({ ...block, yer: slot });
    store.move(id, slot);
  };
  const blocks = doc.okul.dersler.reduce((sum, course) => sum + course.dagilim.length, 0);
  const broken = violations.length > 0 && doc.program.length > 0;

  return (
    <section className="program">
      <div className="serit">
        <fieldset className="secim" aria-label="Satırlar">
          {(['ogretmenler', 'siniflar'] as const).map((key) => (
            <label key={key}>
              <input type="radio" name="satirlar" checked={side === key} onChange={() => setSide(key)} />
              {key === 'ogretmenler' ? 'Öğretmenler' : 'Sınıflar'}
            </label>
          ))}
        </fieldset>
        <Status state={state} />
        <div className="eylem">
          {solving ? (
            <button type="button" className="ana" onClick={() => store.stop()}>
              {solving.state === 'araniyor' ? 'Durdur' : 'Burada bırak'}
            </button>
          ) : (
            <>
              {broken && (
                <button type="button" className="ana" onClick={() => store.repair()}>
                  Az oynatarak düzelt
                </button>
              )}
              <button type="button" className={broken ? undefined : 'ana'} onClick={() => store.solve()}>
                {doc.program.length < blocks ? 'Programı çıkar' : 'Baştan çıkar'}
              </button>
            </>
          )}
        </div>
      </div>

      {state.outcome?.kind === 'impossible' && (
        <Impossible failure={state.outcome.failure} school={doc.okul} program={doc.program} select={setSelected} />
      )}
      {broken && !solving && state.outcome?.kind !== 'impossible' && <Broken state={state} />}

      <Sheet
        doc={table}
        side={side}
        selected={table === doc ? at : -1}
        places={places}
        moved={state.moved}
        violations={violations}
        select={(id) => setSelected(id === null ? null : doc.program[id]!)}
        move={move}
        busy={solving !== null}
      />
      {at >= 0 && (
        <Inspector
          doc={doc}
          at={at}
          places={places}
          busy={solving !== null}
          move={(slot) => move(at, slot)}
          lock={() => store.edit((old) => ({ ...old, program: old.program.with(at, { ...old.program[at]!, kilitli: !old.program[at]!.kilitli }) }))}
          close={() => setSelected(null)}
        />
      )}
    </section>
  );
}

function faultText({ pencere, tekDers, istenmeyen }: Faults): string {
  const parts = [
    pencere > 0 && `${pencere} boş saat`,
    tekDers > 0 && `${tekDers} tek derslik gün`,
    istenmeyen > 0 && `${istenmeyen} istenmeyen saat`,
  ].filter(Boolean);
  return parts.length > 0 ? `Öğretmenlerde ${parts.join(', ')} var.` : 'Hiçbir öğretmenin boş saati, tek derslik günü ya da istemediği saatte dersi yok.';
}

function Status({ state: { doc, faults, violations, solving, outcome, moved } }: { state: State }) {
  let text = '';
  if (solving?.state === 'araniyor') text = solving.repair ? 'Yer açılıyor…' : 'Kurallara uyan bir program aranıyor…';
  else if (solving?.repair) text = `Şimdilik ${moved.size} blok oynadı, daha azı aranıyor. ${faultText(faults)}`;
  else if (solving) text = `Program hazır, iyileştiriliyor. ${faultText(faults)}`;
  else if (outcome?.kind === 'error') text = `Çözücü durdu: ${outcome.message}`;
  else if (outcome?.kind === 'impossible') text = '';
  else if (doc.program.length === 0) {
    const hours = doc.okul.dersler.reduce((sum, course) => sum + courseHours(course), 0);
    text = `${doc.okul.siniflar.length} sınıf, ${doc.okul.ogretmenler.length} öğretmen, haftada ${hours} saat ders. Program henüz çıkarılmadı.`;
  } else if (violations.length === 0) {
    text = faultText(faults);
    if (outcome?.kind === 'done' && outcome.repaired) text = `${outcome.moved} blok yer değiştirdi, sarı işaretli. ${text}`;
    else if (outcome?.kind === 'done' && outcome.best && faults.pencere + faults.tekDers + faults.istenmeyen > 0) text += ' Bu kurallarla daha iyisi yok.';
  }
  return (
    <p className="durum" role="status">
      {text}
    </p>
  );
}

function Broken({ state: { doc, violations } }: { state: State }) {
  const groups = [...Map.groupBy(violations, (line) => (line.tur === 'ders' ? `${courseName(doc.okul.dersler[line.no]!)}: yerleşmemiş saati var` : line.metin))];
  const shown = groups.slice(0, 5);
  return (
    <div className="uyari">
      <p>Programın kurala uymayan yerleri var:</p>
      <ul>
        {shown.map(([text, [first, ...more]]) => (
          <li key={text}>
            {text}
            {first?.yer != null && ` (${slotName(doc.okul, first.yer)}${more.length > 0 ? ` ve ${more.length} saat daha` : ''})`}
          </li>
        ))}
        {groups.length > shown.length && <li>{groups.length - shown.length} kural daha</li>}
      </ul>
    </div>
  );
}

interface ImpossibleProps {
  failure: Failure;
  school: School;
  program: Block[];
  select: (block: Block) => void;
}

function Impossible({ failure: { reason, looking, relief, trying, wanted }, school, program, select }: ImpossibleProps) {
  const title = wanted
    ? `${courseName(school.dersler[wanted.ders]!)}, ${slotName(school, wanted.yer)} yerine konamıyor`
    : 'Bu kurallarla program çıkmıyor';
  const others = relief.filter((line) => line.tur !== 'ders');
  const lessons = relief.filter((line) => line.tur === 'ders');
  return (
    <div className="uyari cikmaz">
      <h2>{title}</h2>
      {looking && <p>Nedeni aranıyor…</p>}
      {!looking && !reason && <p>Nedeni kısa sürede bulunamadı. Kapalı saatleri azaltıp yeniden denemek gerekiyor.</p>}
      {reason?.baslik && <p>{reason.baslik}</p>}
      {reason && !reason.baslik && (
        <>
          <p>{reason.tam ? 'Şu kurallar birlikte sağlanamıyor. Birini kaldırmak bu düğümü çözer:' : 'Sorun şu kuralların arasında:'}</p>
          <ul className="kurallar">
            {reason.kurallar.map((line) => (
              <li key={line.tur + line.no}>{line.metin}</li>
            ))}
          </ul>
        </>
      )}
      {reason && (
        <>
          <h3>{relief.length > 0 ? 'Tek başına şunlardan biri değişse program çıkıyor' : trying ? 'Neyi değiştirmek yeter, deneniyor…' : 'Tek bir kuralı değiştirmek yetmiyor'}</h3>
          <ul className="oneriler">
            {others.map((line) => (
              <li key={line.tur + line.no}>
                <Relief line={line} program={program} select={select} />
              </li>
            ))}
          </ul>
          {lessons.length > 0 && (
            <details>
              <summary>Ya da şu {lessons.length} dersten birinin saati, öğretmeni</summary>
              <ul className="oneriler">
                {lessons.map((line) => (
                  <li key={line.no}>
                    <Relief line={line} program={program} select={select} />
                  </li>
                ))}
              </ul>
            </details>
          )}
          {relief.length > 0 && trying && <p className="deneniyor">Öteki kurallar deneniyor…</p>}
        </>
      )}
    </div>
  );
}

function Relief({ line, program, select }: { line: Line; program: Block[]; select: (block: Block) => void }) {
  if (line.tur === 'kilit') {
    const block = program.filter((item) => item.kilitli)[line.no];
    return block ? (
      <button type="button" className="bag" onClick={() => select(block)}>
        {line.metin}
      </button>
    ) : (
      line.metin
    );
  }
  const tab = { ders: 'dersler', dagilim: 'dersler', sinifKapali: 'siniflar', sinifBosluk: 'siniflar', derslik: 'okul' }[line.tur] ?? 'ogretmenler';
  return <a href={`#${tab}/${line.no}`}>{line.metin}</a>;
}
