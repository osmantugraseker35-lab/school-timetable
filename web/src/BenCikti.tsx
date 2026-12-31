import { useEffect, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';

import { download } from './export.ts';
import { Field } from './Field.tsx';
import type { Student } from './ogrenci.ts';
import type { BenProps } from './Ogrenci.tsx';
import { PrintPictures } from './Print.tsx';

type Shape = 'telefon' | 'kagit';

async function png(student: Student, shape: Shape): Promise<Uint8Array<ArrayBuffer>> {
  // Harflerin çizgileri büyük, ancak resim istenince iner.
  const [{ drawStudent }, { toPng }] = await Promise.all([import('./ogrenciResim.ts'), import('./resim.ts')]);
  const { picture, tints } = drawStudent(student, shape);
  return toPng(picture, tints);
}

const blob = (data: Uint8Array<ArrayBuffer>) => URL.createObjectURL(new Blob([data], { type: 'image/png' }));

export function BenCikti({ student, edit }: BenProps) {
  const [preview, setPreview] = useState('');
  const [printing, setPrinting] = useState<string | null>(null);
  useEffect(() => {
    let url = '';
    let gone = false;
    void png(student, 'telefon').then((data) => {
      if (!gone) setPreview((url = blob(data)));
    });
    return () => {
      gone = true;
      URL.revokeObjectURL(url);
    };
  }, [student]);

  const save = async (shape: Shape) => download(shape === 'telefon' ? 'ders-programim-telefon.png' : 'ders-programim-a4.png', await png(student, shape), 'image/png');
  const yazdir = async () => {
    const url = blob(await png(student, 'kagit'));
    flushSync(() => setPrinting(url));
    await document.querySelector<HTMLImageElement>('.yatay img')!.decode();
    print();
    setPrinting(null);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="cikti-ben">
      <div>
        <h2>Resim olarak al ya da yazdır</h2>
        <label>
          Adın (istersen, resmin üstünde yazar)
          <Field value={student.ad} maxLength={40} save={(ad) => edit((old) => ({ ...old, ad }))} />
        </label>
        <div className="dugmeler">
          <button type="button" className="ana" onClick={() => void save('telefon')}>
            Telefon duvar kâğıdı (PNG)
          </button>
          <button type="button" onClick={() => void save('kagit')}>
            Yatay A4 (PNG)
          </button>
          <button type="button" onClick={() => void yazdir()}>
            Yazdır
          </button>
        </div>
        <p className="soluk">Yazdıkların yalnızca bu cihazda durur, hiçbir yere gönderilmez. Başka cihaza taşımak için “Dosyaya kaydet”.</p>
      </div>
      {preview && <img src={preview} alt="Telefon duvar kâğıdının önizlemesi" />}
      {printing &&
        createPortal(
          <div className="yatay">
            <PrintPictures urls={[printing]} />
          </div>,
          document.body,
        )}
    </section>
  );
}
