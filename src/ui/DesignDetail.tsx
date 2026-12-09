import { useState } from 'react';
import type { DimKey, Dims, Project } from '../core/types';
import type { ExactResult } from '../core/solver';
import { internalLitres } from '../core/solver';
import { volumeBreakdown } from '../core/volume';
import { DIM_NAMES, toExt } from '../core/bounds';
import { NumField } from './NumField';
import { BafflePreview } from './BafflePreview';
import { describeVent, vituixcadVent } from './ventText';
import type { VentPlacement } from '../core/types';

interface Props {
  project: Project;
  fixed: Partial<Dims>;
  solveFor: DimKey;
  result: ExactResult | null;
  onFixedChange: (fixed: Partial<Dims>, solveFor: DimKey) => void;
  onSave: (name: string) => void;
  /** Viewing a saved design: nothing can be changed or saved. */
  locked?: boolean;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const DIMS: DimKey[] = ['w', 'h', 'd'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function DesignDetail({ project, fixed, solveFor, result, onFixedChange, onSave, locked }: Props) {
  const [name, setName] = useState('');
  const vb = volumeBreakdown(project, result?.vent?.displacementL);
  const box = result?.box;
  const bassReflex = project.enclosure === 'bassReflex';
  const problems = result ? result.violations.length + result.ventIssues.length : 0;

  const canSave = !!box && !!result && problems === 0;
  const save = () => {
    if (!canSave || !box) return;
    onSave(name.trim() || `${r1(box.ext.w)}×${r1(box.ext.h)}×${r1(box.ext.d)}`);
    setName('');
  };

  return (
    <fieldset className="card" disabled={locked}>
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
          title={problems > 0 ? 'Only feasible designs can be saved' : ''}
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

      {result && problems > 0 && (
        <div className="diagnosis" role="alert">
          <b>constraints violated:</b>
          <ul>
            {result.violations.map((v) => (
              <li key={`${v.dim}${v.kind}`} title={v.reason}>
                {cap(DIM_NAMES[v.dim])}: {r1(toExt(v.dim, v.value, project.material))} {v.kind === 'min' ? '<' : '>'}{' '}
                {r1(toExt(v.dim, v.limit, project.material))} ({v.label})
              </li>
            ))}
            {result.ventIssues.map((v) => (
              <li key={v}>{v}</li>
            ))}
          </ul>
        </div>
      )}
      {result && problems === 0 && <p className="ok">✓ everything fits</p>}
      {bassReflex && result?.vent && (
        <p className="small">
          <span className="muted">vent:</span> {describeVent(result.vent)}, {r1(result.vent.endClearance)} mm clearance at
          end
        </p>
      )}
      {bassReflex && result?.vent && <VentChecks project={project} vent={result.vent} />}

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
          {bassReflex && (
            <tr>
              <td>+ {result?.vent && result.vent.arrangement !== 'single' ? 'Vents' : 'Vent'}</td>
              <td className="numcell">{result?.vent ? `${vb.vents.toFixed(3)} L` : '—'}</td>
            </tr>
          )}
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
          <BafflePreview project={project} box={box} vent={result?.vent} />
        </>
      )}
    </fieldset>
  );
}

/** The vent requirements, all met by the chosen vent (the solver only builds vents that pass), and how to set it in VituixCAD. */
function VentChecks({ project, vent }: { project: Project; vent: VentPlacement }) {
  const V = project.vent;
  const checks = [
    vent.velocity !== undefined
      ? `${vent.velocity.toFixed(1)} m/s${V.maxVelocity ? ` ≤ ${V.maxVelocity}` : ''}`
      : V.maxVelocity
        ? 'velocity unknown'
        : '',
    `f₁ ${Math.round(vent.resonanceHz)} Hz${V.minResonance ? ` ≥ ${V.minResonance}` : ''}`,
    'fits',
  ].filter(Boolean);
  const vx = vituixcadVent(vent, V);
  return (
    <>
      <p className="small">
        <span className="muted">vent checks:</span> {checks.map((c) => `✓ ${c}`).join(' · ')}
      </p>
      {vx && <p className="muted small">set in VituixCAD: {vx} → same Fb</p>}
    </>
  );
}
