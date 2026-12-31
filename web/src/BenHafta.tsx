import { type DragEvent, useState } from 'react';

import { Dialog } from './Files.tsx';
import { short } from './mufredat.ts';
import { at, MAX_HOURS, movePlaced, place, type Placed, placedHours, setHours, setSchoolDays, unplace, WEEK } from './ogrenci.ts';
import type { BenProps } from './Ogrenci.tsx';
import { Bells } from './Settings.tsx';
import { Stepper } from './Stepper.tsx';
import { shortDays } from './Week.tsx';
import { fitBells } from './zil.ts';

const DRAG = 'text/x-ders';

/** Ders kutulara dokunarak ya da sürüklenerek yerleşir. Dolu kutuya konan ikinci ders ilkini yerinden oynatmaz. */
export function BenHafta({ student, edit }: BenProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const [cell, setCell] = useState<{ gun: string; saat: number } | null>(null);
  const lessons = new Map(student.dersler.map((lesson) => [lesson.no, lesson]));
  const selected = picked === null ? undefined : lessons.get(picked);

  const tap = (gun: string, saat: number) => {
    if (!selected) return setCell({ gun, saat });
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

  return (
    <>
      <p role="status" className="yonerge">
        {selected
          ? `${selected.ad} seçili. Koyacağın kutulara dokun, dolu kutuya tekrar dokunursan silinir.`
          : student.dersler.length > 0
            ? 'Aşağıdan bir ders seç, sonra kutulara dokun.'
            : 'Önce “Derslerim” bölümünden ders ekle.'}
      </p>
      <ul className="palet" aria-label="Derslerim">
        {student.dersler.map((lesson) => {
          const count = placedHours(student, lesson.no);
          return (
            <li key={lesson.no}>
              <button
                type="button"
                draggable
                data-renk={lesson.renk}
                aria-pressed={picked === lesson.no}
                onDragStart={(event) => drag(event, { ders: lesson.no })}
                onClick={() => setPicked(picked === lesson.no ? null : lesson.no)}
              >
                <b>{lesson.ad}</b>
                <span className={count > lesson.saat ? 'hata' : undefined}>
                  {count}/{lesson.saat}
                  <span className="gizli"> saat yerleşti</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {selected && (
        <p className="secim-bitir">
          <button type="button" onClick={() => setPicked(null)}>
            Seçimi bırak
          </button>
        </p>
      )}
      <div className="haftalik-kap">
        <table className="haftalik">
          <caption className="gizli">Okul haftam</caption>
          <thead>
            <tr>
              <td />
              {student.gunler.map((gun) => (
                <th key={gun} scope="col">
                  <span className="uzun">{gun}</span>
                  <abbr className="kisa" title={gun}>
                    {shortDays[gun] ?? gun.slice(0, 3)}
                  </abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {student.zil.map(([bas, bit], saat) => (
              <tr key={saat} className={saat === student.ogle && saat > 0 ? 'ogle' : undefined}>
                <th scope="row">
                  {saat + 1}
                  <time title={`${bas}-${bit}`}>{bas}</time>
                </th>
                {student.gunler.map((gun) => {
                  const here = at(student, gun, saat).flatMap((item) => lessons.get(item.ders) ?? []);
                  const names = here.map((lesson) => lesson.ad).join(' ve ');
                  return (
                    <td key={gun}>
                      <button
                        type="button"
                        aria-label={`${gun} ${saat + 1}. ders: ${names || 'boş'}`}
                        data-renk={here[0]?.renk}
                        data-bozuk={here.length > 1 ? true : undefined}
                        draggable={here.length === 1}
                        onDragStart={(event) => drag(event, { gun, saat, ders: here[0]!.no })}
                        onDragOver={(event) => event.dataTransfer.types.includes(DRAG) && event.preventDefault()}
                        onDrop={(event) => drop(event, gun, saat)}
                        onClick={() => tap(gun, saat)}
                      >
                        {here.map((lesson) => (
                          <b key={lesson.no}>
                            <span className="uzun">{lesson.ad}</span>
                            <span className="kisa">{short(lesson.ad)}</span>
                          </b>
                        ))}
                        {here.length === 1 && here[0]!.derslik && <span>{here[0]!.derslik}</span>}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="bolum">
        <summary>Günün saatlerini değiştir</summary>
        <div className="satir">
          <span>Günde ders sayısı</span>
          <Stepper
            label="Günde ders sayısı"
            value={student.zil.length}
            min={1}
            max={MAX_HOURS}
            change={(saat) =>
              edit((old) => {
                const ogle = old.ogle < saat ? old.ogle : 0;
                return setHours(old, saat, fitBells(old.zil, ogle, saat, ogle), ogle);
              })
            }
          />
          <label>
            Öğle arası{' '}
            <select
              value={student.ogle}
              onChange={(event) => {
                const ogle = Number(event.target.value);
                edit((old) => ({ ...old, ogle, zil: fitBells(old.zil, old.ogle, old.zil.length, ogle) }));
              }}
            >
              <option value={0}>Yok</option>
              {student.zil.slice(1).map((_, hour) => (
                <option key={hour} value={hour + 1}>
                  {hour + 1}. dersten sonra
                </option>
              ))}
            </select>
          </label>
          <label className="kutu">
            <input
              type="checkbox"
              checked={student.gunler.includes('Cumartesi')}
              onChange={(event) => {
                const on = event.target.checked;
                edit((old) => setSchoolDays(old, on ? [...old.gunler, WEEK[5]!] : old.gunler.filter((gun) => gun !== 'Cumartesi')));
              }}
            />
            Cumartesi de okul var
          </label>
        </div>
        <Bells required school={{ zil: student.zil, saat: student.zil.length, ogle: student.ogle || undefined }} save={(zil) => zil && edit((old) => ({ ...old, zil }))} />
      </details>

      {cell && (
        <Dialog title={`${cell.gun}, ${cell.saat + 1}. ders`} close={() => setCell(null)}>
          <ul className="kayit-listesi">
            {at(student, cell.gun, cell.saat).map((item) => (
              <li key={item.ders}>
                <b>{lessons.get(item.ders)?.ad}</b>
                <button type="button" onClick={() => edit((old) => unplace(old, item))}>
                  Kaldır
                </button>
              </li>
            ))}
          </ul>
          <p>{at(student, cell.gun, cell.saat).length > 0 ? 'Bir ders daha ekle:' : 'Hangi ders?'}</p>
          <div className="dugmeler">
            {student.dersler
              .filter((lesson) => !at(student, cell.gun, cell.saat).some((item) => item.ders === lesson.no))
              .map((lesson) => (
                <button
                  key={lesson.no}
                  type="button"
                  className="renkli"
                  data-renk={lesson.renk}
                  onClick={() => {
                    edit((old) => place(old, { ...cell, ders: lesson.no }));
                    setCell(null);
                  }}
                >
                  {lesson.ad}
                </button>
              ))}
          </div>
          <div className="dugmeler">
            <button type="button" onClick={() => setCell(null)}>
              Kapat
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
