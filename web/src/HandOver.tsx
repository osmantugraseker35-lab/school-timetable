import { useEffect, useRef, useState } from 'react';

import { t } from './dil.ts';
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
          {t('Haftada {0} saati olur', member.yuk + hours)}
          {member.yuk + hours > member.sinir && <em>, {t('sınırı {0}', member.sinir)}</em>}
          {member.cakisan > 0 && <em>, {t('{0} saati çakışır', member.cakisan)}</em>}
        </span>
      </button>
    </li>
  );

  return (
    <dialog ref={dialog} className="devret" onClose={close} aria-labelledby="devret-baslik">
      <h2 id="devret-baslik">
        {t('{0}, {1} saat', courseName(course), total)}
      </h2>
      <p>{from ? t('Şu an {0} veriyor. Kime geçsin?', from) : t('Öğretmeni yok. Kim versin?')}</p>
      {total > 1 && (
        <div className="satir">
          <Stepper value={hours} min={1} max={total} label={t('Verilecek saat')} change={setHours} />
          <span>
            {t('saati')}
            {hours < total && `, ${from ? t('kalan {0} saat {1} öğretmeninde kalır', total - hours, from) : t('kalan {0} saat öğretmensiz kalır', total - hours)}`}
          </span>
        </div>
      )}
      {able.length > 0 ? <ul className="adaylar">{able.map(row)}</ul> : <p>{t('Bu dersi veren başka öğretmen yok.')}</p>}
      {rest.length > 0 && (
        <details open={able.length === 0}>
          <summary>{t('Başka branştan öğretmenler')}</summary>
          <ul className="adaylar">{rest.map(row)}</ul>
        </details>
      )}
      <div className="dugmeler">
        {from && (
          <button type="button" onClick={() => give(null)}>
            {t('Öğretmensiz bırak')}
          </button>
        )}
        <button type="button" onClick={close}>
          {t('Vazgeç')}
        </button>
      </div>
    </dialog>
  );
}
