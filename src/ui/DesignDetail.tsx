import { useState, type ReactNode } from 'react';
import type { DimKey, Project } from '../core/types';
import type { ExactResult } from '../core/solver';
import { internalLitres } from '../core/solver';
import { volumeBreakdown } from '../core/volume';
import { DIM_NAMES } from '../core/bounds';
import { BafflePreview } from './BafflePreview';
import { bendText, foldText, jetAt, pipePieces, ventSize, vituixcadVent } from './ventText';
import { builtLength, pipeInner, pipeLabel } from '../core/pipes';
import { BEND_LOSS } from '../core/freedoms';
import type { VentPlacement } from '../core/types';
import { jetHint } from '../core/ventJet';
import { Fold, SpecTable } from './FormRow';

interface Props {
  project: Project;
  /** The selected design (picked in the Free parameters card). */
  result: ExactResult | null;
  /** Why no design fits at all (the search's diagnosis): nothing can be saved. The status is in the Constraints card. */
  diagnosis: string[];
  onSave: (name: string) => void;
  /** Viewing a saved design: nothing can be changed or saved. */
  locked?: boolean;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const DIMS: DimKey[] = ['w', 'h', 'd'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function DesignDetail({ project, result, diagnosis, onSave, locked }: Props) {
  const [name, setName] = useState('');
  const vb = volumeBreakdown(project, result?.vent?.displacementL);
  const box = result?.box;
  const bassReflex = project.enclosure === 'bassReflex';
  const problems = result ? result.violations.length + result.ventIssues.length : 0;

  const canSave = !!box && !!result && problems === 0 && diagnosis.length === 0;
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
          title={problems > 0 || diagnosis.length > 0 ? 'Only feasible designs can be saved' : ''}
          onClick={save}
        >
          Save design
        </button>
      </div>
      <h2>Design</h2>
      <h3>Box measurements</h3>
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
      <details className="fold">
        <summary>
          volume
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
                <td className="numcell">{d.litres.toFixed(2)} L</td>
              </tr>
            ))}
            <tr>
              <td>+ Bracing allowance</td>
              <td className="numcell">{vb.bracing.toFixed(2)} L</td>
            </tr>
            {bassReflex && (
              <tr>
                <td>+ {result?.vent && result.vent.arrangement !== 'single' ? 'Vents' : 'Vent'}</td>
                <td className="numcell">{result?.vent ? `${vb.vents.toFixed(2)} L` : '—'}</td>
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

      {bassReflex && result?.vent && <VentTable project={project} vent={result.vent} />}

      {box && <BafflePreview project={project} box={box} vent={result?.vent} />}
    </fieldset>
  );
}

const ARRANGEMENT: Record<VentPlacement['arrangement'], string> = { single: '', side: 'side by side', stacked: 'stacked', apart: 'apart' };

/** The flare radii in the overall length: `2 × 20 mm`, or `20 + 6 mm` when the inner end is rounded less. */
function flaresText(f: VentPlacement['flares']): string {
  if (!f) return '';
  const [o, i] = [r1(f.outer), r1(f.inner)];
  return o === i ? `2 × ${o} mm` : `${o} + ${i} mm`;
}

/** Tooltip of the loss note on folded rectangular vents. */
const FOLD_LOSS =
  'In steady flow a sharp bend loses about as much as one vent end, and a sharp 180° turn about as much as both ends together or more. VituixCAD’s straight vent doesn’t include this. Not used in the velocity limits.';

/** The Fold row: the bend, which way leg 2 goes and the legs' lengths; with the loss note. */
function foldRow(v: VentPlacement, f: NonNullable<VentPlacement['fold']>): [string, ReactNode, string] {
  // Centre line from the panel's face to the (first) corner point: the rest of the length, less the way across.
  const leg1 = v.length - f.leg2 - (f.spacing ?? 0);
  const across = f.spacing !== undefined ? `, ${r1(f.spacing)} mm across` : '';
  const turn = f.bend
    ? f.angle === 90
      ? `a ${f.bend.kind} 90° pipe bend`
      : `two ${f.bend.kind} 90° pipe bends`
    : f.angle === 90
      ? f.before === f.after
        ? 'a sharp 90° corner'
        : 'a sharp 90° corner; the opposite panel is leg 2’s outer wall'
      : `a U-turn around the divider (the vent wall between the legs), through a ${r1(f.gap!)} mm gap to an end wall as thick as the vent wall`;
  const loss = f.bend
    ? `In steady flow ${f.angle === 90 ? 'this bend loses' : 'each of these bends loses'} ${BEND_LOSS[f.bend.kind]} × the air’s dynamic pressure; both vent ends together lose about 1.5. VituixCAD’s straight vent doesn’t include the bends. Not used in the velocity limits.`
    : FOLD_LOSS;
  return [
    'Fold',
    <>
      {foldText(f)}
      {f.bend && `, ${bendText(f)}`}{' '}
      <span className="detail">
        legs {Math.round(leg1)} + {Math.round(f.leg2)} mm{across}
        {f.gap !== undefined ? `, turn gap ${r1(f.gap)} mm` : ''}
      </span>
      <div className="detail" title={loss}>
        {f.bend?.kind === 'long'
          ? 'long bends add little flow loss'
          : 'bends add flow loss (more compression and noise at high level than VituixCAD shows)'}
      </div>
    </>,
    `Leg 1 runs from the panel face into the box, leg 2 from there to the inner opening, joined by ${turn}. Lengths are along the centre line, to the corner points (where the legs' centre lines meet${f.gap !== undefined ? ' the middle of the turn gap' : ''}). The fold takes ${Math.round(v.insideLength)} mm of the inside depth.`,
  ];
}

/** The Pipes row: what to cut for one vent folded through pipe bends, and what to know when joining it. */
function pipesRow(v: VentPlacement): [string, ReactNode, string] | null {
  const cut = pipePieces(v);
  if (!cut) return null;
  const b = v.fold!.bend!;
  const long = b.kind === 'long';
  const notes = [
    ...(cut.cut !== undefined ? [`leg 2 is the bend’s plain end${cut.cut >= 0.5 ? `, cut ${Math.round(cut.cut)} mm shorter` : ''}`] : []),
    long ? 'long bends are PVC-U: glue PVC-U pipe, or seal HT pipe (PP can’t be glued)' : 'drain bends turn 87°: leg 2 leans about 5 mm per 100 mm',
  ];
  return [
    'Pipes',
    <>
      {cut.pieces.map((x) => Math.round(x.mm)).join(' + ')} mm{' '}
      <span className="detail">
        {cut.pieces.map((x) => x.name).join(', ')}
        {v.centres.length > 1 ? ', for each vent' : ''}
      </span>
      {notes.map((x) => (
        <div key={x} className="detail">
          {x}
        </div>
      ))}
    </>,
    `Pieces of pipe to cut. Leg 1 runs from the panel’s face to the bottom of the bend’s socket, ${r1(b.z)} mm before the corner point.${cut.socketed ? ' Leg 2 is pushed on the bend’s plain end by its own socket, which is not in its length.' : ''}${long && v.fold!.angle === 180 ? ' The piece between the bends fills both their sockets, so these meet.' : ''} Push every pipe to the bottom of its socket.`,
  ];
}

/** Tooltip of the jet hint. */
const JET_HINT =
  'Air leaving the vent’s inner end into the box. Estimate from synthetic-jet research, not verified on loudspeaker vents. The jet’s energy is lost anyway (exit loss); what a jet hitting a panel adds in noise or compression is not known.';

/**
 * The chosen vent, one property per row: what to build, and what to enter in VituixCAD when it differs from the vent
 * as set. Air velocity and f₁ are hints at the Vent size control (Free parameters), not repeated here.
 */
function VentTable({ project, vent: v }: { project: Project; vent: VentPlacement }) {
  const n = v.centres.length;
  const against = [...new Set(v.open.filter(Boolean))];
  const vx = vituixcadVent(v, project.vent);
  const f = v.fold;
  // Length added for flared ends (the rest of the difference is the turn's).
  const added = v.length - v.sharpLength - (f?.added ?? 0);
  const jet = jetHint(project, v);
  const notes = (
    <>
      {f?.approximate && <div className="softwarn">fold beyond the computed range: approximate</div>}
      {v.endsApprox && <div className="softwarn">flare beyond the computed range: approximate</div>}
    </>
  );
  const built = builtLength(v);
  // The turn's share of it: through an arc, less than to the corner points and back.
  const forTurn = f ? f.added - (v.length - built) : 0;
  const pipes = pipesRow(v);
  const length: [string, ReactNode, string?] = f
    ? [
        'Length',
        <>
          {Math.round(built)} mm{' '}
          <span className="detail">
            along the centre line, incl. {r1(forTurn)} mm for the turn{added > 0.05 ? ` and flares, ${flaresText(v.flares)}` : ''}
          </span>
          {notes}
        </>,
        `Folded: along the centre line through the ${f.bend ? 'bends’ arcs' : 'corners'}, from the panel face to the opening of leg 2. The turn counts for less effective length than its centre line, so the vent is ${r1(forTurn)} mm longer${added > 0.05 ? `, and ${r1(added)} mm more for its flared ends,` : ''} than VituixCAD's straight, sharp-ended tube of ${Math.round(v.sharpLength)} mm: Fb stays the same.`,
      ]
    : [
        'Length',
        added > 0.05 ? (
          <>
            {Math.round(v.length)} mm <span className="detail">incl. flares, {flaresText(v.flares)}</span>
            {notes}
          </>
        ) : (
          `${Math.round(v.length)} mm`
        ),
        added > 0.05
          ? `Built from the panel face to the inner lip. Flared ends count for less effective length, so the vent is ${r1(added)} mm longer than VituixCAD's straight, sharp-ended tube of ${Math.round(v.sharpLength)} mm: Fb stays the same.`
          : undefined,
      ];
  const rows: [string, ReactNode, string?][] = [
    ['Location', v.location === 'front' ? 'Front' : 'Rear'],
    ...(n > 1 ? ([['Vents', `2, ${ARRANGEMENT[v.arrangement]}`]] as [string, string][]) : []),
    ['Section', v.pipe ? `${pipeLabel(v.pipe)}, inner Ø ${r1(pipeInner(v.pipe))} mm` : `${v.slot ? 'slot, ' : ''}${ventSize(v)} mm`],
    ['Area', `${n > 1 ? '2 × ' : ''}${(v.areaCm2 / n).toFixed(1)} cm²`],
    length,
    ...(f ? [foldRow(v, f)] : []),
    ...(pipes ? [pipes] : []),
    ...(against.length
      ? ([['Against', v.slot ? `${against[0]} and side panels` : against.length === 2 ? 'side panels' : `${against[0]} panel`]] as [string, string][])
      : []),
  ];
  // What to enter in VituixCAD for the same Fb, in its own units: a fold of its own, not part of what to build.
  const equivalents: [string, string][] = vx
    ? [
        ['Vents', String(vx.count)],
        ['Area', `${vx.areaCm2.toFixed(1)} cm²`],
        ['Length', `${vx.lengthCm.toFixed(1)} cm`],
      ]
    : [];
  return (
    <>
      <h3 className="section">Vent measurements</h3>
      <table className="spec">
        <tbody>
          {rows.map(([k, val, title]) => (
            <tr key={k} title={title}>
              <td className="muted">{k}</td>
              <td>{val}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {jet && (
        <Fold label="details">
          <SpecTable
            className="wide"
            rows={[
              [
                'Stroke',
                `${Math.round(jet.stroke)} mm`,
                'How far the air in the vent travels per half-cycle at the set input, L₀ = v / (π·f), counted in band like the air velocity.',
              ],
              ['Jet forms (estimate)', jetAt(jet, jet.formsV), JET_HINT],
              ['Jet reaches (estimate)', `${jet.surface}, ${jetAt(jet, jet.reachesV)}`, `${JET_HINT} It reaches the ${jet.surface} in front of the inner end once the stroke passes the free space there.`],
            ]}
          />
        </Fold>
      )}
      {equivalents.length > 0 && (
        <Fold
          label={
            <>
              equivalents in VituixCAD <span className="summary-hint">(to get same Fb and air velocity)</span>
            </>
          }
          title="The vent above as VituixCAD's Enclosure tool takes it (area per vent, length in cm): enter these there to check it. Fb stays the same."
        >
          <SpecTable className="wide" rows={equivalents} />
        </Fold>
      )}
    </>
  );
}
