import { useEffect, useMemo, useState } from 'react';

import { blockKey, type State, type Store } from './store.ts';
import type { Block } from './types.ts';

/** Seçili blok ve gidebileceği yerler. Blok taşınınca seçim onu izler. */
export function useSelection(store: Store, { doc, solving }: State) {
  const [selected, setSelected] = useState<Block | null>(null);
  const at = selected ? doc.program.findIndex((block) => blockKey(block) === blockKey(selected)) : -1;
  const places = useMemo(() => (at < 0 || solving ? [] : store.places(at)), [store, at, doc, solving]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setSelected(null);
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  const move = (id: number, slot: number) => {
    const block = doc.program[id]!;
    setSelected({ ...block, yer: slot });
    store.move(id, slot);
  };
  const lock = () =>
    store.edit((old) => ({ ...old, program: old.program.with(at, { ...old.program[at]!, kilitli: !old.program[at]!.kilitli }) }));
  return { at, places, select: setSelected, move, lock };
}
