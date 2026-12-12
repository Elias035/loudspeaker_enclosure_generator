import type { Project } from '../core/types';
import type { ExactResult } from '../core/solver';
import { DIM_NAMES, toExt } from '../core/bounds';

interface Props {
  project: Project;
  /** The selected design. */
  result: ExactResult | null;
  /** Why no design fits at all (the search's diagnosis). */
  diagnosis: string[];
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/**
 * The one status of the design, at the top of the Constraints card: why nothing fits (the search), else what the
 * selected design violates, else ✓.
 */
export function DesignStatus({ project, result, diagnosis }: Props) {
  const problems = result ? result.violations.length + result.ventIssues.length : 0;
  if (diagnosis.length === 0 && problems === 0) return result ? <p className="ok">✓ everything fits</p> : null;
  return (
    <div className="diagnosis" role="alert">
      <b>{diagnosis.length > 0 ? 'Nothing fits.' : 'constraints violated:'}</b>
      <ul>
        {diagnosis.length > 0
          ? diagnosis.map((d) => <li key={d}>{d}</li>)
          : result && (
              <>
                {result.violations.map((v) => (
                  <li key={`${v.dim}${v.kind}`} title={v.reason}>
                    {cap(DIM_NAMES[v.dim])}: {r1(toExt(v.dim, v.value, project.material))} {v.kind === 'min' ? '<' : '>'}{' '}
                    {r1(toExt(v.dim, v.limit, project.material))} ({v.label})
                  </li>
                ))}
                {result.ventIssues.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </>
            )}
      </ul>
    </div>
  );
}
