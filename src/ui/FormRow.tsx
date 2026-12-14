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

/** A small lowercase fold at the end of a section (`▸ diagram`, `▸ details`): folded until the user opens it. */
export function Fold({ label, title, children }: { label: ReactNode; title?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="fold" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary title={title}>{label}</summary>
      {children}
    </details>
  );
}

/** Schematic under a section's fields. */
export const Diagram = ({ children }: { children: ReactNode }) => <Fold label="diagram">{children}</Fold>;

/**
 * Read-only label | value rows (`table.spec`), e.g. what a file sets. Labels split `Main (detail)` like form rows.
 * A row may hold two values (e.g. one input as V and W): each gets its own column, the first a narrow one; single
 * values span both.
 */
export function SpecTable({
  rows,
  className,
}: {
  rows: [string, ReactNode | [ReactNode, ReactNode], string?][];
  className?: string;
}) {
  const split = rows.some(([, val]) => Array.isArray(val));
  return (
    <table className={['spec', className].filter(Boolean).join(' ')}>
      {split && (
        <colgroup>
          <col />
          <col className="sub" />
          <col />
        </colgroup>
      )}
      <tbody>
        {rows.map(([k, val, title]) => (
          <tr key={k} title={title}>
            <td className="muted">
              <LabelText label={k} />
            </td>
            {Array.isArray(val) ? (
              <>
                <td>{val[0]}</td>
                <td>{val[1]}</td>
              </>
            ) : (
              <td colSpan={split ? 2 : undefined}>{val}</td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A chosen file's button: `<file> ▾`, long names cut short with … (the full name leads the tooltip). */
export function FileButton({ file, title, onClick }: { file: string; title: string; onClick: () => void }) {
  return (
    <button className="quiet filebtn" title={`${file}\n\n${title}`} onClick={onClick}>
      <span className="fname">{file}</span> ▾
    </button>
  );
}
