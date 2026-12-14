import { useEffect, useState, type KeyboardEvent } from 'react';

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
  disabled?: boolean;
}

const show = (v: number | undefined) => (v === undefined ? '' : String(v));

/**
 * Number input that keeps its own text while typing and reports a value only when committed:
 * on blur or Enter. Escape, or invalid text, goes back to the last committed value.
 * Nothing upstream recalculates while the user types.
 */
export function NumField({ value, onChange, optional, step, min, width = 72, title, placeholder, unit, disabled }: Props) {
  const [text, setText] = useState(show(value));

  // A new value from outside (load, reset, another control) replaces the text.
  useEffect(() => setText(show(value)), [value]);

  const parse = (t: string): { ok: boolean; v: number | undefined } => {
    if (t.trim() === '') return { ok: !!optional, v: undefined };
    const n = Number(t);
    return { ok: Number.isFinite(n), v: n };
  };

  const invalid = !parse(text).ok;

  const commit = () => {
    const { ok, v } = parse(text);
    if (!ok) {
      setText(show(value));
      return;
    }
    if (v !== value) onChange(v);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commit();
    else if (e.key === 'Escape') setText(show(value));
  };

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
      disabled={disabled}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={onKeyDown}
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
