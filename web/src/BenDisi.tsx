import { useState } from 'react';

import { Field } from './Field.tsx';
import { Dialog } from './Files.tsx';
import { type Extra, extraName, nextNo, type Plan, range, schoolSpan, suggest, TYPES, type Type, usualPlan, WEEK } from './ogrenci.ts';
import type { BenProps } from './Ogrenci.tsx';
import { shortDays } from './Week.tsx';
import { clock, minutes } from './zil.ts';

type Draft = Omit<Extra, 'no' | 'bas' | 'bit'> & { no?: number; bas: string; bit: string };

export function BenDisi({ student, edit }: BenProps) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const add = (gun: string) => setDraft({ gun, tur: 'kurs', ad: '', bas: '17:00', bit: '18:00' });

  return (
    <>
      <section>
        <h2>Okuldan sonra ve hafta sonu</h2>
        <p className="soluk">Kurs, etüt, ders çalışma, spor, serbest zaman. Değiştirmek için üstüne dokun.</p>
        <ul className="gunluk">
          {WEEK.map((gun) => {
            const school = schoolSpan(student, gun);
            return (
              <li key={gun}>
                <h3>{gun}</h3>
                {school && <p className="soluk">Okul {range(...school)}</p>}
                <ul>
                  {student.disi
                    .filter((extra) => extra.gun === gun)
                    .sort((a, b) => a.bas - b.bas)
                    .map((extra) => (
                      <li key={extra.no}>
                        <button type="button" data-tur={extra.tur} onClick={() => setDraft({ ...extra, bas: clock(extra.bas), bit: clock(extra.bit) })}>
                          <time>{range(extra.bas, extra.bit)}</time>
                          <b>{extraName(extra)}</b>
                          {extra.ad && <span>{TYPES[extra.tur]}</span>}
                          {extra.oneri && <span>öneri</span>}
                        </button>
                      </li>
                    ))}
                </ul>
                <button type="button" aria-label={`${gun}: saat ekle`} onClick={() => add(gun)}>
                  Ekle
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <Suggest student={student} edit={edit} />
      {draft && <ExtraDialog student={student} edit={edit} first={draft} close={() => setDraft(null)} />}
    </>
  );
}

function ExtraDialog({ student, edit, first, close }: BenProps & { first: Draft; close: () => void }) {
  const [draft, setDraft] = useState(first);
  const [error, setError] = useState('');
  const change = (part: Partial<Draft>) => setDraft((old) => ({ ...old, ...part }));
  const time = (key: 'bas' | 'bit', label: string) => (
    <label>
      {label}
      <input value={draft[key]} inputMode="numeric" size={6} placeholder="17:00" onChange={(event) => change({ [key]: event.target.value })} />
    </label>
  );
  return (
    <Dialog title={draft.no === undefined ? 'Saat ekle' : 'Saati değiştir'} close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const [bas, bit] = [minutes(draft.bas), minutes(draft.bit)];
          if (bas === null || bit === null) return setError('Saati 17:00 gibi yaz.');
          if (bit <= bas) return setError('Bitiş başlangıçtan sonra olmalı.');
          const next: Extra = { no: draft.no ?? nextNo(student.disi), gun: draft.gun, tur: draft.tur, ad: draft.ad.trim(), bas, bit };
          edit((old) => ({ ...old, disi: draft.no === undefined ? [...old.disi, next] : old.disi.map((extra) => (extra.no === next.no ? next : extra)) }));
          close();
        }}
      >
        <label>
          Ne
          <select value={draft.tur} onChange={(event) => change({ tur: event.target.value as Type })}>
            {Object.entries(TYPES).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Adı (istersen)
          <input value={draft.ad} maxLength={60} list="ders-adlari" onChange={(event) => change({ ad: event.target.value })} />
        </label>
        <datalist id="ders-adlari">
          {student.dersler.map((lesson) => (
            <option key={lesson.no} value={lesson.ad} />
          ))}
        </datalist>
        <label>
          Gün
          <select value={draft.gun} onChange={(event) => change({ gun: event.target.value })}>
            {WEEK.map((gun) => (
              <option key={gun}>{gun}</option>
            ))}
          </select>
        </label>
        {time('bas', 'Başlangıç')}
        {time('bit', 'Bitiş')}
        {error && (
          <p className="hata" role="alert">
            {error}
          </p>
        )}
        <div className="dugmeler">
          <button type="submit" className="ana">
            Kaydet
          </button>
          {draft.no !== undefined && (
            <button
              type="button"
              onClick={() => {
                edit((old) => ({ ...old, disi: old.disi.filter((extra) => extra.no !== draft.no) }));
                close();
              }}
            >
              Sil
            </button>
          )}
          <button type="button" onClick={close}>
            Vazgeç
          </button>
        </div>
      </form>
    </Dialog>
  );
}

const MINUTES = [40, 80, 120, 160, 200, 240, 300];

function Suggest({ student, edit }: BenProps) {
  const [plan, setPlan] = useState<Plan>({ ...usualPlan, dersler: [] });
  const [result, setResult] = useState('');
  const change = (part: Partial<Plan>) => setPlan((old) => ({ ...old, ...part }));
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((other) => other !== item) : [...list, item]);
  const clockField = (key: 'haftaIci' | 'haftaSonu', end: 0 | 1, label: string) => (
    <Field
      aria-label={label}
      size={5}
      value={clock(plan[key][end])}
      save={(text) => {
        const value = minutes(text);
        if (value === null) return '17:00 gibi yaz';
        change({ [key]: plan[key].with(end, value) });
      }}
    />
  );
  const select = (key: 'sinir' | 'sure' | 'mola', label: string, values: number[]) => (
    <label>
      {label}{' '}
      <select value={plan[key]} onChange={(event) => change({ [key]: Number(event.target.value) })}>
        {values.map((value) => (
          <option key={value} value={value}>
            {value} dakika
          </option>
        ))}
      </select>
    </label>
  );
  const suggested = student.disi.some((extra) => extra.oneri);

  return (
    <details className="bolum">
      <summary>Çalışma saatlerini öner</summary>
      <p className="soluk">Boş saatlerine dağıtır, dolu yere yazmaz. Sonucu elle değiştirebilir ya da geri alabilirsin.</p>
      <fieldset className="secim">
        <legend>Hangi dersleri çalışacaksın?</legend>
        {student.dersler.map((lesson) => (
          <label key={lesson.no}>
            <input type="checkbox" checked={plan.dersler.includes(lesson.no)} onChange={() => change({ dersler: toggle(plan.dersler, lesson.no) })} />
            {lesson.ad}
          </label>
        ))}
      </fieldset>
      <fieldset className="secim">
        <legend>Hangi günler?</legend>
        {WEEK.map((gun) => (
          <label key={gun}>
            <input type="checkbox" aria-label={gun} checked={plan.gunler.includes(gun)} onChange={() => change({ gunler: toggle(plan.gunler, gun) })} />
            {shortDays[gun]}
          </label>
        ))}
      </fieldset>
      <div className="satir">
        {select('sinir', 'Günde en çok', MINUTES)}
        {select('sure', 'Bir oturuş', [25, 30, 40, 50, 60])}
        {select('mola', 'Ara', [5, 10, 15, 30])}
      </div>
      <div className="satir">
        <span>Hafta içi</span>
        {clockField('haftaIci', 0, 'Hafta içi en erken')}
        <span>ile</span>
        {clockField('haftaIci', 1, 'Hafta içi en geç')}
        <span>arası</span>
      </div>
      <div className="satir">
        <span>Hafta sonu</span>
        {clockField('haftaSonu', 0, 'Hafta sonu en erken')}
        <span>ile</span>
        {clockField('haftaSonu', 1, 'Hafta sonu en geç')}
        <span>arası</span>
      </div>
      <div className="dugmeler">
        <button
          type="button"
          className="ana"
          disabled={plan.dersler.length === 0}
          onClick={() => {
            const next = suggest(student, plan);
            const count = next.disi.filter((extra) => extra.oneri).length;
            edit(() => next);
            setResult(count > 0 ? `${count} çalışma saati yazıldı, yukarıda “öneri” diye görünüyor.` : 'Bu ayarlarla boş saat bulunamadı.');
          }}
        >
          Öner
        </button>
        {suggested && (
          <button type="button" onClick={() => edit((old) => ({ ...old, disi: old.disi.filter((extra) => !extra.oneri) }))}>
            Önerileri sil
          </button>
        )}
      </div>
      <p role="status">{result}</p>
    </details>
  );
}
