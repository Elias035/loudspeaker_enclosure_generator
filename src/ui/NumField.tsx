import { useEffect, useState } from 'react';

interface Props {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  /** Allow clearing the field (value becomes undefined). */
  optional?: boolean;
  step?: number;
  min?: number;
  width?: number;
  title?: string;
  placeholder?: string;
  /** Unit shown after the field, e.g. 'mm'. */
  unit?: string;
}

/** Number input that keeps its own text while typing and only reports valid numbers. */
export function NumField({ value, onChange, optional, step, min, width = 72, title, placeholder, unit }: Props) {
  const [text, setText] = useState(value === undefined ? '' : String(value));

  useEffect(() => {
    const parsed = text.trim() === '' ? undefined : Number(text);
    if (parsed !== value) setText(value === undefined ? '' : String(value));
  }, [value]);

  const invalid = text.trim() === '' ? !optional : !Number.isFinite(Number(text));

  const input = (
    <input
      type="number"
      className={invalid ? 'num invalid' : 'num'}
      style={{ width }}
      value={text}
      step={step}
      min={min}
      title={title}
      placeholder={placeholder}
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        if (t.trim() === '') {
          if (optional) onChange(undefined);
        } else if (Number.isFinite(Number(t))) {
          onChange(Number(t));
        }
      }}
    />
  );
  return unit ? (
    <span className="withunit">
      {input}
      <span className="unit">{unit}</span>
    </span>
  ) : (
    input
  );
}
