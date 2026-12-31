import { useState } from 'react';

import { t } from './dil.ts';
import type { Shelf } from './kayit.ts';
import { gradeName, KINDS } from './mufredat.ts';
import { fromSchool, setGrade } from './ogrenci.ts';
import type { BenProps } from './Ogrenci.tsx';
import type { Doc } from './types.ts';

interface Props extends BenProps {
  shelf: Shelf;
  school: () => Doc;
  /** Az önce açılan okul dosyası. */
  opened: { name: string; doc: Doc } | null;
  done: () => void;
  pick: () => void;
}

/** Sınıf seçimi: dersler ya hazır listeden ya da okulun programından gelir. */
export function BenKurulum({ student, edit, shelf, school, opened, done, pick }: Props) {
  const [tur, setTur] = useState(student.okulTuru in KINDS ? student.okulTuru : 'anadolu');
  const [duzey, setDuzey] = useState(student.duzey);
  const [alan, setAlan] = useState(student.alan);
  const kind = KINDS[tur]!;
  const grade = (student.okulTuru || duzey) && kind.duzeyler.includes(duzey) ? duzey : kind.duzeyler.find((item) => item > 0)!;
  const fields = Object.keys(kind.alanlar ?? {}).filter((key) => kind.alanlar![key]![grade]);
  const filled = student.yerler.length > 0;

  const sources = [
    ...(opened ? [{ name: opened.name, doc: opened.doc }] : []),
    { name: t('Bu cihazdaki okul programı'), doc: school() },
    ...shelf.list().map((item) => ({ name: item.ad, doc: item.doc })),
  ].filter((item) => item.doc.okul.siniflar.length > 0);
  const [source, setSource] = useState('');
  const from = sources.find((item) => item.name === source) ?? sources[0];
  const [chosen, setChosen] = useState('');
  const sinif = from?.doc.okul.siniflar.some((item) => item.ad === chosen) ? chosen : (from?.doc.okul.siniflar[0]?.ad ?? '');
  const finish = () => {
    done();
    location.hash = 'ben-hafta';
  };

  return (
    <section className="karsilama">
      <h2>{t('Sınıfını seç')}</h2>
      <form
        className="secimler"
        onSubmit={(event) => {
          event.preventDefault();
          edit((old) => setGrade(old, tur, grade, fields.includes(alan) ? alan : ''));
          finish();
        }}
      >
        <label>
          {t('Okul türü')}
          <select value={tur} onChange={(event) => setTur(event.target.value)}>
            {Object.entries(KINDS).map(([key, item]) => (
              <option key={key} value={key}>
                {t(item.ad)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Sınıf')}
          <select value={grade} onChange={(event) => setDuzey(Number(event.target.value))}>
            {kind.duzeyler.map((item) => (
              <option key={item} value={item}>
                {gradeName(item)}
              </option>
            ))}
          </select>
        </label>
        {fields.length > 0 && (
          <label>
            {t('Alan')}
            <select value={fields.includes(alan) ? alan : ''} onChange={(event) => setAlan(event.target.value)}>
              <option value="">{t('Bilmiyorum')}</option>
              {fields.map((key) => (
                <option key={key} value={key}>
                  {t(key)}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="submit" className="ana">
          {t('Derslerimi getir')}
        </button>
      </form>
      {filled && <p className="soluk">{t('Haftandaki dersler silinir, okul dışı saatlerin kalır. Yanlış olursa “Geri al”.')}</p>}

      {from && (
        <>
          <h2>{t('Ya da okulun programından al')}</h2>
          <form
            className="secimler"
            onSubmit={(event) => {
              event.preventDefault();
              edit((old) => fromSchool(old, from.doc, sinif));
              finish();
            }}
          >
            {sources.length > 1 && (
              <label>
                {t('Program')}
                <select value={from.name} onChange={(event) => setSource(event.target.value)}>
                  {sources.map((item) => (
                    <option key={item.name}>{item.name}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {t('Sınıfım')}
              <select value={sinif} onChange={(event) => setChosen(event.target.value)}>
                {from.doc.okul.siniflar.map((item) => (
                  <option key={item.ad}>{item.ad}</option>
                ))}
              </select>
            </label>
            <button type="submit" className={opened ? 'ana' : undefined}>
              {t('Programımı al')}
            </button>
          </form>
        </>
      )}

      <p className="satir">
        <button type="button" onClick={pick}>
          {t('Dosyadan aç')}
        </button>
        <span className="soluk">{t('Kendi kaydın ya da okulunun gönderdiği program dosyası.')}</span>
      </p>
      {!student.okulTuru && (
        <p className="satir">
          <button
            type="button"
            onClick={() => {
              edit((old) => ({ ...old, okulTuru: 'diger' }));
              finish();
            }}
          >
            {t('Boş listeyle başla')}
          </button>
          <span className="soluk">{t('Okulun listede yoksa derslerini kendin yazarsın.')}</span>
        </p>
      )}
      {opened && (
        <p>
          <button type="button" onClick={done}>
            {t('Vazgeç')}
          </button>
        </p>
      )}
      <p className="soluk">{t('Yazdıkların yalnızca bu cihazda durur, hiçbir yere gönderilmez.')}</p>
    </section>
  );
}
