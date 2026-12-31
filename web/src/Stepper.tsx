import { Field } from './Field.tsx';

interface Props {
  value: number;
  /** Ekran okuyucuya: neyin sayısı. */
  label: string;
  min?: number;
  max?: number;
  change: (value: number) => string | void;
  /** Düğmeler sayıyı bir artırmaktan başka bir şey yapıyorsa. */
  step?: (by: 1 | -1) => void;
}

/** Yanında − ve + olan sayı. Sayının kendisi de yazılabilir. */
export function Stepper({ value, label, min = 0, max = 99, change, step = (by) => void change(value + by) }: Props) {
  return (
    <span className="adim">
      <button type="button" disabled={value <= min} aria-label={`${label}: azalt`} onClick={() => step(-1)}>
        −
      </button>
      <Field
        inputMode="numeric"
        aria-label={label}
        value={String(value)}
        save={(text) => {
          const next = Number(text);
          if (!Number.isInteger(next) || next < min || next > max) return `${min} ile ${max} arasında olmalı`;
          return change(next);
        }}
      />
      <button type="button" disabled={value >= max} aria-label={`${label}: artır`} onClick={() => step(1)}>
        +
      </button>
    </span>
  );
}
