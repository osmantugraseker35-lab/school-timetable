import { useEffect, useRef, useState } from 'react';

import { courseHours, courseName } from './edit.ts';
import { branches, handOver, type Member, staff, teaches } from './share.ts';
import { Stepper } from './Stepper.tsx';
import type { Store } from './store.ts';
import type { Doc } from './types.ts';
import { clashes } from './uyari.ts';

interface Props {
  store: Store;
  doc: Doc;
  id: number;
  /** Dersi bırakan öğretmen. Dersin öğretmeni yoksa `null`. */
  from: string | null;
  close: () => void;
}

/** Dersi ya da bir kısmını başka öğretmene verir. Yanlarında haftalık saatlerinin ne olacağı yazar. */
export function HandOver({ store, doc, id, from, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const course = doc.okul.dersler[id]!;
  const total = courseHours(course);
  const [hours, setHours] = useState(total);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const branch = branches(doc.okul)(course);
  const others = staff(doc.okul)
    .filter((member) => !course.ogretmenler.includes(member.ad))
    .map((member) => ({ ...member, cakisan: clashes(handOver(doc, id, from, member.ad, hours), member.ad) - clashes(doc, member.ad) }))
    .sort((a, b) => Number(a.yuk + hours > a.sinir) - Number(b.yuk + hours > b.sinir) || a.cakisan - b.cakisan || a.yuk - b.yuk);
  const able = others.filter((member) => teaches(member, branch, course.ad));
  const rest = others.filter((member) => !able.includes(member));

  const give = (to: string | null) => {
    store.edit((old) => handOver(old, id, from, to, hours));
    close();
  };
  const row = (member: Member & { cakisan: number }) => (
    <li key={member.ad}>
      <button type="button" onClick={() => give(member.ad)}>
        <b>{member.ad}</b>
        <span>
          Haftada {member.yuk + hours} saati olur
          {member.yuk + hours > member.sinir && <em>, sınırı {member.sinir}</em>}
          {member.cakisan > 0 && <em>, {member.cakisan} saati çakışır</em>}
        </span>
      </button>
    </li>
  );

  return (
    <dialog ref={dialog} className="devret" onClose={close} aria-labelledby="devret-baslik">
      <h2 id="devret-baslik">
        {courseName(course)}, {total} saat
      </h2>
      <p>{from ? `Şu an ${from} veriyor. Kime geçsin?` : 'Öğretmeni yok. Kim versin?'}</p>
      {total > 1 && (
        <div className="satir">
          <Stepper value={hours} min={1} max={total} label="Verilecek saat" change={setHours} />
          <span>saati{hours < total && `, kalan ${total - hours} saat ${from ? `${from} öğretmeninde` : 'öğretmensiz'} kalır`}</span>
        </div>
      )}
      {able.length > 0 ? <ul className="adaylar">{able.map(row)}</ul> : <p>Bu dersi veren başka öğretmen yok.</p>}
      {rest.length > 0 && (
        <details open={able.length === 0}>
          <summary>Başka branştan öğretmenler</summary>
          <ul className="adaylar">{rest.map(row)}</ul>
        </details>
      )}
      <div className="dugmeler">
        {from && (
          <button type="button" onClick={() => give(null)}>
            Öğretmensiz bırak
          </button>
        )}
        <button type="button" onClick={close}>
          Vazgeç
        </button>
      </div>
    </dialog>
  );
}
