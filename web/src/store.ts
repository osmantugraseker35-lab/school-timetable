import { dil } from './dil.ts';
import type { Engine } from './engine.ts';
import type { Block, Doc, Faults, Line, Reason, School, SearchState, Violation } from './types.ts';
import type { Job, Report } from './worker.ts';

export interface Failure {
  reason: Reason | null;
  /** Neden hâlâ aranıyor. */
  looking: boolean;
  relief: Line[];
  /** Öneriler hâlâ deneniyor. */
  trying: boolean;
}

export type Outcome =
  | { kind: 'done'; moved: number; repaired: boolean; best: boolean }
  | { kind: 'impossible'; failure: Failure }
  | { kind: 'error'; message: string };

export interface State {
  doc: Doc;
  violations: Violation[];
  faults: Faults;
  /** Okulun verisi tutarsızsa nedeni. */
  invalid: string | null;
  solving: { state: SearchState; repair: boolean } | null;
  outcome: Outcome | null;
  /** Son işlemde yeri değişen bloklar. */
  moved: ReadonlySet<string>;
  canUndo: boolean;
  canRedo: boolean;
}

export const blockKey = (block: Block) => `${block.ders}:${block.yer}:${block.boy}`;

const noFaults: Faults = { pencere: 0, tekDers: 0, istenmeyen: 0, dersYeri: 0, tasinan: 0 };
const nobody: ReadonlySet<string> = new Set();

type Solver = Pick<Worker, 'postMessage' | 'terminate'> & { onmessage: ((event: MessageEvent<Report>) => void) | null };

export class Store {
  #state: State;
  #engine: Engine;
  #startWorker: () => Solver;
  #worker: Solver | null = null;
  #known: School | null = null;
  #listeners = new Set<() => void>();
  #past: Doc[] = [];
  #future: Doc[] = [];
  #seed = 0;

  constructor(engine: Engine, doc: Doc, startWorker: () => Solver) {
    this.#engine = engine;
    this.#startWorker = startWorker;
    this.#state = {
      doc,
      violations: [],
      faults: noFaults,
      invalid: null,
      solving: null,
      outcome: null,
      moved: nobody,
      canUndo: false,
      canRedo: false,
    };
    this.#set({ doc });
  }

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  get = () => this.#state;

  #set(change: Partial<State>): void {
    const next = { ...this.#state, ...change };
    if (change.doc) Object.assign(next, this.#check(change.doc));
    this.#state = { ...next, canUndo: this.#past.length > 0, canRedo: this.#future.length > 0 };
    for (const listener of this.#listeners) listener();
  }

  #check(doc: Doc): Pick<State, 'violations' | 'faults' | 'invalid'> {
    try {
      if (this.#known !== doc.okul) {
        this.#known = null;
        this.#engine.setSchool(doc.okul);
        this.#known = doc.okul;
      }
      const { ihlaller, kusurlar } = this.#engine.check(doc.program);
      return { violations: ihlaller, faults: kusurlar, invalid: null };
    } catch (error) {
      return { violations: [], faults: noFaults, invalid: error instanceof Error ? error.message : String(error) };
    }
  }

  #remember(doc: Doc): void {
    this.#past = [...this.#past.slice(-99), doc];
    this.#future = [];
  }

  edit(change: (doc: Doc) => Doc): void {
    this.stop();
    const { doc } = this.#state;
    const next = change(doc);
    if (next === doc) return;
    this.#remember(doc);
    this.#set({ doc: next, outcome: null, moved: nobody });
  }

  /** Başka bir programa geçer. Geri al öncekine dönmez, yoksa bir kaydın üstüne ötekinin içi yazılabilirdi. */
  open(doc: Doc): void {
    this.stop();
    this.#past = [];
    this.#future = [];
    this.#set({ doc, outcome: null, moved: nobody });
  }

  undo(): void {
    this.stop();
    const doc = this.#past.pop();
    if (!doc) return;
    this.#future.push(this.#state.doc);
    this.#set({ doc, outcome: null, moved: nobody });
  }

  redo(): void {
    this.stop();
    const doc = this.#future.pop();
    if (!doc) return;
    this.#past.push(this.#state.doc);
    this.#set({ doc, outcome: null, moved: nobody });
  }

  places(block: number) {
    return this.#state.invalid ? [] : this.#engine.places(this.#state.doc.program, block);
  }

  /**
   * Bloğu taşır, başka hiçbir ders yerinden oynamaz. Bir kural bozuluyorsa ihlaller gösterilir. Blok o zaman kilitlenir ki
   * sonradan istenirse program onun çevresinde düzeltilsin.
   */
  move(at: number, slot: number): void {
    this.stop();
    const { doc } = this.#state;
    const block = doc.program[at]!;
    if (block.yer === slot) return;
    const clean = this.places(at).find((place) => place.yer === slot)?.engeller.length === 0;
    const moved = { ...block, yer: slot, kilitli: clean ? block.kilitli : true };
    this.edit(() => ({ ...doc, program: doc.program.with(at, moved) }));
    this.#set({ moved: new Set([blockKey(moved)]) });
  }

  /** Baştan çıkarır: yalnızca kilitli bloklar kalır. */
  solve(): void {
    this.#solve(this.#state.doc.program.filter((block) => block.kilitli), false);
  }

  /** Bozulan ya da eksik kalan yerleri, gerisini elden geldiğince az oynatarak düzeltir. */
  repair(): void {
    this.#solve(this.#state.doc.program, true);
  }

  #solve(before: Block[], repair: boolean): void {
    this.stop();
    const { doc, invalid } = this.#state;
    if (invalid) return;
    const old = new Set(doc.program.map(blockKey));
    let remembered = false;
    const failure: Failure = { reason: null, looking: true, relief: [], trying: true };

    const worker = this.#startWorker();
    this.#worker = worker;
    worker.onmessage = ({ data }) => {
      if (this.#worker !== worker) return;
      switch (data.kind) {
        case 'step': {
          const { durum, program } = data.step;
          if (program) {
            if (!remembered) this.#remember(doc);
            remembered = true;
            const moved = repair ? new Set(program.map(blockKey).filter((key) => !old.has(key))) : nobody;
            this.#set({ doc: { ...doc, program }, moved });
          }
          if (durum === 'bitti') this.#finish(repair, true);
          else if (durum === 'yok') this.#set({ solving: null, outcome: { kind: 'impossible', failure: { ...failure } } });
          else this.#set({ solving: { state: durum, repair } });
          break;
        }
        case 'tired':
          this.#finish(repair, false);
          break;
        case 'reason':
          Object.assign(failure, { reason: data.reason, looking: false, trying: data.reason !== null });
          this.#set({ outcome: { kind: 'impossible', failure: { ...failure } } });
          break;
        case 'relief':
          Object.assign(failure, { relief: [...failure.relief, ...data.lines], trying: data.more });
          this.#set({ outcome: { kind: 'impossible', failure: { ...failure } } });
          break;
        case 'error':
          this.#end();
          this.#set({ solving: null, outcome: { kind: 'error', message: data.message } });
      }
    };
    this.#set({ solving: { state: 'araniyor', repair }, outcome: null, moved: nobody });
    this.#seed += 1;
    worker.postMessage({ school: doc.okul, dil, before, seed: this.#seed, patience: repair ? 5000 : 30_000 } satisfies Job);
  }

  #finish(repaired: boolean, best: boolean): void {
    this.#end();
    this.#set({ solving: null, outcome: { kind: 'done', moved: this.#state.moved.size, repaired, best } });
  }

  #end(): void {
    this.#worker?.terminate();
    this.#worker = null;
  }

  /** Aramayı keser. O âna kadar bulunan en iyi program kalır. */
  stop(): void {
    const { solving, outcome } = this.#state;
    this.#end();
    if (solving?.state === 'iyilesiyor') this.#finish(solving.repair, false);
    else if (solving) this.#set({ solving: null });
    if (outcome?.kind === 'impossible' && (outcome.failure.trying || outcome.failure.looking)) {
      this.#set({ outcome: { kind: 'impossible', failure: { ...outcome.failure, trying: false, looking: false } } });
    }
  }
}
