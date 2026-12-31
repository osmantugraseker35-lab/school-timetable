import { t } from './dil.ts';

interface Props {
  example: () => void;
  open: () => void;
}

/** Daha hiç sınıf yokken görünen ilk ekran. */
export function Welcome({ example, open }: Props) {
  return (
    <section className="karsilama">
      <h2>{t('Okulun haftalık ders programını yap')}</h2>
      <p>{t('Nereden başlamak istersin?')}</p>
      <ul>
        <li>
          <a className="dugme ana" href="#okul">
            <b>{t('Kendi okulumu kuracağım')}</b>
            <span>{t('Okulun türünü ve kaç sınıf olduğunu seçersin, dersler ve saatleri hazır gelir.')}</span>
          </a>
        </li>
        <li>
          <a className="dugme" href="#dersler">
            <b>{t('Elimde Excel listesi var')}</b>
            <span>{t('Sınıf, ders, öğretmen ve saat yazan satırları kopyalayıp yapıştırırsın.')}</span>
          </a>
        </li>
        <li>
          <a className="dugme" href="#siniflar">
            <b>{t('Boş listeyle başla')}</b>
            <span>{t('Sınıfları, dersleri ve öğretmenleri kendin eklersin.')}</span>
          </a>
        </li>
        <li>
          <button type="button" onClick={example}>
            <b>{t('Önce örnek bir okula bakacağım')}</b>
            <span>{t('12 sınıflı bir lise açılır. İstediğini değiştirip deneyebilirsin.')}</span>
          </button>
        </li>
        <li>
          <button type="button" onClick={open}>
            <b>{t('Daha önce kaydettiğimi açacağım')}</b>
            <span>{t('Bu tarayıcıdaki kayıtların ya da bilgisayarındaki dosya.')}</span>
          </button>
        </li>
      </ul>
    </section>
  );
}
