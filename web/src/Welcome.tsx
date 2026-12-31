const uiEnglish = typeof document !== 'undefined' && document.documentElement.lang === 'en';
interface Props {
  example: () => void;
  open: () => void;
}

/** Daha hiç sınıf yokken görünen ilk ekran. */
export function Welcome({ example, open }: Props) {
  return (
    <section className="karsilama">
      <h2>{uiEnglish ? "Build your weekly school timetable" : "Okulun haftalık ders programını yap"}</h2>
      <p>{uiEnglish ? "How would you like to start?" : "Nereden başlamak istersin?"}</p>
      <ul>
        <li>
          <a className="dugme ana" href="#okul">
            <b>{uiEnglish ? "Set up my school" : "Kendi okulumu kuracağım"}</b>
            <span>{uiEnglish ? "Choose a school type and class count. Subjects and teaching hours are filled in for you." : "Okulun türünü ve kaç sınıf olduğunu seçersin, dersler ve saatleri hazır gelir."}</span>
          </a>
        </li>
        <li>
          <a className="dugme" href="#dersler">
            <b>{uiEnglish ? "Import from Excel" : "Elimde Excel listesi var"}</b>
            <span>{uiEnglish ? "Paste rows containing the class, subject, teacher and teaching hours." : "Sınıf, ders, öğretmen ve saat yazan satırları kopyalayıp yapıştırırsın."}</span>
          </a>
        </li>
        <li>
          <button type="button" onClick={example}>
            <b>{uiEnglish ? "Explore a sample school" : "Önce örnek bir okula bakacağım"}</b>
            <span>{uiEnglish ? "Try editing a high school timetable with 12 classes." : "12 sınıflı bir lise açılır. İstediğini değiştirip deneyebilirsin."}</span>
          </button>
        </li>
        <li>
          <button type="button" onClick={open}>
            <b>{uiEnglish ? "Open a saved timetable" : "Daha önce kaydettiğimi açacağım"}</b>
            <span>{uiEnglish ? "Choose a timetable from this browser or your computer." : "Bu tarayıcıdaki kayıtların ya da bilgisayarındaki dosya."}</span>
          </button>
        </li>
      </ul>
    </section>
  );
}
