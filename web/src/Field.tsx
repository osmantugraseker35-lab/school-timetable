import { type InputHTMLAttributes, useEffect, useState } from 'react';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  value: string;
  /** Yeni değer uygun değilse nedeni. */
  save: (value: string) => string | void;
}

/** Yazarken değil, kutudan çıkınca ya da Enter'da kaydeder. Uygun olmayan değer kutuda kalır, nedeni altında yazar. */
export function Field({ value, save, ...rest }: Props) {
  const [text, setText] = useState(value);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    setText(value);
    setProblem('');
  }, [value]);

  const commit = () => {
    const next = text.trim().replace(/\s+/g, ' ');
    if (next === value) {
      setText(value);
      setProblem('');
    } else {
      setProblem(save(next) || '');
    }
  };
  return (
    <span className="alan">
      <input
        {...rest}
        value={text}
        aria-invalid={problem ? true : undefined}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
          if (event.key === 'Escape') {
            setText(value);
            setProblem('');
          }
        }}
      />
      {problem && <small role="alert">{problem}</small>}
    </span>
  );
}
