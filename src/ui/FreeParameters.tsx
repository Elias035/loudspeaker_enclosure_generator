import { useMemo } from 'react';
import type { DimKey, Dims, FeasiblePoint, Project, VentPick, VentPlacement } from '../core/types';
import type { ExactResult, FeasibleResult } from '../core/solver';
import type { ConstraintStep } from '../core/constraints';
import { freedoms, isFree, nearestDesign, pickOf, shiftFor, withPart, type Freedom, type FreedomInput } from '../core/freedoms';
import { ventSizing } from '../core/ventTuning';
import { pipeInner, pipeLabel } from '../core/pipes';
import { ventSize } from './ventText';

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
export function FreeParameters({ project, result, steps, exact, given, pick, onPickBox, onVentPick, onShift }: Props) {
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
            pick={pick}
            project={project}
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
  onBox: (dim: DimKey, value: number) => void;
  onVentPick: (pick: VentPick) => void;
  onTweeter: (key: 'twHeight' | 'twTop', value: number) => void;
}

function FreedomRow({ f, vent, pick, project, onBox, onVentPick, onTweeter }: RowProps) {
  const s = f.status;
  const isDim = f.key === 'w' || f.key === 'h' || f.key === 'd';
  const isTweeter = f.key === 'twHeight' || f.key === 'twTop';
  const value = f.value === undefined ? '' : isDim || isTweeter ? `${r1(f.value)} mm` : f.key === 'ventSize' ? `${r1(f.value)} cm²` : '';
  let control;
  if (s.kind === 'fixed') control = <span className="fixedby">fixed: {s.by}</span>;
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
    else if (vent) control = <SizeSlider f={f} vent={vent} project={project} onVentPick={onVentPick} />;
  } else if (s.kind === 'choice' && vent) {
    const set = (x: string) => x !== s.current && onVentPick(withPart(pickOf(vent), s.part, x));
    control =
      s.options.length > 4 ? (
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
              title={o.fits ? undefined : 'Doesn’t fit this box'}
              onClick={() => set(o.value)}
            >
              {o.label}
            </button>
          ))}
        </span>
      );
  }
  return (
    <>
      <span className={s.kind === 'free' || (s.kind === 'choice' && isFree(f)) ? 'fname' : 'fname muted'}>{f.name}</span>
      <span className="fctl">{control}</span>
      <span className="numcell">{value}</span>
      {f.key === 'ventSize' && vent && <span className="detail">{sizeDetail(vent)}</span>}
      {f.key === 'ventSize' && vent && missed(pick, vent) && <p className="softwarn detail">{missed(pick, vent)} doesn’t fit this box: nearest that fits</p>}
    </>
  );
}

/** The size picked last (slider), when the selected vent isn't it (it didn't fit), e.g. `93.4 cm²` or `Ø125 pipe`; else ''. */
function missed(pick: VentPick | undefined, v: VentPlacement): string {
  if (pick?.lead !== 'size') return '';
  if (pick?.pipeOd !== undefined) return v.pipe?.od === pick.pipeOd ? '' : `Ø${pick.pipeOd} pipe`;
  if (pick?.areaCm2 !== undefined && (v.pipe || Math.abs(v.areaCm2 - pick.areaCm2) > 0.05)) return `${r1(pick.areaCm2)} cm²`;
  return '';
}

/** `Ø110 pipe (inner Ø 104.6) × 244 mm · 17.2 m/s · f₁ 529 Hz`. */
function sizeDetail(v: VentPlacement): string {
  const n = v.centres.length;
  const each = v.pipe ? `${pipeLabel(v.pipe)} (inner Ø ${r1(pipeInner(v.pipe))})` : ventSize(v);
  return [
    `${n > 1 ? `${n} × ` : ''}${each} × ${Math.round(v.length)} mm`,
    v.velocity !== undefined ? `${r1(v.velocity)} m/s` : '',
    `f₁ ${Math.round(v.resonanceHz)} Hz`,
  ]
    .filter(Boolean)
    .join(' · ');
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

/** Vent size on the tuning curve: continuous, or over the standard pipes (Snap Ø). */
function SizeSlider({ f, vent, project, onVentPick }: { f: Freedom; vent: VentPlacement; project: Project; onVentPick: (pick: VentPick) => void }) {
  const s = f.status;
  if (s.kind !== 'free') return null;
  const { pipeOd: _p, areaCm2: _a, ...rest } = pickOf(vent);
  if (s.stops) {
    const pipes = ventSizing(project).sizes.filter((x) => x.pipe && x.count === vent.centres.length);
    return (
      <StopSlider
        stops={s.stops}
        value={vent.areaCm2}
        title="Standard pipes on the tuning curve (same Fb): larger is slower, longer and resonates lower"
        onChange={(a) => {
          const pipe = pipes.find((x) => Math.abs(x.areaCm2 - a) < 1e-6)?.pipe;
          if (pipe) onVentPick({ ...rest, pipeOd: pipe.od, lead: 'size' });
        }}
      />
    );
  }
  return (
    <input
      type="range"
      min={s.lo}
      max={s.hi}
      step={s.step}
      value={Math.min(s.hi, Math.max(s.lo, vent.areaCm2))}
      title="Any size on the tuning curve (same Fb) that meets the requirements: larger is slower, longer and resonates lower"
      onChange={(e) => onVentPick({ ...rest, areaCm2: Number(e.target.value), lead: 'size' })}
    />
  );
}
