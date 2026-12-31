import { type DragEvent, useState } from 'react';

import { Field } from './Field.tsx';
import { Dialog } from './Files.tsx';
import { shortDay, t } from './dil.ts';
import { short } from './mufredat.ts';
import {
  addRow,
  at,
  COLORS,
  countOf,
  type Lesson,
  lunchLength,
  MAX_HOURS,
  movePlaced,
  nextNo,
  place,
  type Placed,
  placedHours,
  removeLesson,
  removeRow,
  setDayCount,
  setLunch,
  setSchoolDays,
  setTime,
  unplace,
  WEEK,
} from './ogrenci.ts';
import type { BenProps } from './Ogrenci.tsx';
import { Stepper } from './Stepper.tsx';
import { clock, minutes, rhythm, ring, shiftBells } from './zil.ts';

const DRAG = 'text/x-ders';

type Open = { kind: 'kutu'; gun: string; saat: number } | { kind: 'ders'; no: number } | { kind: 'saat'; saat: number } | { kind: 'gun'; gun: string } | { kind: 'ogle' };

const sure = (question: string, count: number) => count === 0 || confirm(`${question} ${t('İçindeki {0} ders de silinir. “Geri al” ile döner.', count)}`);

/** Haftanın tablosu. Ders, saat, gün ve öğle arası durduğu yerden değişir; hiçbir hedef ders koymayı engellemez. */
export function BenHafta({ student, edit }: BenProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const lessons = new Map(student.dersler.map((lesson) => [lesson.no, lesson]));
  const selected = picked === null ? undefined : lessons.get(picked);
  const close = () => setOpen(null);

  const setLesson = (no: number, change: Partial<Lesson>) => edit((old) => ({ ...old, dersler: old.dersler.map((lesson) => (lesson.no === no ? { ...lesson, ...change } : lesson)) }));
  const addLesson = () => {
    const no = nextNo(student.dersler);
    edit((old) => ({ ...old, dersler: [...old.dersler, { no, ad: t('Yeni ders {0}', no), renk: (no - 1) % COLORS.length, saat: 2 }] }));
    setOpen({ kind: 'ders', no });
  };
  const tap = (gun: string, saat: number) => {
    if (!selected) return setOpen({ kind: 'kutu', gun, saat });
    const item = { gun, saat, ders: selected.no };
    edit((old) => (at(old, gun, saat).some((other) => other.ders === selected.no) ? unplace(old, item) : place(old, item)));
  };
  const drag = (event: DragEvent, data: Partial<Placed>) => {
    event.dataTransfer.setData(DRAG, JSON.stringify(data));
    event.dataTransfer.effectAllowed = 'copyMove';
  };
  const drop = (event: DragEvent, gun: string, saat: number) => {
    const text = event.dataTransfer.getData(DRAG);
    if (!text) return;
    event.preventDefault();
    const from = JSON.parse(text) as Placed;
    edit((old) => (from.gun ? movePlaced(old, from, gun, saat) : place(old, { gun, saat, ders: from.ders })));
  };

  const now = rhythm(student.zil, student.ogle || undefined);
  const lunch = student.ogle > 0 && student.ogle < student.zil.length;
  const whole = (label: string, value: string, apply: (text: string) => string | void) => (
    <label>
      {label}
      <Field size={5} value={value} save={apply} />
    </label>
  );
  const length = (key: 'ders' | 'teneffus', label: string, least: number) =>
    whole(label, String(now[key]), (text) => {
      const value = Number(text);
      if (!Number.isInteger(value) || value < least || value > 720) return t('{0} ile {1} arasında olmalı', least, 720);
      edit((old) => ({ ...old, zil: ring(old.zil.length, old.ogle || undefined, { ...now, [key]: value }) }));
    });

  return (
    <>
      <p role="status" className="yonerge">
        {selected ? t('{0} seçili. Koyacağın kutulara dokun, dolu kutuya tekrar dokunursan silinir.', selected.ad) : t('Ders seçip kutulara dokun. Gün adına, saate ve kutuya dokunarak değiştirirsin.')}
      </p>
      <ul className="palet" aria-label={t('Derslerim')}>
        {student.dersler.map((lesson) => (
          <li key={lesson.no} className="cip" data-renk={lesson.renk}>
            <button type="button" draggable aria-pressed={picked === lesson.no} onDragStart={(event) => drag(event, { ders: lesson.no })} onClick={() => setPicked(picked === lesson.no ? null : lesson.no)}>
              {lesson.ad}
            </button>
            <small>{t('{0}/{1} saat yerleşti', placedHours(student, lesson.no), lesson.saat)}</small>
            <div>
              <Stepper label={t('{0}: haftada saat', lesson.ad)} value={lesson.saat} max={999} change={(saat) => setLesson(lesson.no, { saat })} />
              <button type="button" aria-label={t('{0}: adı, rengi, sil', lesson.ad)} onClick={() => setOpen({ kind: 'ders', no: lesson.no })}>
                ✎
              </button>
            </div>
          </li>
        ))}
        <li>
          <button type="button" onClick={addLesson}>
            {t('Ders ekle')}
          </button>
        </li>
      </ul>
      {selected && (
        <p className="secim-bitir">
          <button type="button" onClick={() => setPicked(null)}>
            {t('Seçimi bırak')}
          </button>
        </p>
      )}
      <div className="haftalik-kap">
        <table className="haftalik">
          <caption className="gizli">{t('Okul haftam')}</caption>
          <thead>
            <tr>
              <td />
              {student.gunler.map((gun) => (
                <th key={gun} scope="col">
                  <button type="button" aria-label={t('{0}: {1} ders, değiştir', t(gun), countOf(student, gun))} onClick={() => setOpen({ kind: 'gun', gun })}>
                    <span className="uzun">{t(gun)}</span>
                    <span className="kisa">{shortDay(gun)}</span>
                    <small>{t('{0} ders', countOf(student, gun))}</small>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {student.zil.flatMap(([bas, bit], saat) => [
              lunch && saat === student.ogle && (
                <tr key="ogle" className="ara">
                  <td colSpan={student.gunler.length + 1}>
                    <button type="button" onClick={() => setOpen({ kind: 'ogle' })}>
                      {t('Öğle arası {0}-{1}', student.zil[saat - 1]![1], bas)}
                    </button>
                  </td>
                </tr>
              ),
              <tr key={saat}>
                <th scope="row">
                  <button type="button" aria-label={t('{0}. ders {1}-{2}, saatini değiştir', saat + 1, bas, bit)} onClick={() => setOpen({ kind: 'saat', saat })}>
                    {saat + 1}
                    <time>{bas}</time>
                  </button>
                </th>
                {student.gunler.map((gun) => {
                  if (saat >= countOf(student, gun)) return <td key={gun} data-kapali />;
                  const here = at(student, gun, saat).flatMap((item) => (lessons.has(item.ders) ? { item, lesson: lessons.get(item.ders)! } : []));
                  const names = here.map(({ lesson }) => lesson.ad).join(` ${t('ve')} `);
                  const room = here.length === 1 ? here[0]!.item.derslik || here[0]!.lesson.derslik : '';
                  return (
                    <td key={gun}>
                      <button
                        type="button"
                        aria-label={t('{0} {1}. ders: {2}', t(gun), saat + 1, names || t('boş'))}
                        data-renk={here[0]?.lesson.renk}
                        data-bozuk={here.length > 1 ? true : undefined}
                        draggable={here.length === 1}
                        onDragStart={(event) => drag(event, here[0]!.item)}
                        onDragOver={(event) => event.dataTransfer.types.includes(DRAG) && event.preventDefault()}
                        onDrop={(event) => drop(event, gun, saat)}
                        onClick={() => tap(gun, saat)}
                      >
                        {here.map(({ lesson }) => (
                          <b key={lesson.no}>
                            <span className="uzun">{lesson.ad}</span>
                            <span className="kisa">{short(lesson.ad)}</span>
                          </b>
                        ))}
                        {room && <span>{room}</span>}
                      </button>
                    </td>
                  );
                })}
              </tr>,
            ])}
          </tbody>
        </table>
      </div>

      <div className="hafta-alt">
        <button type="button" disabled={student.zil.length >= MAX_HOURS} onClick={() => edit(addRow)}>
          {t('Ders saati ekle')}
        </button>
        {[...WEEK.slice(5), ...WEEK.slice(0, 5)]
          .filter((gun) => !student.gunler.includes(gun))
          .map((gun) => (
            <button key={gun} type="button" onClick={() => edit((old) => setSchoolDays(old, [...old.gunler, gun]))}>
              {t('{0} ekle', t(gun))}
            </button>
          ))}
        {!lunch && student.zil.length > 1 && (
          <button type="button" onClick={() => edit((old) => setLunch(old, Math.ceil(old.zil.length / 2), 45))}>
            {t('Öğle arası ekle')}
          </button>
        )}
        {whole(t('İlk ders'), clock(now.ilk), (text) => {
          const ilk = minutes(text);
          if (ilk === null) return t('19:00 gibi yaz');
          edit((old) => ({ ...old, zil: shiftBells(old.zil, ilk) }));
        })}
        {length('ders', t('Ders kaç dakika'), 1)}
        {length('teneffus', t('Teneffüs kaç dakika'), 0)}
      </div>

      {open?.kind === 'kutu' && <CellDialog student={student} edit={edit} gun={open.gun} saat={open.saat} close={close} />}
      {open?.kind === 'saat' && <TimeDialog student={student} edit={edit} saat={open.saat} close={close} />}
      {open?.kind === 'ogle' && <LunchDialog student={student} edit={edit} close={close} />}
      {open?.kind === 'gun' && (
        <Dialog title={t(open.gun)} close={close}>
          <div className="satir">
            <span>{t('Ders sayısı')}</span>
            <Stepper
              label={t('{0}: ders sayısı', t(open.gun))}
              value={countOf(student, open.gun)}
              min={1}
              max={MAX_HOURS}
              change={(count) => {
                if (sure(t('{0} {1} derse insin mi?', t(open.gun), count), student.yerler.filter((item) => item.gun === open.gun && item.saat >= count).length)) edit((old) => setDayCount(old, open.gun, count));
              }}
            />
          </div>
          <div className="dugmeler">
            <button type="button" className="ana" onClick={close}>
              {t('Tamam')}
            </button>
            {student.gunler.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  if (!sure(t('{0} kaldırılsın mı?', t(open.gun)), student.yerler.filter((item) => item.gun === open.gun).length)) return;
                  edit((old) => setSchoolDays(old, old.gunler.filter((gun) => gun !== open.gun)));
                  close();
                }}
              >
                {t('Bu günü kaldır')}
              </button>
            )}
          </div>
        </Dialog>
      )}
      {open?.kind === 'ders' && lessons.has(open.no) && (
        <Dialog title={t('Ders')} close={close}>
          <div className="saat-duzeni">
            <label>
              {t('Adı')}{' '}
              <Field
                value={lessons.get(open.no)!.ad}
                maxLength={60}
                save={(ad) => {
                  if (!ad) return t('Dersin adını yaz');
                  setLesson(open.no, { ad });
                }}
              />
            </label>
            <label>
              {t('Renk')}{' '}
              <select value={lessons.get(open.no)!.renk} onChange={(event) => setLesson(open.no, { renk: Number(event.target.value) })}>
                {COLORS.map((name, color) => (
                  <option key={name} value={color}>
                    {t(name)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="dugmeler">
            <button type="button" className="ana" onClick={close}>
              {t('Tamam')}
            </button>
            <button
              type="button"
              onClick={() => {
                edit((old) => removeLesson(old, open.no));
                close();
              }}
            >
              {t('Dersi sil')}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function CellDialog({ student, edit, gun, saat, close }: BenProps & { gun: string; saat: number; close: () => void }) {
  const here = at(student, gun, saat);
  const rest = student.dersler.filter((lesson) => !here.some((item) => item.ders === lesson.no));
  const change = (item: Placed, part: Partial<Placed>) =>
    edit((old) => ({ ...old, yerler: old.yerler.map((other) => (other.gun === gun && other.saat === saat && other.ders === item.ders ? { ...other, ...part } : other)) }));
  const text = (item: Placed, key: 'ogretmen' | 'derslik' | 'not', label: string, usual?: string) => (
    <label>
      {label} <Field value={item[key] ?? ''} placeholder={usual} maxLength={80} save={(value) => change(item, { [key]: value })} />
    </label>
  );
  return (
    <Dialog title={t('{0}, {1}. ders', t(gun), saat + 1)} close={close}>
      {here.map((item) => {
        const lesson = student.dersler.find((other) => other.no === item.ders);
        return (
          <div key={item.ders} className="saat-duzeni">
            <label>
              {t('Ders')}{' '}
              <select value={item.ders} onChange={(event) => change(item, { ders: Number(event.target.value) })}>
                {[lesson, ...rest].map(
                  (other) =>
                    other && (
                      <option key={other.no} value={other.no}>
                        {other.ad}
                      </option>
                    ),
                )}
              </select>
            </label>
            {text(item, 'ogretmen', t('Öğretmen'), lesson?.ogretmen)}
            {text(item, 'derslik', t('Derslik'), lesson?.derslik)}
            {text(item, 'not', t('Not'))}
            <div className="dugmeler">
              {saat + 1 < countOf(student, gun) && !at(student, gun, saat + 1).some((other) => other.ders === item.ders) && (
                <button type="button" onClick={() => edit((old) => place(old, { ...item, saat: saat + 1 }))}>
                  {t('Alttaki saate de koy')}
                </button>
              )}
              <button type="button" onClick={() => edit((old) => unplace(old, item))}>
                {t('Boşalt')}
              </button>
            </div>
          </div>
        );
      })}
      {rest.length > 0 && <p>{here.length > 0 ? t('Bir ders daha ekle:') : t('Hangi ders?')}</p>}
      <div className="dugmeler">
        {rest.map((lesson) => (
          <button key={lesson.no} type="button" className="renkli" data-renk={lesson.renk} onClick={() => edit((old) => place(old, { gun, saat, ders: lesson.no }))}>
            {lesson.ad}
          </button>
        ))}
      </div>
      <div className="dugmeler">
        <button type="button" className="ana" onClick={close}>
          {t('Tamam')}
        </button>
      </div>
    </Dialog>
  );
}

function TimeDialog({ student, edit, saat, close }: BenProps & { saat: number; close: () => void }) {
  const [bas, setBas] = useState(() => student.zil[saat]![0]);
  const [bit, setBit] = useState(() => student.zil[saat]![1]);
  const [shift, setShift] = useState(true);
  const [error, setError] = useState('');
  return (
    <Dialog title={t('{0}. dersin saati', saat + 1)} close={close}>
      <form
        className="saat-duzeni"
        onSubmit={(event) => {
          event.preventDefault();
          const [from, to] = [minutes(bas), minutes(bit)];
          if (from === null || to === null) return setError(t('Saati 19:00 gibi yaz.'));
          edit((old) => ({ ...old, zil: setTime(old.zil, saat, from, to, shift) }));
          close();
        }}
      >
        <label>
          {t('Başlangıç')} <input size={6} inputMode="numeric" value={bas} onChange={(event) => setBas(event.target.value)} />
        </label>
        <label>
          {t('Bitiş')} <input size={6} inputMode="numeric" value={bit} onChange={(event) => setBit(event.target.value)} />
        </label>
        <label className="kutu">
          <input type="checkbox" checked={shift} onChange={(event) => setShift(event.target.checked)} />
          {t('Sonraki dersleri kaydır')}
        </label>
        {error && (
          <p className="hata" role="alert">
            {error}
          </p>
        )}
        <div className="dugmeler">
          <button type="submit" className="ana">
            {t('Kaydet')}
          </button>
          {student.zil.length > 1 && (
            <button
              type="button"
              onClick={() => {
                if (!sure(t('{0}. ders saati silinsin mi?', saat + 1), student.yerler.filter((item) => item.saat === saat).length)) return;
                edit((old) => removeRow(old, saat));
                close();
              }}
            >
              {t('Bu satırı sil')}
            </button>
          )}
          <button type="button" onClick={close}>
            {t('Vazgeç')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function LunchDialog({ student, edit, close }: BenProps & { close: () => void }) {
  return (
    <Dialog title={t('Öğle arası')} close={close}>
      <div className="saat-duzeni">
        <label>
          {t('Yeri')}{' '}
          <select value={student.ogle} onChange={(event) => edit((old) => setLunch(old, Number(event.target.value), lunchLength(old)))}>
            {student.zil.slice(1).map((_, hour) => (
              <option key={hour} value={hour + 1}>
                {t('{0}. dersten sonra', hour + 1)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Kaç dakika')}{' '}
          <Field
            size={5}
            inputMode="numeric"
            value={String(lunchLength(student))}
            save={(text) => {
              const value = Number(text);
              if (!Number.isInteger(value) || value < 0 || value > 720) return t('0 ile 720 arasında olmalı');
              edit((old) => setLunch(old, old.ogle, value));
            }}
          />
        </label>
      </div>
      <div className="dugmeler">
        <button type="button" className="ana" onClick={close}>
          {t('Tamam')}
        </button>
        <button
          type="button"
          onClick={() => {
            edit((old) => setLunch(old, 0, 0));
            close();
          }}
        >
          {t('Öğle arasını kaldır')}
        </button>
      </div>
    </Dialog>
  );
}
