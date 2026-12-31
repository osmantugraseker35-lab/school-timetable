import { type Dil, dil, t } from './dil.ts';
import type { Block, Faults, Line, Place, Reason, School, Step, Violation } from './types.ts';

interface Exports {
  memory: WebAssembly.Memory;
  girdi(length: number): number;
  cikti(): number;
  cikti_boyu(): number;
  okul(): void;
  denetle(): void;
  yerler(block: number): void;
  kur(seed: number): void;
  adim(budget: number): void;
  neden(budget: number): void;
  oneri(budget: number): void;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class Engine {
  #wasm: Exports;

  constructor(instance: WebAssembly.Instance) {
    this.#wasm = instance.exports as unknown as Exports;
  }

  static async load(url: URL | string): Promise<Engine> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(t('Çözücü inmedi ({0}).', response.status));
    const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
    return new Engine(instance);
  }

  #call<T>(run: (wasm: Exports) => void, input?: unknown): T {
    if (input !== undefined) {
      const bytes = encoder.encode(JSON.stringify(input));
      const at = this.#wasm.girdi(bytes.length);
      new Uint8Array(this.#wasm.memory.buffer, at, bytes.length).set(bytes);
    }
    run(this.#wasm);
    const output = new Uint8Array(this.#wasm.memory.buffer, this.#wasm.cikti(), this.#wasm.cikti_boyu());
    const value = JSON.parse(decoder.decode(output));
    if (value && typeof value === 'object' && 'hata' in value) throw new Error(value.hata);
    return value;
  }

  setSchool(school: School, lang: Dil = dil): void {
    this.#call((wasm) => wasm.okul(), { ...school, dil: lang });
  }

  check(table: Block[]): { ihlaller: Violation[]; kusurlar: Faults } {
    return this.#call((wasm) => wasm.denetle(), table);
  }

  /** `block` numaralı bloğun konabileceği yerler ve her birinde yeni bozulan kurallar. */
  places(table: Block[], block: number): Place[] {
    return this.#call((wasm) => wasm.yerler(block), table);
  }

  prepare(before: Block[], seed: number): Step {
    return this.#call((wasm) => wasm.kur(seed), before);
  }

  step(budget: number): Step {
    return this.#call((wasm) => wasm.adim(budget));
  }

  explain(budget: number): Reason | null {
    return this.#call((wasm) => wasm.neden(budget));
  }

  nextRelief(budget: number): { surer: boolean; oneriler: Line[] } {
    return this.#call((wasm) => wasm.oneri(budget));
  }
}
