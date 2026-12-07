import { useState, type ReactNode } from 'react';
import { LabelText, type HotProps } from './Diagrams';

interface RowProps {
  label: string;
  children: ReactNode;
  unit?: ReactNode;
  /** Id of the dimension this field sets in a diagram; links field and dimension highlighting. */
  dim?: string;
  hot?: HotProps;
  /** Shown dimmed: the value only acts as a minimum with the current settings. */
  inactive?: boolean;
}

/** One form row: label | value | unit. All rows share the same columns so values line up. */
export function Row({ label, children, unit, dim, hot, inactive }: RowProps) {
  const link =
    dim && hot
      ? {
          onMouseEnter: () => hot.onHot(dim),
          onMouseLeave: () => hot.onHot(null),
          onFocus: () => hot.onHot(dim),
          onBlur: () => hot.onHot(null),
        }
      : {};
  return (
    <>
      <label className={[dim && hot?.hot === dim ? 'hot' : '', inactive ? 'inactive' : ''].join(' ').trim() || undefined} {...link}>
        <LabelText label={label} />
      </label>
      <span className="val" {...link}>
        {children}
      </span>
      <span className="unit">{unit}</span>
    </>
  );
}

/** Schematic under a section's fields: open the first time its section is opened, then folds as the user leaves it. */
export function Diagram({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <details className="diagram" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>diagram</summary>
      {children}
    </details>
  );
}
