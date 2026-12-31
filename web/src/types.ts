/** Dosyadaki ve çözücüyle konuşulan biçim. */

export interface SchoolClass {
  ad: string;
  kapali?: number[];
  /** Ders saatlerinin alındığı okul türü, `KINDS` içindeki adıyla. */
  tur?: string;
}

export interface Teacher {
  ad: string;
  kapali?: number[];
  istemedigi?: number[];
  bosGun?: number;
  gundeEnCok?: number;
  haftadaEnCok?: number;
  /** Verebildiği branşlar ya da dersler. Yazılmadıysa şu an girdiği derslerden anlaşılır. */
  verebildigi?: string[];
  /** Nöbet yazılmaz. */
  nobetsiz?: boolean;
}

/** Bir dersin başlama ve bitme saati: `['08:30', '09:10']` */
export type Bell = [string, string];

export interface Duty {
  yer: string;
  /** Aynı anda kaç nöbetçi durur. */
  kisi: number;
  /** Gün gün nöbetçilerin adı. */
  gunler: string[][];
}

export interface Room {
  ad: string;
  adet: number;
}

export interface Course {
  ad: string;
  siniflar: string[];
  ogretmenler: string[];
  derslik?: string;
  dagilim: number[];
}

/** Dersin mümkünse konacağı yer, ya da konmayacağı saatler. */
export type Wish = 'sabah' | 'ogledenSonra' | 'ilkSonGun' | number[];

export interface School {
  /** Okulun ve müdürün adı yalnızca çıktılarda yazar. */
  ad?: string;
  mudur?: string;
  gunler: string[];
  saat: number;
  ogle?: number;
  zil?: Bell[];
  nobet?: Duty[];
  siniflar: SchoolClass[];
  ogretmenler: Teacher[];
  derslikler: Room[];
  dersler: Course[];
  /** Ders adına göre. */
  tercih?: Record<string, Wish>;
}

/** Bir bloğun haftadaki yeri. `yer`, `gün * günlük saat + saat`tir. */
export interface Block {
  ders: number;
  yer: number;
  boy: number;
  kilitli?: boolean;
}

export interface Doc {
  okul: School;
  program: Block[];
}

export interface Faults {
  pencere: number;
  tekDers: number;
  istenmeyen: number;
  dersYeri: number;
  tasinan: number;
}

export interface Line {
  tur: string;
  no: number;
  metin: string;
}

export interface Violation extends Line {
  yer: number | null;
}

export interface Place {
  yer: number;
  engeller: Violation[];
}

export interface Reason {
  baslik: string | null;
  kurallar: Line[];
  tam: boolean;
}

export type SearchState = 'araniyor' | 'iyilesiyor' | 'bitti' | 'yok';

export interface Step {
  durum: SearchState;
  program?: Block[];
  kusurlar?: Faults;
}
