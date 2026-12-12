import { useState } from 'react';
import type { DimKey, Project } from '../core/types';
import type { ExactResult } from '../core/solver';
import { internalLitres } from '../core/solver';
import { volumeBreakdown } from '../core/volume';
import { DIM_NAMES, toExt } from '../core/bounds';
import { BafflePreview } from './BafflePreview';
import { ventSize, vituixcadVent } from './ventText';
import { pipeInner, pipeLabel } from '../core/pipes';
import type { VentPlacement } from '../core/types';

interface Props {
  project: Project;
  /** The selected design (picked in the Dimensions card's Free parameters). */
  result: ExactResult | null;
  onSave: (name: string) => void;
  /** Viewing a saved design: nothing can be changed or saved. */
  locked?: boolean;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const DIMS: DimKey[] = ['w', 'h', 'd'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function DesignDetail({ project, result, onSave, locked }: Props) {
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
      <table className="spec dims">
        <thead>
          <tr>
            <th></th>
            <th className="numcell">Internal</th>
            <th className="numcell">External</th>
          </tr>
        </thead>
        <tbody>
          {DIMS.map((dim) => (
            <tr key={dim}>
              <td>{cap(DIM_NAMES[dim])}</td>
              <td className="numcell muted">{box ? `${r1(box.int[dim])} mm` : '—'}</td>
              <td className="numcell">{box ? `${r1(box.ext[dim])} mm` : '—'}</td>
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
      {bassReflex && result?.vent && <VentTable project={project} vent={result.vent} />}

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

      {box && <BafflePreview project={project} box={box} vent={result?.vent} />}
    </fieldset>
  );
}

const ARRANGEMENT: Record<VentPlacement['arrangement'], string> = { single: '', side: 'side by side', stacked: 'stacked', apart: 'apart' };

/**
 * The chosen vent, one property per row: what to build, and what to enter in VituixCAD when it differs from the vent
 * as set. Air velocity and f₁ are hints at the Vent size control (Free parameters), not repeated here.
 */
function VentTable({ project, vent: v }: { project: Project; vent: VentPlacement }) {
  const n = v.centres.length;
  const against = [...new Set(v.open.filter(Boolean))];
  const vx = vituixcadVent(v, project.vent);
  const rows: [string, string][] = [
    ['Location', v.location === 'front' ? 'Front' : 'Rear'],
    ...(n > 1 ? ([['Vents', `2, ${ARRANGEMENT[v.arrangement]}`]] as [string, string][]) : []),
    ['Section', v.pipe ? `${pipeLabel(v.pipe)}, inner Ø ${r1(pipeInner(v.pipe))} mm` : `${v.slot ? 'slot, ' : ''}${ventSize(v)} mm`],
    ['Area', `${n > 1 ? '2 × ' : ''}${(v.areaCm2 / n).toFixed(1)} cm²`],
    ['Length', `${Math.round(v.length)} mm`],
    ...(against.length
      ? ([['Against', v.slot ? `${against[0]} and side panels` : against.length === 2 ? 'side panels' : `${against[0]} panel`]] as [string, string][])
      : []),
  ];
  // What to enter in VituixCAD for the same Fb, in its own units: a group of its own, not part of what to build.
  const equivalents: [string, string][] = vx
    ? [
        ['Vents', String(vx.count)],
        ['Area', `${vx.areaCm2.toFixed(1)} cm²`],
        ['Length', `${vx.lengthCm.toFixed(1)} cm`],
      ]
    : [];
  return (
    <>
      <h3>Vent</h3>
      <table className="spec">
        <tbody>
          {rows.map(([k, val]) => (
            <tr key={k}>
              <td className="muted">{k}</td>
              <td>{val}</td>
            </tr>
          ))}
          {equivalents.length > 0 && (
            <tr className="group" title="The vent above as VituixCAD's Enclosure tool takes it (area per vent, length in cm): enter these there to check it. Fb stays the same.">
              <td colSpan={2} className="muted">
                Equivalents in VituixCAD <span className="detail">(same Fb)</span>
              </td>
            </tr>
          )}
          {equivalents.map(([k, val]) => (
            <tr key={`vx-${k}`}>
              <td className="muted">{k}</td>
              <td>{val}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
