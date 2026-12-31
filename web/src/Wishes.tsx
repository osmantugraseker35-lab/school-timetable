import { shortDay, t } from './dil.ts';
import type { Store } from './store.ts';
import type { School, Wish } from './types.ts';

const choices = { '': t('Fark etmez'), sabah: t('Sabah'), ogledenSonra: t('Öğleden sonra'), ilkSonGun: t('Haftanın ilk ve son günü'), kendim: t('Kendim işaretleyeceğim') };

/** Hangi ders günün neresine konsun. */
export function Wishes({ store, school }: { store: Store; school: School }) {
  const names = [...new Set(school.dersler.map((course) => course.ad))];
  const set = (ad: string, wish: Wish | undefined) =>
    store.edit((doc) => {
      const { [ad]: _, ...rest } = doc.okul.tercih ?? {};
      return { ...doc, okul: { ...doc.okul, tercih: wish === undefined ? rest : { ...rest, [ad]: wish } } };
    });
  return (
    <>
      <p className="not">{t('Seçtiğin ders olabildiğince o saatlere konur. Hepsi sığmazsa kalanı başka saate gider, program yine yapılır. Değişiklik, programı yeniden yapınca işler.')}</p>
      <ul className="tercihler">
        {names.map((ad) => {
          const wish = school.tercih?.[ad];
          return (
            <li key={ad}>
              <label>
                <span>{ad}</span>
                <select
                  value={Array.isArray(wish) ? 'kendim' : (wish ?? '')}
                  onChange={({ target: { value } }) => set(ad, value === '' ? undefined : value === 'kendim' ? [] : (value as Exclude<Wish, number[]>))}
                >
                  {Object.entries(choices).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {Array.isArray(wish) && <Hours school={school} ad={ad} except={wish} save={(slots) => set(ad, slots)} />}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Hours({ school, ad, except, save }: { school: School; ad: string; except: number[]; save: (slots: number[]) => void }) {
  return (
    <table className="hafta">
      <caption>{t('Bu dersin konmasını istemediğin saatlere tıkla')}</caption>
      <tbody>
        {school.gunler.map((day, row) => (
          <tr key={day}>
            <th scope="row">{shortDay(day)}</th>
            {Array.from({ length: school.saat }, (_, hour) => {
              const slot = row * school.saat + hour;
              const off = except.includes(slot);
              return (
                <td key={hour}>
                  <button
                    type="button"
                    data-durum={off ? 'istemiyor' : 'bos'}
                    aria-pressed={off}
                    aria-label={t('{0}, {1} {2}. ders: konmasın', ad, t(day), hour + 1)}
                    onClick={() => save(off ? except.filter((other) => other !== slot) : [...except, slot].sort((a, b) => a - b))}
                  >
                    {hour + 1}
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
