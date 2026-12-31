interface Props {
  example: () => void;
  open: () => void;
}

/** Daha hiç sınıf yokken görünen ilk ekran. */
export function Welcome({ example, open }: Props) {
  return (
    <section className="karsilama">
      <h2>Okulun haftalık ders programını yap</h2>
      <p>Nereden başlamak istersin?</p>
      <ul>
        <li>
          <a className="dugme ana" href="#okul">
            <b>Kendi okulumu kuracağım</b>
            <span>Okulun türünü ve kaç sınıf olduğunu seçersin, dersler ve saatleri hazır gelir.</span>
          </a>
        </li>
        <li>
          <a className="dugme" href="#dersler">
            <b>Elimde Excel listesi var</b>
            <span>Sınıf, ders, öğretmen ve saat yazan satırları kopyalayıp yapıştırırsın.</span>
          </a>
        </li>
        <li>
          <button type="button" onClick={example}>
            <b>Önce örnek bir okula bakacağım</b>
            <span>12 sınıflı bir lise açılır. İstediğini değiştirip deneyebilirsin.</span>
          </button>
        </li>
        <li>
          <button type="button" onClick={open}>
            <b>Daha önce kaydettiğimi açacağım</b>
            <span>Bu tarayıcıdaki kayıtların ya da bilgisayarındaki dosya.</span>
          </button>
        </li>
      </ul>
    </section>
  );
}
