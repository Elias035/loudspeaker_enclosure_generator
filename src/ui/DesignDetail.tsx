import { useState } from 'react';
import type { DimKey, Dims, Project } from '../core/types';
import type { ExactResult } from '../core/solver';
import { internalLitres } from '../core/solver';
import { volumeBreakdown } from '../core/volume';
import { DIM_NAMES, toExt } from '../core/bounds';
import { NumField } from './NumField';
import { BafflePreview } from './BafflePreview';

interface Props {
  project: Project;
  fixed: Partial<Dims>;
  solveFor: DimKey;
  result: ExactResult | null;
  onFixedChange: (fixed: Partial<Dims>, solveFor: DimKey) => void;
  onSave: (name: string) => void;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const DIMS: DimKey[] = ['w', 'h', 'd'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function DesignDetail({ project, fixed, solveFor, result, onFixedChange, onSave }: Props) {
  const [name, setName] = useState('');
  const vb = volumeBreakdown(project);
  const box = result?.box;

  const canSave = !!box && !!result && result.violations.length === 0;
  const save = () => {
    if (!canSave || !box) return;
    onSave(name.trim() || `${r1(box.ext.w)}×${r1(box.ext.h)}×${r1(box.ext.d)}`);
    setName('');
  };

  return (
    <section className="card">
      <div className="row saverow">
        <input
          className="name"
          placeholder="Design name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
        <button
          disabled={!canSave}
          title={result && result.violations.length > 0 ? 'Only feasible designs can be saved' : ''}
          onClick={save}
        >
          Save design
        </button>
      </div>
      <h2>Design</h2>
      <p className="muted small">Fix two external dimensions; the third is solved from the volume.</p>
      <table className="exact">
        <thead>
          <tr>
            <th></th>
            <th className="right">External</th>
            <th className="right">Internal</th>
            <th className="center">Solve for</th>
          </tr>
        </thead>
        <tbody>
          {DIMS.map((dim) => (
            <tr key={dim}>
              <td>{cap(DIM_NAMES[dim])}</td>
              <td className="right">
                {dim === solveFor ? (
                  <b className="solved">{box ? r1(box.ext[dim]) : '—'}</b>
                ) : (
                  <NumField value={fixed[dim]} optional onChange={(v) => onFixedChange({ ...fixed, [dim]: v }, solveFor)} />
                )}
              </td>
              <td className="numcell muted">{box ? r1(box.int[dim]) : '—'}</td>
              <td className="center">
                <input
                  type="radio"
                  name="solveFor"
                  checked={solveFor === dim}
                  onChange={() => onFixedChange({ ...fixed, ...(box ? { [solveFor]: r1(box.ext[solveFor]) } : {}) }, dim)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {result && result.violations.length > 0 && (
        <div className="diagnosis" role="alert">
          <b>constraints violated:</b>
          <ul>
            {result.violations.map((v) => (
              <li key={`${v.dim}${v.kind}`} title={v.reason}>
                {cap(DIM_NAMES[v.dim])}: {r1(toExt(v.dim, v.value, project.material))} {v.kind === 'min' ? '<' : '>'}{' '}
                {r1(toExt(v.dim, v.limit, project.material))} ({v.label})
              </li>
            ))}
          </ul>
        </div>
      )}
      {result && result.violations.length === 0 && <p className="ok">✓ everything fits</p>}

      <details className="collapsible">
        <summary>
          Volume
          <span className="summary-hint">
            {vb.gross.toFixed(2)} L gross · {vb.net.toFixed(2)} L net
          </span>
        </summary>
      <table className="volume">
        <tbody>
          <tr>
            <td>Net (required)</td>
            <td className="numcell">{vb.net.toFixed(2)} L</td>
          </tr>
          {vb.drivers.map((d) => (
            <tr key={d.driverId}>
              <td>
                + {d.name}
                {d.estimated ? <span className="muted"> (estimated)</span> : ''}
              </td>
              <td className="numcell">{d.litres.toFixed(3)} L</td>
            </tr>
          ))}
          <tr>
            <td>+ Bracing allowance</td>
            <td className="numcell">{vb.bracing.toFixed(2)} L</td>
          </tr>
          <tr className="total">
            <td>= Gross internal</td>
            <td className="numcell">{vb.gross.toFixed(2)} L</td>
          </tr>
          {box && (
            <tr>
              <td className="muted">Box internal W×H×D</td>
              <td className="numcell muted">{internalLitres(box.int).toFixed(2)} L</td>
            </tr>
          )}
        </tbody>
      </table>
      </details>

      {box && (
        <>
          <h3>Baffle</h3>
          <BafflePreview project={project} box={box} />
        </>
      )}
    </section>
  );
}
