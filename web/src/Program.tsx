import { useDeferredValue } from 'react';

import { Bar } from './Bar.tsx';
import { Inspector } from './Inspector.tsx';
import { useSelection } from './selection.ts';
import { Sheet } from './Sheet.tsx';
import type { Side } from './sheet.ts';
import type { Failure, State, Store } from './store.ts';
import type { Block, Line } from './types.ts';

interface Props {
  store: Store;
  state: State;
  side: Side;
  setSide: (side: Side) => void;
  openOutput: () => void;
}

export function Program({ store, state, side, setSide, openOutput }: Props) {
  const { doc, violations, solving } = state;
  const { at, places, select, move, lock } = useSelection(store, state);
  // Çözücü saniyede onlarca program bulabilir, tablo yetişebildiği kadarını çizer.
  const table = useDeferredValue(doc);

  return (
    <section className="program">
      <Bar
        store={store}
        state={state}
        after={
          doc.program.length > 0 && (
            <button type="button" onClick={openOutput}>
              PNG al, yazdır
            </button>
          )
        }
        before={
          <fieldset className="ikili" aria-label="Satırlar">
            {(['ogretmenler', 'siniflar'] as const).map((key) => (
              <label key={key}>
                <input type="radio" name="satirlar" checked={side === key} onChange={() => setSide(key)} />
                {key === 'ogretmenler' ? 'Öğretmenler' : 'Sınıflar'}
              </label>
            ))}
          </fieldset>
        }
      />

      {state.outcome?.kind === 'impossible' && (
        <Impossible failure={state.outcome.failure} program={doc.program} select={select} />
      )}

      <Sheet
        doc={table}
        side={side}
        selected={table === doc ? at : -1}
        places={places}
        moved={state.moved}
        violations={violations}
        select={(id) => select(id === null ? null : doc.program[id]!)}
        move={move}
        busy={solving !== null}
      />
      {at >= 0 && (
        <Inspector
          doc={doc}
          at={at}
          places={places}
          violations={violations}
          busy={solving !== null}
          move={(slot) => move(at, slot)}
          lock={lock}
          close={() => select(null)}
        />
      )}
    </section>
  );
}

interface ImpossibleProps {
  failure: Failure;
  program: Block[];
  select: (block: Block) => void;
}

function Impossible({ failure: { reason, looking, relief, trying }, program, select }: ImpossibleProps) {
  const others = relief.filter((line) => line.tur !== 'ders');
  const lessons = relief.filter((line) => line.tur === 'ders');
  return (
    <div className="uyari cikmaz">
      <h2>Bu haliyle program yapılamıyor</h2>
      {looking && <p>Nedeni aranıyor…</p>}
      {!looking && !reason && <p>Nedeni kısa sürede bulunamadı. Gelinemeyen saatleri azaltıp yeniden dene.</p>}
      {reason?.baslik && <p>{reason.baslik}</p>}
      {reason && !reason.baslik && (
        <>
          <p>{reason.tam ? 'Şunların hepsi birden olamıyor, birini değiştirmek gerek:' : 'Sorun şunların arasında:'}</p>
          <ul className="kurallar">
            {reason.kurallar.map((line) => (
              <li key={line.tur + line.no}>{line.metin}</li>
            ))}
          </ul>
        </>
      )}
      {reason && (
        <>
          <h3>{relief.length > 0 ? 'Şunlardan yalnızca birini değiştirsen program oluyor' : trying ? 'Neyi değiştirmek yeter, bakılıyor…' : 'Tek bir şeyi değiştirmek yetmiyor'}</h3>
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
          {relief.length > 0 && trying && <p className="deneniyor">Ötekilere de bakılıyor…</p>}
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
