import { useMemo } from 'react';
import type { DimKey, Dims, FeasiblePoint, Project, VentPick, VentPlacement } from '../core/types';
import { pickFor, type ExactResult, type FeasibleResult } from '../core/solver';
import type { ConstraintStep } from '../core/constraints';
import { freedoms, isFree, nearestDesign, pickOf, shiftFor, withPart, type Freedom, type FreedomInput } from '../core/freedoms';
import { ventSizing } from '../core/ventTuning';
import { PIPES } from '../core/pipes';
import { F1Hint, VelocityHint } from './VentHints';

interface Props {
  project: Project;
  result: FeasibleResult;
  steps: ConstraintStep[];
  /** The selected design. */
  exact: ExactResult | null;
  /** The two external dimensions it was solved from. */
  given: Partial<Dims>;
  /** The vent picked for it: a picked size that doesn't fit is said so. */
  pick?: VentPick;
  /** Snap Ø (next to the Vent size control) is a project setting. */
  onProjectChange: (p: Project) => void;
  onPickBox: (pt: FeasiblePoint) => void;
  onVentPick: (pick: VentPick) => void;
  /** Driver position auto: move the drivers (shift below the top position, mm). */
  onShift: (shift: number) => void;
}

const r1 = (v: number) => String(Math.round(v * 10) / 10);
const DIMS: DimKey[] = ['w', 'h', 'd'];

/**
 * Every degree of freedom of the selected design: fixed (and by what), solved from the volume, or still free with a
 * control. Moving a control picks another design that fits; nothing is stored in the project.
 */
export function FreeParameters({ project, result, steps, exact, given, pick, onProjectChange, onPickBox, onVentPick, onShift }: Props) {
  const inp: FreedomInput = useMemo(() => ({ project, result, steps, exact, given }), [project, result, steps, exact, given]);
  const list = useMemo(() => freedoms(inp), [inp]);
  if (!exact || result.points.length === 0) return null;
  // Tweeter height and tweeter to top are one DOF (the driver position): counted once.
  const free = list.filter((f) => isFree(f) && f.key !== 'twTop').map((f) => (f.key === 'twHeight' ? { ...f, name: 'Driver position' } : f));
  const freeDims = DIMS.filter((d) => list.find((f) => f.key === d)?.status.kind === 'free');
  const vent = exact.vent;

  const pickBox = (dim: DimKey, value: number) => {
    const i = nearestDesign(inp, dim, value, exact.box, freeDims);
    if (i !== null) onPickBox(result.points[i]);
  };

  return (
    <>
      <h3 className="section">Free parameters</h3>
      <p className="small freesummary">
        {free.length === 0 ? <span className="ok">✓ fully constrained</span> : <span className="muted">{free.length} free: {free.map((f) => f.name.toLowerCase()).join(', ')}</span>}
      </p>
      <div className="freedoms">
        {list.map((f) => (
          <FreedomRow
            key={f.key}
            f={f}
            vent={vent}
            pick={pickFor(project, pick)}
            project={project}
            onProjectChange={onProjectChange}
            onBox={pickBox}
            onVentPick={onVentPick}
            onTweeter={(key, v) => onShift(shiftFor(inp, key, v))}
          />
        ))}
      </div>
    </>
  );
}

interface RowProps {
  f: Freedom;
  vent?: VentPlacement;
  pick?: VentPick;
  project: Project;
  onProjectChange: (p: Project) => void;
  onBox: (dim: DimKey, value: number) => void;
  onVentPick: (pick: VentPick) => void;
  onTweeter: (key: 'twHeight' | 'twTop', value: number) => void;
}

function FreedomRow({ f, vent, pick, project, onProjectChange, onBox, onVentPick, onTweeter }: RowProps) {
  const s = f.status;
  const isDim = f.key === 'w' || f.key === 'h' || f.key === 'd';
  const isTweeter = f.key === 'twHeight' || f.key === 'twTop';
  const value = f.value === undefined ? '' : isDim || isTweeter ? `${r1(f.value)} mm` : f.key === 'ventSize' ? `${r1(f.value)} cm²` : '';
  let control;
  // `fixed:` as a hanging label: a reason that wraps lines up with its own first line, not under `fixed:`.
  if (s.kind === 'fixed')
    control = (
      <span className="fixedby hang">
        <span>fixed:</span>
        <span>{s.by}</span>
      </span>
    );
  else if (s.kind === 'solved') control = <span className="fixedby">{s.by}</span>;
  else if (s.kind === 'free') {
    if (isDim) control = <StopSlider stops={s.stops!} value={f.value} title={`${f.name}: designs that fit`} onChange={(v) => onBox(f.key as DimKey, v)} />;
    else if (isTweeter)
      control = (
        <input
          type="range"
          min={s.lo}
          max={s.hi}
          step={s.step}
          value={Math.min(s.hi, Math.max(s.lo, f.value ?? s.lo))}
          title="Driver position auto: move all drivers up or down between the margins"
          onChange={(e) => onTweeter(f.key as 'twHeight' | 'twTop', Number(e.target.value))}
        />
      );
    else if (vent) control = <SizeSlider f={f} vent={vent} onVentPick={onVentPick} />;
  } else if (s.kind === 'choice' && vent) {
    const set = (x: string) => x !== s.current && onVentPick(withPart(pickOf(vent), s.part, x));
    control =
      s.options.length > 4 && s.part !== 'size' ? (
        <select value={s.current} onChange={(e) => set(e.target.value)}>
          {s.options.map((o) => (
            <option key={o.value} value={o.value} disabled={!o.fits}>
              {o.label}
              {o.fits ? '' : ' (doesn’t fit)'}
            </option>
          ))}
        </select>
      ) : (
        <span className="seg">
          {s.options.map((o) => (
            <button
              key={o.value}
              className={o.value === s.current ? 'on' : ''}
              disabled={!o.fits}
              title={[o.hint, o.fits ? '' : 'doesn’t fit this box'].filter(Boolean).join(' · ') || undefined}
              onClick={() => set(o.value)}
            >
              {o.label}
            </button>
          ))}
        </span>
      );
  }
  if (f.key === 'ventSize' && project.vent.shape === 'round' && ventSizing(project).mode === 'auto')
    control = (
      <span className="withsnap">
        {control}
        <SnapToggle project={project} onProjectChange={onProjectChange} />
      </span>
    );
  return (
    <>
      <span className={s.kind === 'free' || (s.kind === 'choice' && isFree(f)) ? 'fname' : 'fname muted'}>{f.name}</span>
      <span className="fctl">{control}</span>
      <span className="numcell">{value}</span>
      {f.key === 'ventSize' && vent && <SizeDetail vent={vent} project={project} />}
      {f.key === 'ventSize' && vent && missed(pick, vent) && <p className="softwarn detail">{missed(pick, vent)} doesn’t fit this box: {pick?.pipeOd !== undefined ? 'nearest' : 'largest'} that fits</p>}
    </>
  );
}

/** The size picked last (slider), when the selected vent isn't it (it didn't fit), e.g. `93.4 cm²` or `Ø125 pipe`; else ''. */
function missed(pick: VentPick | undefined, v: VentPlacement): string {
  if (pick?.lead !== 'size') return '';
  if (pick?.pipeOd !== undefined) return v.pipe?.od === pick.pipeOd ? '' : `Ø${pick.pipeOd} pipe`;
  // An area picked before Snap Ø was turned on goes to the nearest pipe: not a miss.
  if (pick?.areaCm2 !== undefined && !v.pipe && Math.abs(v.areaCm2 - pick.areaCm2) > 0.05) return `${r1(pick.areaCm2)} cm²`;
  return '';
}

/**
 * Under the Vent size control, in fixed cells so nothing shifts while the size changes: the air velocity (what it
 * suits) and f₁ as hints. The vent itself (section, length) is in the Design card.
 */
function SizeDetail({ vent: v, project: p }: { vent: VentPlacement; project: Project }) {
  return (
    <span className="detail sizehints">
      <VelocityHint project={p} velocity={v.velocity} />
      <F1Hint hz={v.resonanceHz} />
    </span>
  );
}

/** Snap Ø, next to the Vent size control (round vents of auto size): the slider becomes one button per standard pipe. */
function SnapToggle({ project: p, onProjectChange }: { project: Project; onProjectChange: (p: Project) => void }) {
  return (
    <label
      className="snap"
      title={`Standard drain pipes only (Ø${PIPES[0].od}…${PIPES[PIPES.length - 1].od}), each with its own inner Ø and wall: one button per pipe in the air velocity range; dimmed ones don’t fit this box. Length on the tuning curve, so Fb stays the same.`}
    >
      <input
        type="checkbox"
        checked={!!p.vent.snapRound}
        onChange={(e) => onProjectChange({ ...p, vent: { ...p.vent, snapRound: e.target.checked || undefined } })}
      />
      Snap Ø
    </label>
  );
}

/** A slider that only takes the given values (evenly spaced on the track). */
function StopSlider({ stops, value, title, onChange }: { stops: number[]; value?: number; title: string; onChange: (v: number) => void }) {
  const at = value === undefined ? 0 : stops.reduce((b, x, i) => (Math.abs(x - value) < Math.abs(stops[b] - value) ? i : b), 0);
  return (
    <input
      type="range"
      min={0}
      max={stops.length - 1}
      step={1}
      value={at}
      title={title}
      onChange={(e) => onChange(stops[Number(e.target.value)])}
    />
  );
}

/** Vent size on the tuning curve, continuous (Snap Ø: a chooser, see `freedoms`). */
function SizeSlider({ f, vent, onVentPick }: { f: Freedom; vent: VentPlacement; onVentPick: (pick: VentPick) => void }) {
  const s = f.status;
  if (s.kind !== 'free') return null;
  const { pipeOd: _p, areaCm2: _a, ...rest } = pickOf(vent);
  return (
    <input
      type="range"
      min={s.lo}
      max={s.hi}
      step={s.step}
      value={Math.min(s.hi, Math.max(s.lo, vent.areaCm2))}
      title="Any size on the tuning curve (same Fb), from the max air velocity to the ideal one (Rules): larger is slower, longer and resonates lower"
      onChange={(e) => onVentPick({ ...rest, areaCm2: Number(e.target.value), lead: 'size' })}
    />
  );
}
