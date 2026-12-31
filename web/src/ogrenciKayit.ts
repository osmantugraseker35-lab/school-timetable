/** Öğrenci programını bu cihazda saklar, geri al ve yinele tutar. */
import { t } from './dil.ts';
import { emptyStudent, readStudent, type Student } from './ogrenci.ts';

const KEY = 'cizelge-ogrenci';

type Box = Pick<Storage, 'getItem' | 'setItem'>;

export interface StudentState {
  student: Student;
  canUndo: boolean;
  canRedo: boolean;
  /** Kayıt yazılamadıysa ya da okunamadıysa söylenecek. */
  problem: string;
}

export class StudentStore {
  #box: Box | null;
  #state: StudentState;
  #past: Student[] = [];
  #future: Student[] = [];
  #listeners = new Set<() => void>();

  constructor(box: Box | null) {
    this.#box = box;
    let student = emptyStudent;
    let problem = '';
    let text: string | null = null;
    try {
      text = box?.getItem(KEY) ?? null;
      if (text) student = readStudent(text) ?? emptyStudent;
    } catch {
      problem = t('Eski kaydın okunamadı. Bir kopyası ayrıca saklandı.');
      if (text) this.#write(`${KEY}-yedek`, text);
    }
    this.#state = { student, canUndo: false, canRedo: false, problem };
  }

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  get = () => this.#state;

  #write(key: string, text: string): boolean {
    try {
      this.#box!.setItem(key, text);
      return true;
    } catch {
      return false;
    }
  }

  #set(student: Student): void {
    const saved = this.#write(KEY, JSON.stringify(student));
    const problem = saved ? '' : t('Tarayıcı kaydetmeye izin vermiyor. Kapatmadan önce “Dosyaya kaydet” ile sakla.');
    this.#state = { student, canUndo: this.#past.length > 0, canRedo: this.#future.length > 0, problem };
    for (const listener of this.#listeners) listener();
  }

  edit(change: (student: Student) => Student): void {
    const { student } = this.#state;
    const next = change(student);
    if (next === student) return;
    this.#past = [...this.#past.slice(-99), student];
    this.#future = [];
    this.#set(next);
  }

  undo(): void {
    const student = this.#past.pop();
    if (!student) return;
    this.#future.push(this.#state.student);
    this.#set(student);
  }

  redo(): void {
    const student = this.#future.pop();
    if (!student) return;
    this.#past.push(this.#state.student);
    this.#set(student);
  }
}
