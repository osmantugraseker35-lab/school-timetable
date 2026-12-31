import { useState } from 'react';

import type { List } from './cikti.ts';
import { slotName } from './edit.ts';
import type { Doc } from './types.ts';
import { type Absence, candidates, fillCovers, openLessons } from './yerine.ts';

const KEY = 'cizelge-gelmeyen';

function remembered({ okul }: Doc): Absence {
  try {
    const { gun, yok, yerine } = JSON.parse(localStorage.getItem(KEY)!) as Absence;
    const known = yok.filter((ad) => okul.ogretmenler.some((teacher) => teacher.ad === ad));
    if (gun < okul.gunler.length) return { gun, yok: known, yerine };
  } catch {
    // İlk açılış ya da depolama kapalı.
  }
  const names = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  return { gun: Math.max(0, okul.gunler.indexOf(names[new Date().getDay()]!)), yok: [], yerine: {} };
}

interface Props {
  doc: Doc;
  save: (list: List) => void;
  print: (list: List) => void;
}

/** O gün gelmeyen öğretmenlerin derslerine kim girecek. */
export function Cover({ doc, save, print }: Props) {
  const { okul: school } = doc;
  const [stored, setStored] = useState(() => remembered(doc));
  const change = (next: Absence) => {
    const filled = fillCovers(doc, next);
    setStored(filled);
    try {
      localStorage.setItem(KEY, JSON.stringify(filled));
    } catch {
      // Saklanamazsa liste sekme değişince sıfırlanır.
    }
  };

  if (doc.program.length === 0) {
    return (
      <section className="bos">
        <h2>Önce programı yap</h2>
        <p>Bir öğretmen gelmediğinde hangi derslerin boş kaldığı ve o saatte kimin boş olduğu programdan bulunur.</p>
        <a className="dugme ana" href="#program">
          Programa git
        </a>
      </section>
    );
  }

  const absence = fillCovers(doc, stored);
  const lessons = openLessons(doc, absence);
  const day = school.gunler[absence.gun]!;
  const hours = (yer: number, boy: number) => {
    const first = yer % school.saat;
    const text = boy > 1 ? `${first + 1}-${first + boy}. ders` : `${first + 1}. ders`;
    const bell = school.zil && `${school.zil[first]?.[0]}–${school.zil[first + boy - 1]?.[1]}`;
    return [text, bell ?? ''];
  };
  const list = (): List => ({
    okul: school.ad,
    baslik: 'Boş derslere girecek öğretmenler',
    alt: `${day}. Gelmeyen: ${absence.yok.join(', ')}`,
    basliklar: ['Saat', 'Sınıf', 'Ders', 'Girecek öğretmen'],
    enler: [3, 2, 4, 5],
    satirlar: lessons.map((lesson) => {
      const course = school.dersler[lesson.ders]!;
      return [hours(lesson.yer, lesson.boy).filter(Boolean).join('\n'), course.siniflar.join(' + '), course.ad, absence.yerine[lesson.key] || 'Boş'];
    }),
  });
  const left = school.ogretmenler.filter((teacher) => !absence.yok.includes(teacher.ad));

  return (
    <section className="yerine">
      <h2>Bugün gelmeyen öğretmen var mı?</h2>
      <p>Günü ve gelmeyeni seç. Boş kalan dersler ve o saatte boş olan öğretmenler çıkar.</p>
      <div className="satir">
        <label>
          Gün{' '}
          <select value={absence.gun} onChange={(event) => change({ ...absence, gun: Number(event.target.value), yerine: {} })}>
            {school.gunler.map((name, at) => (
              <option key={name} value={at}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Gelmeyen{' '}
          <select value="" onChange={(event) => event.target.value && change({ ...absence, yok: [...absence.yok, event.target.value] })}>
            <option value="">Öğretmen seç</option>
            {left.map((teacher) => (
              <option key={teacher.ad}>{teacher.ad}</option>
            ))}
          </select>
        </label>
      </div>
      {absence.yok.length > 0 && (
        <ul className="gelmeyenler">
          {absence.yok.map((ad) => (
            <li key={ad}>
              {ad}
              <button type="button" aria-label={`${ad} geldi`} onClick={() => change({ ...absence, yok: absence.yok.filter((name) => name !== ad) })}>
                Geldi
              </button>
            </li>
          ))}
        </ul>
      )}
      {absence.yok.length > 0 && lessons.length === 0 && <p>{day} günü boş kalan ders yok.</p>}
      {lessons.length > 0 && (
        <>
          <div className="tablo-kap">
            <table className="tablo ders-tablosu">
              <thead>
                <tr>
                  <th scope="col">Saat</th>
                  <th scope="col">Sınıf</th>
                  <th scope="col">Ders</th>
                  <th scope="col">Kim girsin</th>
                </tr>
              </thead>
              <tbody>
                {lessons.map((lesson) => {
                  const course = school.dersler[lesson.ders]!;
                  const free = candidates(doc, absence, lesson);
                  const [text, bell] = hours(lesson.yer, lesson.boy);
                  return (
                    <tr key={lesson.key}>
                      <td data-ad="Saat">
                        <span>
                          {text} <span className="soluk">{bell}</span>
                        </span>
                      </td>
                      <td data-ad="Sınıf">{course.siniflar.join(' + ')}</td>
                      <td data-ad="Ders">
                        <span>
                          {course.ad}
                          <br />
                          <span className="soluk">{lesson.yok.join(', ')}</span>
                        </span>
                      </td>
                      <td data-ad="Kim girsin">
                        <select
                          aria-label={`${slotName(school, lesson.yer)}, ${course.siniflar.join(' + ')}: kim girsin`}
                          value={absence.yerine[lesson.key]}
                          onChange={(event) => change({ ...absence, yerine: { ...absence.yerine, [lesson.key]: event.target.value } })}
                        >
                          <option value="">Boş kalsın</option>
                          {free.map((item) => (
                            <option key={item.ad} value={item.ad}>
                              {item.ad} ({item.nedenler.join(', ')})
                            </option>
                          ))}
                        </select>
                        {free.length === 0 && <p className="hata">O saatte boş öğretmen yok.</p>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="dugmeler">
            <button type="button" className="ana" onClick={() => save(list())}>
              PNG indir
            </button>
            <button type="button" onClick={() => print(list())}>
              Yazdır
            </button>
          </div>
        </>
      )}
    </section>
  );
}
