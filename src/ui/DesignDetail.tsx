import { useState } from 'react';
import type { DimKey, Dims, Project } from '../core/types';
import type { ExactResult } from '../core/solver';
import { internalLitres } from '../core/solver';
import { volumeBreakdown } from '../core/volume';
import { DIM_NAMES } from '../core/bounds';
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

  return (
    <section className="card">
      <h2>Design</h2>
      <p className="muted">
        Fix two external dimensions; the third is solved from the volume. Selecting a feasible combination fills these in.
      </p>
      <table className="exact">
        <thead>
          <tr>
            <th></th>
            <th>Solve for</th>
            <th>External</th>
            <th>Internal</th>
          </tr>
        </thead>
        <tbody>
          {DIMS.map((dim) => (
            <tr key={dim}>
              <td>{cap(DIM_NAMES[dim])}</td>
              <td>
                <input
                  type="radio"
                  name="solveFor"
                  checked={solveFor === dim}
                  onChange={() => onFixedChange({ ...fixed, ...(box ? { [solveFor]: r1(box.ext[solveFor]) } : {}) }, dim)}
                />
              </td>
              <td>
                {dim === solveFor ? (
                  <b className="numcell">{box ? r1(box.ext[dim]) : '—'}</b>
                ) : (
                  <NumField value={fixed[dim]} optional onChange={(v) => onFixedChange({ ...fixed, [dim]: v }, solveFor)} />
                )}
              </td>
              <td className="numcell muted">{box ? r1(box.int[dim]) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {result && result.violations.length > 0 && (
        <div className="diagnosis" role="alert">
          <b>Not feasible:</b>
          <ul>
            {result.violations.map((v) => (
              <li key={`${v.dim}${v.kind}`}>
                {cap(DIM_NAMES[v.dim])} {r1(v.value)} mm internal is {v.kind === 'min' ? 'below' : 'above'} {r1(v.limit)} mm (
                {v.reason})
              </li>
            ))}
          </ul>
        </div>
      )}
      {result && result.violations.length === 0 && <p className="ok">✓ Meets all bounds.</p>}

      <h3>Volume breakdown</h3>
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

      {box && (
        <>
          <h3>Baffle</h3>
          <BafflePreview project={project} box={box} />
          <div className="row">
            <input
              className="name"
              placeholder="Design name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button
              disabled={!result || result.violations.length > 0}
              title={result && result.violations.length > 0 ? 'Only feasible designs can be saved' : ''}
              onClick={() => {
                onSave(name.trim() || `${r1(box.ext.w)}×${r1(box.ext.h)}×${r1(box.ext.d)}`);
                setName('');
              }}
            >
              Save design
            </button>
          </div>
        </>
      )}
    </section>
  );
}
