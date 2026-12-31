import { dil, t } from './dil.ts';
import { readDoc } from './edit.ts';
import type { Doc } from './types.ts';

const PREFIX = 'cizelge-kayit:';
const OPEN = 'cizelge-acik';

export interface Saved {
  ad: string;
  tarih: number;
  doc: Doc;
}

type Box = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

/** Tarayıcıda adıyla saklanan programlar. Ad başına tek kayıt vardır. */
export class Shelf {
  #box: Box | null;

  constructor(box: Box | null) {
    this.#box = box;
  }

  get(ad: string): Saved | null {
    try {
      const text = this.#box?.getItem(PREFIX + ad);
      if (!text) return null;
      const { tarih, belge } = JSON.parse(text) as { tarih: number; belge: unknown };
      return { ad, tarih, doc: readDoc(JSON.stringify(belge)) };
    } catch {
      return null;
    }
  }

  /** En son kaydedilen başta. */
  list(): Saved[] {
    const names = Array.from({ length: this.#box?.length ?? 0 }, (_, at) => this.#box!.key(at)!).filter((key) => key.startsWith(PREFIX));
    return names.flatMap((key) => this.get(key.slice(PREFIX.length)) ?? []).sort((a, b) => b.tarih - a.tarih);
  }

  /** Yer kalmadıysa ya da depolama kapalıysa hata atar. */
  put(ad: string, doc: Doc, tarih = Date.now()): void {
    if (!this.#box) throw new Error(t('Tarayıcı kaydetmeye izin vermiyor.'));
    try {
      this.#box.setItem(PREFIX + ad, JSON.stringify({ tarih, belge: doc }));
    } catch {
      throw new Error(t('Tarayıcıda yer kalmadı. Eski kayıtlardan birini sil ya da dosya olarak kaydet.'));
    }
  }

  remove(ad: string): void {
    this.#box?.removeItem(PREFIX + ad);
  }

  /** Sayfa kapanırken açık olan kaydın adı. */
  get last(): string | null {
    return this.#box?.getItem(OPEN) ?? null;
  }

  set last(ad: string | null) {
    try {
      if (ad === null) this.#box?.removeItem(OPEN);
      else this.#box?.setItem(OPEN, ad);
    } catch {
      // Ad saklanamazsa program bir sonraki açılışta adsız görünür.
    }
  }
}

/** `Atatürk Lisesi 2026-2027 ders programı`, bu adda kayıt varsa sonuna sayı gelir. */
export function suggestName({ okul }: Doc, taken: string[], today = new Date()): string {
  const year = today.getFullYear() - (today.getMonth() < 7 ? 1 : 0);
  const name = `${okul.ad ? `${okul.ad} ` : ''}${t('{0}-{1} ders programı', year, year + 1)}`;
  let free = name;
  for (let at = 2; taken.includes(free); at++) free = `${name} ${at}`;
  return free;
}

export const isEmpty = ({ okul }: Doc) => okul.siniflar.length === 0 && okul.dersler.length === 0 && okul.ogretmenler.length === 0;

/** Tarayıcı saat dilimini gizlese de Türkiye saatiyle yazar. */
export const when = (tarih: number) => new Date(tarih).toLocaleString(dil === 'en' ? 'en-GB' : 'tr', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Istanbul' });
