import wasmUrl from './cizelge.wasm?url';
import { type Dil, setDil } from './dil.ts';
import { Engine } from './engine.ts';
import type { Block, Line, Reason, School, Step } from './types.ts';

export interface Job {
  school: School;
  /** İşçide sayfa yoktur, dili iş getirir. */
  dil: Dil;
  before: Block[];
  seed: number;
  /** Bu kadar milisaniye daha iyisi çıkmazsa durulur. */
  patience: number;
}

export type Report =
  | { kind: 'step'; step: Step }
  /** Epeydir daha iyisi çıkmadı, arama bırakıldı. */
  | { kind: 'tired' }
  | { kind: 'reason'; reason: Reason | null }
  | { kind: 'relief'; lines: Line[]; more: boolean }
  | { kind: 'error'; message: string };

const report = (message: Report) => postMessage(message);

async function work({ school, dil, before, seed, patience }: Job): Promise<void> {
  setDil(dil);
  const engine = await Engine.load(wasmUrl);
  engine.setSchool(school, dil);
  let step = engine.prepare(before, seed);
  let improved = performance.now();
  while (step.durum === 'araniyor' || step.durum === 'iyilesiyor') {
    step = engine.step(1000);
    if (step.program) improved = performance.now();
    if (step.program || step.durum === 'bitti') report({ kind: 'step', step });
    if (step.durum === 'iyilesiyor' && performance.now() - improved > patience) return report({ kind: 'tired' });
  }
  if (step.durum === 'bitti') return;

  report({ kind: 'step', step });
  const reason = engine.explain(200_000);
  report({ kind: 'reason', reason });
  for (let more = reason !== null; more; ) {
    const next = engine.nextRelief(3000);
    more = next.surer;
    if (next.oneriler.length > 0 || !more) report({ kind: 'relief', lines: next.oneriler, more });
  }
}

addEventListener('message', (event: MessageEvent<Job>) => {
  work(event.data).catch((error: unknown) => report({ kind: 'error', message: error instanceof Error ? error.message : String(error) }));
});
