import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { readDoc } from '../src/edit.ts';
import { Engine } from '../src/engine.ts';
import { blockKey, Store } from '../src/store.ts';
import type { Doc } from '../src/types.ts';
import type { Job, Report } from '../src/worker.ts';

const module = new WebAssembly.Module(readFileSync(new URL('../src/cizelge.wasm', import.meta.url)));
const engine = () => new Engine(new WebAssembly.Instance(module));
const example = readDoc(readFileSync(new URL('../../ornekler/lise.json', import.meta.url), 'utf8'));

/** İşçinin yaptığını aynı iş parçacığında, adım adım yapar. */
class Bench {
  onmessage: ((event: MessageEvent<Report>) => void) | null = null;
  stopped = false;
  #engine = engine();

  postMessage({ school, before, seed }: Job) {
    this.#engine.setSchool(school);
    const step = this.#engine.prepare(before, seed);
    this.#next = step.durum === 'yok' ? () => this.#fail() : () => this.#step();
  }

  #next = () => {};

  #send(data: Report) {
    this.onmessage?.({ data } as MessageEvent<Report>);
  }

  #step() {
    const step = this.#engine.step(2000);
    if (step.durum === 'yok') this.#fail();
    else this.#send({ kind: 'step', step });
    if (step.durum === 'bitti') this.stopped = true;
  }

  #fail() {
    this.stopped = true;
    this.#send({ kind: 'step', step: { durum: 'yok' } });
    this.#send({ kind: 'reason', reason: this.#engine.explain(100_000) });
    for (let more = true; more; ) {
      const next = this.#engine.nextRelief(3000);
      more = next.surer;
      this.#send({ kind: 'relief', lines: next.oneriler, more });
    }
  }

  terminate() {
    this.stopped = true;
  }

  run(steps = Infinity) {
    for (let done = 0; done < steps && !this.stopped; done++) this.#next();
  }
}

function open(doc: Doc) {
  const benches: Bench[] = [];
  const store = new Store(engine(), doc, () => {
    benches.push(new Bench());
    return benches.at(-1)!;
  });
  return { store, run: (steps?: number) => benches.at(-1)!.run(steps) };
}

const solved = (() => {
  const { store, run } = open(example);
  store.solve();
  run();
  return store.get();
})();

test('örnek okul çözülür ve kurala uyar', () => {
  assert.deepEqual(solved.violations, []);
  assert.deepEqual(solved.outcome, { kind: 'done', moved: 0, repaired: false, best: true });
  assert.equal(solved.faults.pencere, 0);
});

test('kurala uymayan taşıma gerisini düzeltir, geri alınınca eski program gelir', () => {
  const { store, run } = open(solved.doc);
  const at = solved.doc.program.findIndex((_, id) => store.places(id).some((place) => place.engeller.length > 0));
  const old = solved.doc.program[at]!;
  const target = store.places(at).find((place) => place.engeller.length > 0 && !place.engeller.some((line) => /Kapali/.test(line.tur)))!;
  store.move(at, target.yer);
  assert.equal(store.get().doc.program, solved.doc.program);
  run();
  const { doc, violations, moved, outcome } = store.get();
  assert.deepEqual(violations, []);
  assert.ok(doc.program.some((block) => block.ders === old.ders && block.yer === target.yer && block.kilitli));
  assert.ok(moved.size >= 2 && moved.size < 25, `${moved.size} blok oynadı`);
  assert.equal(outcome?.kind === 'done' && outcome.moved, moved.size);
  store.undo();
  assert.equal(store.get().doc, solved.doc);
  store.redo();
  assert.equal(store.get().doc, doc);
});

test('olanaksız istek programı bozmaz, nedenini söyler', () => {
  const { store, run } = open(solved.doc);
  const block = solved.doc.program[0]!;
  const teacher = solved.doc.okul.dersler[block.ders]!.ogretmenler[0]!;
  store.edit((doc) => ({
    ...doc,
    okul: { ...doc.okul, ogretmenler: doc.okul.ogretmenler.map((item) => (item.ad === teacher ? { ...item, kapali: Array.from({ length: 38 }, (_, slot) => slot) } : item)) },
  }));
  assert.ok(store.get().violations.some((line) => line.tur === 'ogretmenKapali'));
  const before = store.get().doc;
  store.repair();
  run();
  const { outcome, doc } = store.get();
  assert.equal(doc, before);
  assert.ok(outcome?.kind === 'impossible' && outcome.failure.reason?.baslik?.includes(teacher));
  assert.ok(outcome.failure.relief.some((line) => line.tur === 'ogretmenKapali') && !outcome.failure.trying);
});

test('durdurunca o âna kadarki program kalır', () => {
  const { store, run } = open(example);
  store.solve();
  run(3);
  const { program } = store.get().doc;
  assert.ok(program.length > 0 && store.get().solving);
  store.stop();
  assert.equal(store.get().solving, null);
  assert.equal(store.get().doc.program, program);
  assert.equal(new Set(program.map(blockKey)).size, program.length);
});

test('tutarsız veri çözdürülmez', () => {
  const { store } = open({ ...example, okul: { ...example.okul, siniflar: [] } });
  assert.match(store.get().invalid!, /tanımlı değil/);
  store.solve();
  assert.equal(store.get().solving, null);
});
