import { useEffect, useRef, useState } from 'react';

import { courseHours, rename } from './edit.ts';
import { Field } from './Field.tsx';
import type { Side } from './sheet.ts';
import type { State, Store } from './store.ts';
import type { SchoolClass, Teacher } from './types.ts';
import { type Mark, WeekPaint } from './WeekPaint.tsx';

interface Props {
  store: Store;
  state: State;
  side: Side;
  selected: number;
}

/** Öğretmenlerin ya da sınıfların kapalı saatleri ve sınırları. */
export function People({ store, state, side, selected }: Props) {
  const school = state.doc.okul;
  const list: (Teacher & SchoolClass)[] = school[side];
  const at = Math.min(selected, list.length - 1);
  const person = list[at];
  const teachers = side === 'ogretmenler';
  const [brush, setBrush] = useState<Mark>('kapali');
  const active = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    // Yeni Chromium burada Promise döndürüyor, React onu temizleyici sanmasın.
    void active.current?.scrollIntoView({ block: 'nearest' });
  }, [at]);

  const hours = (name: string) => school.dersler.reduce((sum, course) => sum + (course[side].includes(name) ? courseHours(course) : 0), 0);
  const slots = school.gunler.length * school.saat;

  const update = (changes: Partial<Teacher>, all = false) =>
    store.edit((doc) => {
      const changed = doc.okul[side].map((item, id) => (all || id === at ? { ...item, ...changes } : item));
      return { ...doc, okul: { ...doc.okul, [side]: changed } };
    });

  const add = () => {
    const base = teachers ? 'Yeni öğretmen' : 'Yeni sınıf';
    const taken = new Set(list.map((item) => item.ad));
    let ad = base;
    for (let count = 2; taken.has(ad); count++) ad = `${base} ${count}`;
    store.edit((doc) => ({ ...doc, okul: { ...doc.okul, [side]: [...doc.okul[side], { ad }] } }));
    location.hash = `${side}/${list.length}`;
  };

  if (!person) {
    return (
      <section className="bos">
        <h2>{teachers ? 'Öğretmen yok' : 'Sınıf yok'}</h2>
        <p>Dersleri girince buraya kendiliğinden eklenir. İstersen önce bunları tek tek ekleyebilirsin.</p>
        <button type="button" onClick={add}>
          {teachers ? 'Öğretmen ekle' : 'Sınıf ekle'}
        </button>
      </section>
    );
  }

  const marks = new Map<number, Mark>([
    ...(person.istemedigi ?? []).map((slot) => [slot, 'istemiyor'] as const),
    ...(person.kapali ?? []).map((slot) => [slot, 'kapali'] as const),
  ]);
  const paint = (next: Map<number, Mark>) => {
    const of = (mark: Mark) => [...next].flatMap(([slot, own]) => (own === mark ? slot : [])).sort((a, b) => a - b);
    update(teachers ? { kapali: of('kapali'), istemedigi: of('istemiyor') } : { kapali: of('kapali') });
  };
  const load = hours(person.ad);
  const open = slots - (person.kapali?.length ?? 0);
  const own = school.dersler.flatMap((course, id) => (course[side].includes(person.ad) ? [{ course, id }] : []));

  const limit = (key: 'bosGun' | 'gundeEnCok', most: number) => (text: string) => {
    const value = text === '' ? undefined : Number(text);
    if (value !== undefined && !(Number.isInteger(value) && value >= 0 && value <= most)) return `0 ile ${most} arasında olmalı`;
    update({ [key]: value || undefined });
  };

  return (
    <section className="kisiler">
      <div className="liste">
        <ul>
          {list.map((item, id) => (
            <li key={item.ad}>
              <a ref={id === at ? active : undefined} href={`#${side}/${id}`} aria-current={id === at ? 'true' : undefined}>
                {item.ad}
                <span>{hours(item.ad)} saat</span>
              </a>
            </li>
          ))}
        </ul>
        <button type="button" onClick={add}>
          {teachers ? 'Öğretmen ekle' : 'Sınıf ekle'}
        </button>
      </div>
      <div className="ayrinti">
        <label className="baslik">
          <span className="gizli">Adı</span>
          <Field
            value={person.ad}
            save={(ad) => {
              if (!ad) return 'Ad boş olamaz';
              if (list.some((item) => item.ad === ad)) return `${ad} zaten var`;
              store.edit((doc) => rename(doc, side, person.ad, ad));
            }}
          />
        </label>
        <p className={load > open ? 'hata' : undefined}>
          Haftada {load} saat dersi var, {open} saati açık.
        </p>

        {teachers ? (
          <fieldset className="secim" aria-label="Fırça">
            {(['kapali', 'istemiyor'] as const).map((key) => (
              <label key={key}>
                <input type="radio" name="firca" checked={brush === key} onChange={() => setBrush(key)} />
                <i data-durum={key} />
                {key === 'kapali' ? 'Gelemez' : 'Mümkünse gelmesin'}
              </label>
            ))}
          </fieldset>
        ) : (
          <p>Ders yapılamayan saatleri işaretle.</p>
        )}
        <WeekPaint school={school} marks={marks} brush={teachers ? brush : 'kapali'} change={paint} />
        {!teachers && list.length > 1 && (
          <button type="button" onClick={() => update({ kapali: person.kapali ?? [] }, true)}>
            Bu saatleri bütün sınıflara uygula
          </button>
        )}

        {teachers && (
          <div className="sinirlar">
            <label>
              Haftada en az boş gün
              <Field inputMode="numeric" value={person.bosGun ? String(person.bosGun) : ''} placeholder="0" save={limit('bosGun', school.gunler.length)} />
            </label>
            <label>
              Günde en çok ders
              <Field inputMode="numeric" value={person.gundeEnCok ? String(person.gundeEnCok) : ''} placeholder="sınırsız" save={limit('gundeEnCok', school.saat)} />
            </label>
          </div>
        )}

        <h2>Dersleri</h2>
        {own.length > 0 ? (
          <ul className="dersleri">
            {own.map(({ course, id }) => (
              <li key={id}>
                <a href={`#dersler/${id}`}>
                  {teachers ? `${course.siniflar.join('+')} ${course.ad}` : course.ad}
                </a>
                <span>{course.dagilim.join('+')} saat</span>
                {!teachers && <span>{course.ogretmenler.join(', ')}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <>
            <p>Hiç dersi yok.</p>
            <button
              type="button"
              onClick={() => store.edit((doc) => ({ ...doc, okul: { ...doc.okul, [side]: doc.okul[side].filter((_, id) => id !== at) } }))}
            >
              {teachers ? 'Öğretmeni sil' : 'Sınıfı sil'}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
