import { t } from './dil.ts';
import { LESSONS } from './mufredatEn.ts';

/** Bir okul türünün haftalık ders çizelgesi. Saatler Talim ve Terbiye Kurulu kararlarındaki gibidir. */
export interface Kind {
  ad: string;
  karar: string;
  /** Sınıf düzeyleri. 0, hazırlık sınıfıdır. */
  duzeyler: number[];
  dersler: [ad: string, saatler: number[]][];
  /** Hangi derslerin seçileceği okula kalan saatler. */
  secmeli: number[];
  toplam: number[];
  /** Karardaki seçmelilerden örnek dağılımlar: alan, düzey, dersler. */
  alanlar?: Record<string, Record<number, [string, number][]>>;
  not?: string;
}

/** Her satır bir ders: adı ve düzey düzey saati. */
function table(text: string): [string, number[]][] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [, ad, hours] = /^\s*(.+?)((?:\s+(?:\d+|-))+)\s*$/.exec(line)!;
      return [ad!, hours!.trim().split(/\s+/).map((cell) => Number(cell) || 0)];
    });
}

const science = (rest: number): [string, number][] => [
  ['Seçmeli Matematik', 6],
  ['Seçmeli Fizik', 4],
  ['Seçmeli Kimya', 4],
  ['Seçmeli Biyoloji', 4],
  ['Seçmeli ders', rest],
];
const mixed = (rest: number): [string, number][] => [
  ['Seçmeli Matematik', 6],
  ['Seçmeli Türk Dili ve Edebiyatı', 5],
  ['Seçmeli Tarih', 4],
  ['Seçmeli Coğrafya', 4],
  ['Seçmeli ders', rest],
];
const verbal: [string, number][] = [
  ['Seçmeli Türk Dili ve Edebiyatı', 5],
  ['Seçmeli Tarih', 4],
  ['Seçmeli Coğrafya', 4],
  ['Psikoloji', 2],
  ['Sosyoloji', 2],
  ['Mantık', 2],
];
const language = (rest: number): [string, number][] => [
  ['Seçmeli İngilizce', 12],
  ['Seçmeli Türk Dili ve Edebiyatı', 5],
  ['Seçmeli ders', rest],
];

export const KINDS: Record<string, Kind> = {
  ilkokul: {
    ad: 'İlkokul',
    karar: '23.09.2026 tarihli, 115 sayılı karar',
    duzeyler: [1, 2, 3, 4],
    dersler: table(`
      Türkçe                                  10 10  8  8
      Matematik                                5  5  5  5
      Hayat Bilgisi                            4  4  3  -
      Fen Bilimleri                            -  -  3  3
      Sosyal Bilgiler                          -  -  -  3
      İngilizce                                -  2  2  2
      Din Kültürü ve Ahlak Bilgisi             -  -  -  2
      Görsel Sanatlar                          1  1  1  1
      Müzik                                    1  1  1  1
      Beden Eğitimi ve Oyun                    5  5  5  2
      Trafik Güvenliği                         -  -  -  1
      İnsan Hakları, Vatandaşlık ve Demokrasi  -  -  -  2
      Serbest Etkinlikler                      4  2  2  -`),
    secmeli: [0, 0, 0, 0],
    toplam: [30, 30, 30, 30],
  },
  ortaokul: {
    ad: 'Ortaokul',
    karar: '23.09.2026 tarihli, 115 sayılı karar',
    duzeyler: [5, 6, 7, 8],
    dersler: table(`
      Türkçe                              6 6 5 5
      Matematik                           5 5 5 5
      Fen Bilimleri                       4 4 4 4
      Sosyal Bilgiler                     3 3 3 -
      T.C. İnkılap Tarihi ve Atatürkçülük - - - 2
      İngilizce                           3 3 4 4
      Din Kültürü ve Ahlak Bilgisi        2 2 2 2
      Görsel Sanatlar                     1 1 1 1
      Müzik                               1 1 1 1
      Beden Eğitimi ve Spor               2 2 2 2
      Teknoloji ve Tasarım                - - 2 2
      Bilişim Teknolojileri ve Yazılım    2 2 - -
      Rehberlik ve Yönlendirme            1 1 1 1`),
    secmeli: [5, 5, 5, 6],
    toplam: [35, 35, 35, 35],
  },
  iho: {
    ad: 'İmam hatip ortaokulu',
    karar: '23.09.2026 tarihli, 117 sayılı karar',
    duzeyler: [5, 6, 7, 8],
    dersler: table(`
      Türkçe                              6 6 5 5
      Matematik                           5 5 5 5
      Fen Bilimleri                       4 4 4 4
      Sosyal Bilgiler                     3 3 3 -
      T.C. İnkılap Tarihi ve Atatürkçülük - - - 2
      İngilizce                           3 3 4 4
      Din Kültürü ve Ahlak Bilgisi        2 2 2 2
      Görsel Sanatlar                     1 1 1 1
      Müzik                               1 1 1 1
      Beden Eğitimi ve Spor               2 1 1 1
      Teknoloji ve Tasarım                - - 1 2
      Bilişim Teknolojileri ve Yazılım    1 1 - -
      Rehberlik ve Yönlendirme            1 1 1 1
      Kur’an-ı Kerim                      2 2 2 2
      Arapça                              2 2 2 2
      Peygamberimizin Hayatı              2 2 2 2
      Temel Dinî Bilgiler                 - 1 1 -`),
    secmeli: [1, 1, 1, 2],
    toplam: [36, 36, 36, 36],
  },
  anadolu: {
    ad: 'Anadolu lisesi',
    karar: '09.05.2025 tarihli, 5 sayılı karar',
    duzeyler: [0, 9, 10, 11, 12],
    dersler: table(`
      Türk Dili ve Edebiyatı               4 5 5 5 5
      Din Kültürü ve Ahlak Bilgisi         - 2 2 2 2
      Tarih                                - 2 2 2 -
      T.C. İnkılap Tarihi ve Atatürkçülük  - - - - 2
      Coğrafya                             - 2 2 - -
      Matematik                            3 6 6 - -
      Fizik                                - 2 2 - -
      Kimya                                - 2 2 - -
      Biyoloji                             - 2 2 - -
      Felsefe                              - - 2 2 -
      İngilizce                           20 4 4 4 4
      İkinci Yabancı Dil                   4 - - - -
      Bilişim Teknolojileri ve Yazılım     4 - - - -
      Beden Eğitimi ve Spor                2 2 2 2 -
      Görsel Sanatlar/Müzik                2 2 2 2 -
      Beden Eğitimi/Görsel Sanatlar/Müzik  - - - - 2
      Sağlık Bilgisi ve Trafik Kültürü     - 1 - - -
      Rehberlik ve Yönlendirme             1 1 1 1 1`),
    secmeli: [0, 7, 6, 20, 24],
    toplam: [40, 40, 40, 40, 40],
    alanlar: {
      Sayısal: { 11: science(2), 12: science(6) },
      'Eşit ağırlık': { 11: mixed(1), 12: mixed(5) },
      Sözel: { 11: [...verbal, ['Seçmeli ders', 1]], 12: [...verbal, ['Çağdaş Türk ve Dünya Tarihi', 2], ['Seçmeli ders', 3]] },
      Dil: { 11: language(3), 12: language(7) },
    },
  },
  fen: {
    ad: 'Fen lisesi',
    karar: '09.05.2025 tarihli, 5 sayılı karar',
    duzeyler: [0, 9, 10, 11, 12],
    dersler: table(`
      Türk Dili ve Edebiyatı               4 5 5 5 5
      Din Kültürü ve Ahlak Bilgisi         - 2 2 2 2
      Tarih                                - 2 2 2 -
      T.C. İnkılap Tarihi ve Atatürkçülük  - - - - 2
      Coğrafya                             - 2 2 - -
      Matematik                            3 6 6 6 6
      Fizik                                - 2 2 4 4
      Kimya                                - 2 2 4 4
      Biyoloji                             - 2 2 4 4
      Felsefe                              - - 2 2 -
      İngilizce                           20 4 4 4 4
      İkinci Yabancı Dil                   4 - - - -
      Bilişim Teknolojileri ve Yazılım     4 2 2 - -
      Beden Eğitimi ve Spor                2 2 2 2 -
      Görsel Sanatlar/Müzik                2 2 2 - -
      Sağlık Bilgisi ve Trafik Kültürü     - 1 - - -
      Rehberlik ve Yönlendirme             1 1 1 1 1`),
    secmeli: [0, 5, 4, 4, 8],
    toplam: [40, 40, 40, 40, 40],
  },
  sosyal: {
    ad: 'Sosyal bilimler lisesi',
    karar: '09.05.2025 tarihli, 5 sayılı karar',
    duzeyler: [0, 9, 10, 11, 12],
    dersler: table(`
      Türk Dili ve Edebiyatı               4 5 5 5 5
      Din Kültürü ve Ahlak Bilgisi         - 2 2 2 2
      Tarih                                - 2 2 2 -
      T.C. İnkılap Tarihi ve Atatürkçülük  - - - - 2
      Türk Kültür ve Medeniyet Tarihi      - - - 2 -
      Çağdaş Türk ve Dünya Tarihi          - - - - 2
      Coğrafya                             - 2 2 4 4
      Matematik                            3 6 6 6 6
      Fizik                                - 2 2 - -
      Kimya                                - 2 2 - -
      Biyoloji                             - 2 2 - -
      Felsefe                              - - 2 2 -
      İngilizce                           20 4 4 2 2
      İkinci Yabancı Dil                   4 - - - -
      Beden Eğitimi/Görsel Sanatlar/Müzik  4 2 2 2 2
      Sağlık Bilgisi ve Trafik Kültürü     - 1 - - -
      Sosyal Bilim Çalışmaları             - - 2 2 2
      Psikoloji                            - - - 2 -
      Sosyoloji                            - - - 2 2
      Sanat Tarihi                         - - - - 2
      Mantık                               - - - 2 -
      Osmanlı Türkçesi                     - 2 2 2 -
      Rehberlik ve Yönlendirme             1 1 1 - 1`),
    secmeli: [4, 7, 4, 3, 8],
    toplam: [40, 40, 40, 40, 40],
  },
  imamhatip: {
    ad: 'Anadolu imam hatip lisesi',
    karar: '23.07.2025 tarihli, 26 sayılı karar',
    duzeyler: [0, 9, 10, 11, 12],
    dersler: table(`
      Türk Dili ve Edebiyatı               3 5 5 5 5
      Tarih                                - 2 2 2 -
      T.C. İnkılap Tarihi ve Atatürkçülük  - - - - 2
      Coğrafya                             - 2 2 - -
      Matematik                            3 6 6 - -
      Fizik                                - 2 2 - -
      Kimya                                - 2 2 - -
      Biyoloji                             - 2 2 - -
      Felsefe                              - - 2 2 -
      Yabancı Dil                         20 5 2 2 2
      İkinci Yabancı Dil                   4 - - - -
      Bilişim Teknolojileri ve Yazılım     3 - - - -
      Beden Eğitimi/Görsel Sanatlar/Müzik  2 2 1 1 -
      Sağlık Bilgisi ve Trafik Kültürü     - 1 - - -
      Arapça                               - 4 3 - -
      Kur’an-ı Kerim                       4 5 4 4 3
      Mesleki Arapça                       - - - 3 2
      Temel Dinî Bilgiler                  - 1 - - -
      Siyer                                - - 2 - -
      Fıkıh                                - - 2 - -
      Tefsir                               - - - 2 -
      Dinler Tarihi                        - - - - 1
      Hadis                                - - 2 - -
      Akaid                                - - - 1 -
      Kelam                                - - - - 2
      Hitabet ve Mesleki Uygulama          - - - 2 -
      İslam Kültür ve Medeniyeti           - - - - 2
      Osmanlı Türkçesi                     - - 1 - -
      Rehberlik ve Yönlendirme             1 1 - - -`),
    secmeli: [0, 0, 0, 16, 21],
    toplam: [40, 40, 40, 40, 40],
  },
  meslek: {
    ad: 'Mesleki ve teknik Anadolu lisesi',
    karar: '07.08.2026 tarihli, 85 sayılı karar',
    duzeyler: [9, 10, 11, 12],
    dersler: table(`
      Türk Dili ve Edebiyatı               5  4 4 4
      Din Kültürü ve Ahlak Bilgisi         2  2 2 2
      Tarih                                2  2 2 -
      T.C. İnkılap Tarihi ve Atatürkçülük  -  - - 2
      Coğrafya                             2  2 - -
      Matematik                            5  5 - -
      Fizik                                2  2 - -
      Kimya                                2  2 - -
      Biyoloji                             2  2 - -
      Felsefe                              -  2 2 -
      Yabancı Dil                          4  2 2 2
      Beden Eğitimi/Görsel Sanatlar/Müzik  2  2 2 -
      Sağlık Bilgisi ve Trafik Kültürü     -  - 1 -
      Mesleki Gelişim Atölyesi             2  - - -
      Alan Dersi A                         4 10 8 -
      Alan Dersi B                         3  3 5 -
      Alan Dersi C                         2  - 4 -
      Rehberlik ve Yönlendirme             -  1 1 -`),
    secmeli: [5, 4, 12, 11],
    toplam: [44, 45, 45, 21],
    not: 'Alan derslerinin saatleri bilişim teknolojileri alanından alındı, kendi alanının ders adlarını ve saatlerini yaz. 12. sınıftaki 24 saatlik işletmede mesleki eğitim programa konmadı: sınıfın işletmede olduğu günleri kapat.',
  },
  spor: {
    ad: 'Spor lisesi',
    karar: '02.09.2026 tarihli, 102 sayılı karar',
    duzeyler: [9, 10, 11, 12],
    dersler: table(`
      Türk Dili ve Edebiyatı               5 5 5 5
      Din Kültürü ve Ahlak Bilgisi         2 2 2 2
      Tarih                                2 2 2 -
      T.C. İnkılap Tarihi ve Atatürkçülük  - - - 2
      Coğrafya                             2 2 - -
      Matematik                            6 6 - -
      Fizik                                2 2 - -
      Kimya                                2 2 - -
      Biyoloji                             2 2 - -
      Felsefe                              - 2 2 -
      İngilizce                            3 3 4 4
      Görsel Sanatlar/Müzik                1 1 1 1
      Sağlık Bilgisi ve Trafik Kültürü     1 - - -
      Temel Spor Eğitimi                   2 - - -
      Spor Anatomisi ve Fizyolojisi        - - 2 -
      Antrenman Bilgisi                    - - - 2
      Antrenörlük Eğitimi                  - - - 1
      Sporcu Sağlığı                       - - 2 -
      Spor Yönetimi ve Organizasyonu       - - - 2
      Spor Psikolojisi ve Sosyolojisi      - - - 2
      Spor ve Beslenme                     1 - - -
      Eğitsel Oyunlar                      - - 2 -
      Genel Jimnastik                      2 - - -
      Ritim Eğitimi ve Halk Dansları       - - 3 -
      Atletizm                             - - 2 2
      Takım Sporları                       4 4 4 4
      Bireysel Sporlar                     - 4 4 4
      Rehberlik ve Yönlendirme             1 1 1 1`),
    secmeli: [2, 2, 4, 8],
    toplam: [40, 40, 40, 40],
  },
  gorsel: {
    ad: 'Güzel sanatlar lisesi, görsel sanatlar',
    karar: '09.05.2025 tarihli, 6 sayılı karar',
    duzeyler: [9, 10, 11, 12],
    dersler: table(`
      Türk Dili ve Edebiyatı               5 5 5 5
      Din Kültürü ve Ahlak Bilgisi         2 2 2 2
      Tarih                                2 2 2 -
      T.C. İnkılap Tarihi ve Atatürkçülük  - - - 2
      Coğrafya                             2 2 - -
      Matematik                            6 6 - -
      Fizik                                2 2 - -
      Kimya                                2 2 - -
      Biyoloji                             2 2 - -
      Felsefe                              - 2 2 -
      İngilizce                            4 4 4 4
      Beden Eğitimi ve Spor/Müzik          1 1 1 1
      Sağlık Bilgisi ve Trafik Kültürü     1 - - -
      Desen                                4 4 4 5
      İki Boyutlu Sanat Atölye             - 4 4 5
      Üç Boyutlu Sanat Atölye              - - 4 -
      İmgesel Resim                        - - 3 5
      Estetik                              - - 2 -
      Temel Sanat Eğitimi                  4 - - -
      Genel Sanat Tarihi                   2 2 - -
      Türk İslam Sanatı Tarihi             - - 2 -
      Sanat Eserlerini İnceleme            - - - 2
      Grafik Tasarım                       - - 4 -
      Geleneksel Türk Sanatları            - 1 - -
      Rehberlik ve Yönlendirme             1 - - 1`),
    secmeli: [3, 2, 4, 11],
    toplam: [43, 43, 43, 43],
  },
  muzik: {
    ad: 'Güzel sanatlar lisesi, müzik',
    karar: '09.05.2025 tarihli, 7 sayılı karar',
    duzeyler: [9, 10, 11, 12],
    dersler: table(`
      Türk Dili ve Edebiyatı               5 5 5 5
      Din Kültürü ve Ahlak Bilgisi         2 2 2 2
      Tarih                                2 2 2 -
      T.C. İnkılap Tarihi ve Atatürkçülük  - - - 2
      Coğrafya                             2 2 - -
      Matematik                            6 6 - -
      Fizik                                2 2 - -
      Kimya                                2 2 - -
      Biyoloji                             2 2 - -
      Felsefe                              - 2 2 -
      İngilizce                            4 4 4 4
      Beden Eğitimi ve Spor/Görsel Sanatlar 1 1 1 1
      Sağlık Bilgisi ve Trafik Kültürü     1 - - -
      Batı Müziği Teori ve Uygulaması      2 2 2 2
      Türk Müziği Teori ve Uygulaması      2 2 2 2
      Çalgı Eğitimi                        4 2 4 4
      Piyano                               2 2 - -
      Bağlama/Kanun/Ut                     - - 2 2
      Koro ve Repertuvar                   - 2 2 2
      Çalgı Toplulukları                   - - 4 4
      Bireysel Ses Eğitimi                 - - - 2
      Türk Dünyası ve Türk İslam Musikisi  - - - 1
      Türk ve Batı Müziği Tarihi           - - 2 -
      Rehberlik ve Yönlendirme             1 1 1 1`),
    secmeli: [3, 2, 8, 9],
    toplam: [43, 43, 43, 43],
  },
  tiyatro: {
    ad: 'Güzel sanatlar lisesi, tiyatro',
    karar: '09.05.2025 tarihli, 6 sayılı karar',
    duzeyler: [9, 10, 11, 12],
    dersler: table(`
      Türk Dili ve Edebiyatı               5 5 5 5
      Din Kültürü ve Ahlak Bilgisi         2 2 2 2
      Tarih                                2 2 2 -
      T.C. İnkılap Tarihi ve Atatürkçülük  - - - 2
      Coğrafya                             2 2 - -
      Matematik                            6 6 - -
      Fizik                                2 2 - -
      Kimya                                2 2 - -
      Biyoloji                             2 2 - -
      Felsefe                              - 2 2 -
      İngilizce                            4 4 4 4
      Beden Eğitimi ve Spor/Müzik          1 1 1 1
      Sağlık Bilgisi ve Trafik Kültürü     1 - - -
      Oyunculuk                            4 4 6 6
      Hareket                              2 2 2 2
      Ses ve Konuşma                       2 2 3 3
      Tiyatro Tarihi                       2 2 - -
      Dramaturji                           - - 2 2
      Oyun Çalışması                       - - 6 6
      Rehberlik ve Yönlendirme             1 1 1 1`),
    secmeli: [3, 2, 7, 9],
    toplam: [43, 43, 43, 43],
  },
};

export const gradeName = (duzey: number) => (duzey === 0 ? t('Hazırlık') : t('{0}. sınıf', duzey));

/** Yeni kurulan listede ders adları seçili dilde gelir. */
const lessonName = (ad: string) => ad.replace(/^(.*?)( \d+)?$/, (_, name: string, no = '') => `${t(name)}${no}`);

/** Adı belli olmayan seçmeli saatler en çok dörder saatlik derslere bölünür. */
function electives(hours: number): [string, number][] {
  if (hours <= 4) return hours > 0 ? [['Seçmeli ders', hours]] : [];
  const parts = Array.from({ length: Math.ceil(hours / 4) }, (_, at) => Math.min(4, hours - at * 4));
  return parts.map((part, at) => [`Seçmeli ders ${at + 1}`, part]);
}

/** Bir düzeyin dersleri ve saatleri. */
export function lessonsOf(tur: string, duzey: number, alan?: string): [string, number][] {
  const kind = KINDS[tur];
  const at = kind?.duzeyler.indexOf(duzey) ?? -1;
  if (!kind || at < 0) return [];
  const common = kind.dersler.flatMap(([ad, hours]): [string, number][] => (hours[at]! > 0 ? [[ad, hours[at]!]] : []));
  const chosen = alan && kind.alanlar?.[alan]?.[duzey];
  const free = chosen ? chosen.flatMap(([ad, hours]) => (ad === 'Seçmeli ders' ? electives(hours) : [[ad, hours] as [string, number]])) : electives(kind.secmeli[at]!);
  return [...common, ...free].map(([ad, hours]) => [lessonName(ad), hours]);
}

const BRANCHES: [RegExp, string][] = [
  [/inkılap/, 'Tarih'],
  [/beden|spor|jimnastik|atletizm|antren|halk oyun|halk dans|eğitsel oyun/, 'Beden Eğitimi'],
  [/türkçe$|okuma becerileri|yazarlık|masal/, 'Türkçe'],
  [/edebiyat|osmanlı türkçesi|metin tahlil|diksiyon/, 'Türk Dili ve Edebiyatı'],
  [/matematik/, 'Matematik'],
  [/fen bilimleri uygulama/, 'Fizik'],
  [/fen bil/, 'Fen Bilimleri'],
  [/fizik|astronomi/, 'Fizik'],
  [/kimya/, 'Kimya'],
  [/biyoloji|sağlık bilgisi/, 'Biyoloji'],
  [/din kültürü/, 'Din Kültürü'],
  [/arapça/, 'Arapça'],
  [/kur.an|siyer|peygamber|dinî bilgi|fıkıh|tefsir|hadis|akaid|kelam|dinler tarihi|hitabet|islam kültür/, 'İHL Meslek Dersleri'],
  [/^görsel/, 'Görsel Sanatlar'],
  [/müzi|musiki|çalgı|piyano|koro|bağlama|ses eğitimi/, 'Müzik'],
  [/oyunculuk|^hareket|tiyatro|dramaturji|ses ve konuşma|oyun çalışması/, 'Tiyatro'],
  [/desen|sanat|resim|grafik|estetik/, 'Görsel Sanatlar'],
  [/tarih/, 'Tarih'],
  [/coğrafya/, 'Coğrafya'],
  [/felsefe|psikoloji|sosyoloji|mantık|sosyal bilim çalış|düşünme/, 'Felsefe'],
  [/sosyal bilgiler/, 'Sosyal Bilgiler'],
  [/ikinci yabancı dil|almanca/, 'Almanca'],
  [/ingilizce|yabancı dil/, 'İngilizce'],
  [/bilişim|yazılım|bilgisayar/, 'Bilişim Teknolojileri'],
  [/teknoloji ve tasarım/, 'Teknoloji ve Tasarım'],
  [/alan dersi|mesleki gelişim/, 'Meslek Dersleri'],
];

const TURKISH = new Map(Object.entries(LESSONS).flatMap(([tr, en]): [string, string][] => (tr === en ? [] : [[en, tr]])));

/** Dersi hangi branşın verdiği. Rehberlik gibi herkesin verebildikleri için `null`. */
export function branchOf(lesson: string, tur?: string): string | null {
  // İngilizce adlı dersin branşı da İngilizcedir. Arayüz hangi dilde olursa olsun aynı çıkar.
  if (/^elective( \d+)?$/i.test(lesson)) return null;
  const turkish = TURKISH.get(lesson);
  if (turkish) {
    const branch = branchOf(turkish, tur);
    return branch === null ? null : (LESSONS[branch] ?? branch);
  }
  const name = lesson.toLocaleLowerCase('tr').replace(/^seçmeli (?!ders)/, '');
  if (/rehberlik|^seçmeli ders/.test(name)) return null;
  if (tur === 'ilkokul' && !/ingilizce|yabancı dil|din kültürü/.test(name)) return 'Sınıf Öğretmenliği';
  if ((tur === 'ortaokul' || tur === 'iho') && name.includes('inkılap')) return 'Sosyal Bilgiler';
  return BRANCHES.find(([pattern]) => pattern.test(name))?.[1] ?? lesson;
}

const SHORT: Record<string, string> = {
  'Türk Dili ve Edebiyatı': 'TDE',
  'T.C. İnkılap Tarihi ve Atatürkçülük': 'İnk',
  'Kur’an-ı Kerim': 'Kur',
  'İkinci Yabancı Dil': '2.Dil',
  'Fen Bilimleri Uygulamaları': 'F.Uy',
  'Matematik Uygulamaları': 'M.Uy',
  'Teknoloji ve Tasarım': 'Tek',
  'Turkish Language and Literature': 'Lit',
  'Turkish Revolution History': 'Rev',
  'Physical Education': 'PE',
  'Second Foreign Language': '2nd',
  'Science Practice': 'Sci.P',
  'Mathematics Practice': 'Mat.P',
  'Human Rights, Citizenship and Democracy': 'Civ',
};

/** `Matematik` → `Mat`, `Seçmeli Fizik` → `S.Fiz` */
export function short(lesson: string): string {
  const spare = /^Elective( \d+)?$/.exec(lesson);
  if (spare) return `El${spare[1]?.trim() ?? ''}`;
  if (lesson.startsWith('Elective ')) return `E.${short(lesson.slice(9))}`;
  const own = lesson.replace(/^Seçmeli (?!ders)/, '');
  const name = /^Seçmeli ders/i.test(own) ? `Seç${/\d+$/.exec(own)?.[0] ?? ''}` : (SHORT[own] ?? own.split(' ')[0]!.slice(0, 3));
  return own === lesson ? name : `S.${name}`;
}

