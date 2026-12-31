/** Dosyadaki ve çözücüyle konuşulan biçim. */

export interface SchoolClass {
  ad: string;
  kapali?: number[];
}

export interface Teacher {
  ad: string;
  kapali?: number[];
  istemedigi?: number[];
  bosGun?: number;
  gundeEnCok?: number;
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

export interface School {
  gunler: string[];
  saat: number;
  ogle?: number;
  siniflar: SchoolClass[];
  ogretmenler: Teacher[];
  derslikler: Room[];
  dersler: Course[];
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
