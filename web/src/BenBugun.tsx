import { useEffect, useState } from 'react';

import { t } from './dil.ts';
import { bag, dayOf, nowAndNext, range, type Student, today } from './ogrenci.ts';

export function BenBugun({ student }: { student: Student }) {
  const [time, setTime] = useState(() => today());
  useEffect(() => {
    const timer = setInterval(() => setTime(today()), 20_000);
    return () => clearInterval(timer);
  }, []);
  const entries = dayOf(student, time.gun);
  const { simdi, siradaki } = nowAndNext(entries, time.dakika);
  const tomorrow = bag(student, time.gun);

  return (
    <div className="bugun">
      <section>
        <h2>{t('Bugün, {0}', t(time.gun))}</h2>
        {entries.length > 0 && (
          <dl className="simdi">
            <dt>{t('Şimdi')}</dt>
            <dd>{simdi.length > 0 ? simdi.map((entry) => `${entry.ad} (${range(entry.bas, entry.bit)})`).join(', ') : t('Boşsun')}</dd>
            <dt>{t('Sıradaki')}</dt>
            <dd>{siradaki ? `${siradaki.ad} (${range(siradaki.bas, siradaki.bit)})` : t('Bugünlük bitti')}</dd>
          </dl>
        )}
        {entries.length === 0 ? (
          <p>{t('Bugün için yazılmış bir şey yok.')}</p>
        ) : (
          <ol className="akis">
            {entries.map((entry, at) => (
              <li key={at} aria-current={simdi.includes(entry) ? 'time' : undefined} data-gecti={entry.bit <= time.dakika ? true : undefined}>
                <time>{range(entry.bas, entry.bit)}</time>
                <b>{entry.ad}</b>
                <span>{entry.alt}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {tomorrow && (
        <section>
          <h2>{t('{0} için çantana koy', t(tomorrow.gun))}</h2>
          <ul className="canta">
            {tomorrow.dersler.map((name) => (
              <li key={name}>
                <label className="kutu">
                  <input type="checkbox" />
                  {name}
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
