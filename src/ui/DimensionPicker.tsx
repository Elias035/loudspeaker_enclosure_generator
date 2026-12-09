import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import type { Box, Constraint, ConstraintMode, ConstraintQuantity, DimKey, FeasiblePoint, PerfGoal, Project, RatioPreset } from '../core/types';
import type { FeasibleResult } from '../core/solver';
import { DIM_NAMES, toExt } from '../core/bounds';
import { activeConstraints, applyConstraints, CONSTRAINT_HINTS, CONSTRAINT_NAMES, CONSTRAINT_UNITS, MODE_NAMES, RATIOS } from '../core/constraints';
import { activeGoals, goalMeasure, goalUnavailable, GOALS, PERF_GOALS, scoreFront, type FrontPick } from '../core/goals';
import { RULES, type RuleId } from '../core/rules';
import { NumField } from './NumField';

interface Props {
  project: Project;
  onProjectChange: (p: Project) => void;
  result: FeasibleResult;
  selected: Box | null;
  /** `ventKey` of the selected design's vent. */
  selectedVent?: string;
  onSelect: (pt: FeasiblePoint) => void;
}

// Sequential blue ramp for the dark surface: low values recede (dark) → high values bright.
const RAMP = ['#0e3d7e', '#1757ac', '#2370cd', '#338ced', '#6aabf1', '#9dc8f7', '#cce3fd'];

function rampColor(t: number): string {
  const x = Math.min(1, Math.max(0, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(x));
  const f = x - i;
  const a = RAMP[i].match(/\w\w/g)!.map((h) => parseInt(h, 16));
  const b = RAMP[i + 1].match(/\w\w/g)!.map((h) => parseInt(h, 16));
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',')})`;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const DIMS: DimKey[] = ['w', 'h', 'd'];
/** Most designs listed when no goal ranks them. */
const MAX_LISTED = 12;

const M = { l: 44, r: 10, t: 10, b: 34 };

/** Width of an element, tracked with a ResizeObserver. */
function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    setW(Math.floor(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function DimensionPicker({ project, onProjectChange, result, selected, selectedVent, onSelect }: Props) {
  const { ranges, diagnosis } = result;
  const m = project.material;
  const keep = useMemo(() => applyConstraints(result.points, project), [result, project]);
  const { front, picks } = useMemo(() => scoreFront(result.points, project, keep), [result, project, keep]);
  const goals = activeGoals(project);
  const narrowed = keep.length < result.points.length;
  // Bright on the map: the front when goals rank the designs, else what the constraints keep.
  const bright = useMemo(() => new Set(goals.length ? front : narrowed ? keep : []), [goals.length, front, narrowed, keep]);
  // Without goals: the designs the constraints keep, when few enough to list.
  const listed: FrontPick[] = goals.length ? picks : narrowed && keep.length <= MAX_LISTED ? keep.map((i) => ({ i, labels: [] })) : [];

  const setLimit = (dim: DimKey, key: 'min' | 'max', v: number | undefined) =>
    onProjectChange({
      ...project,
      limits: { ...project.limits, [dim]: { ...project.limits[dim], ref: 'ext', [key]: v } },
    });

  return (
    <section className="card">
      <h2>Dimensions</h2>

      {diagnosis.length > 0 && (
        <div className="diagnosis" role="alert">
          <b>Nothing fits.</b>
          <ul>
            {diagnosis.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      <h3 className="section">Constraints</h3>
      <div className="constraints">
        <span />
        <span className="muted small">min</span>
        <span />
        <span className="muted small">max</span>
        <span />
        {DIMS.map((dim) => {
          const c = project.limits[dim];
          const r = ranges[dim];
          const autoMin = r1(toExt(dim, r.min.value, m));
          return [
            <label key={`${dim}l`}>{cap(DIM_NAMES[dim])}</label>,
            <span key={`${dim}min`} className="mincell">
              <NumField
                optional
                width={64}
                value={c.min}
                placeholder={String(autoMin)}
                title={`Minimum ${autoMin} mm: ${r.min.reason}`}
                onChange={(v) => setLimit(dim, 'min', v)}
              />
              <span className="muted small" title={r.min.reason}>
                {r.min.label}
              </span>
            </span>,
            <span key={`${dim}dash`} className="muted dash">
              –
            </span>,
            <NumField
              key={`${dim}max`}
              optional
              width={64}
              unit="mm"
              value={c.max}
              placeholder="none"
              onChange={(v) => setLimit(dim, 'max', v)}
            />,
            <label key={`${dim}minz`} className="minimize" title="Keep only the smallest designs on this dimension. Applied in W, H, D order, before the constraint rows below.">
              <input
                type="checkbox"
                checked={!!c.minimize}
                onChange={(e) =>
                  onProjectChange({ ...project, limits: { ...project.limits, [dim]: { ...c, minimize: e.target.checked || undefined } } })
                }
              />
              minimize
            </label>,
          ];
        })}
      </div>
      <ConstraintRows constraints={project.constraints} onChange={(constraints) => onProjectChange({ ...project, constraints })} />

      <GoalRows project={project} onChange={onProjectChange} />

      <h3 className="section">{goals.length ? 'Best trade-offs' : 'Designs'}</h3>
      {result.points.length === 0 ? (
        <p className="muted small">Nothing fits.</p>
      ) : listed.length === 0 ? (
        <p className="muted small">
          {keep.length} designs fit. Add a constraint or switch a goal on to list the best.
        </p>
      ) : (
        <ResultList
          project={project}
          points={result.points}
          picks={listed}
          shown={goals.length ? front : keep}
          goals={goals}
          selected={selected}
          selectedVent={selectedVent}
          onSelect={onSelect}
        />
      )}
      {goals.length > 0 && front.length > 0 && (
        <p className="muted small">{front.length === 1 ? '1 design' : `${front.length} designs`} on the front, all bright on the map.</p>
      )}

      <div className="steprow">
        <label>Search step</label>
        <NumField
          value={project.step}
          min={1}
          unit="mm"
          onChange={(v) => v !== undefined && v >= 1 && onProjectChange({ ...project, step: v })}
        />
      </div>

      {result.points.length > 0 && (
        <details className="collapsible">
          <summary>
            Depth map <span className="summary-hint">every box that fits, coloured by its {DIM_NAMES[result.solvedDim]}</span>
          </summary>
          <div className="steprow">
            <Legend result={result} />
          </div>
          <Pad result={result} bright={bright} selected={selected} onSelect={onSelect} />
        </details>
      )}
    </section>
  );
}

const newId = () => Math.random().toString(36).slice(2, 10);

/** Constraint rows: on/off · quantity · mode · value (=) or ratio preset · ✕. */
function ConstraintRows({ constraints, onChange }: { constraints: Constraint[]; onChange: (c: Constraint[]) => void }) {
  const set = (id: string, patch: Partial<Constraint>) => onChange(constraints.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const add = () => onChange([...constraints, { id: newId(), on: true, quantity: 'twHeight', mode: 'value' }]);
  const active = new Set(activeConstraints(constraints).map((c) => c.id));
  return (
    <>
      {constraints.length > 0 && (
        <div className="goals constraintrows">
          {constraints.map((c) => (
            <div key={c.id} className={c.on ? 'goal' : 'goal off'}>
              <input type="checkbox" checked={c.on} title="Use this constraint" onChange={(e) => set(c.id, { on: e.target.checked })} />
              <select
                value={c.quantity}
                title={CONSTRAINT_HINTS[c.quantity]}
                onChange={(e) => set(c.id, { quantity: e.target.value as ConstraintQuantity })}
              >
                {(Object.keys(CONSTRAINT_NAMES) as ConstraintQuantity[]).map((q) => (
                  <option key={q} value={q} title={CONSTRAINT_HINTS[q]}>
                    {CONSTRAINT_NAMES[q]}
                  </option>
                ))}
              </select>
              {c.quantity === 'ratio' ? (
                <>
                  <span className="muted small">closest to</span>
                  <select value={c.preset ?? 'cuberoot2'} onChange={(e) => set(c.id, { preset: e.target.value as RatioPreset })}>
                    {(Object.keys(RATIOS) as RatioPreset[]).map((r) => (
                      <option key={r} value={r}>
                        {RATIOS[r].label}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <>
                  <select value={c.mode} onChange={(e) => set(c.id, { mode: e.target.value as ConstraintMode })}>
                    {(Object.keys(MODE_NAMES) as ConstraintMode[]).map((k) => (
                      <option key={k} value={k}>
                        {MODE_NAMES[k]}
                      </option>
                    ))}
                  </select>
                  {c.mode === 'value' ? (
                    <NumField
                      width={64}
                      optional
                      value={c.value}
                      placeholder="value"
                      unit={CONSTRAINT_UNITS[c.quantity]}
                      title={c.on && !active.has(c.id) ? 'Enter a value to use this constraint' : undefined}
                      onChange={(v) => set(c.id, { value: v })}
                    />
                  ) : (
                    <span />
                  )}
                </>
              )}
              <button className="x" title="Remove this constraint" onClick={() => onChange(constraints.filter((x) => x.id !== c.id))}>
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      <button className="addgoal" onClick={add} title="Smallest / largest apply in list order; '=' fixes the value exactly">
        + add constraint
      </button>
    </>
  );
}

/** What a goal without an ideal prefers. */
const PREFERS: Partial<Record<PerfGoal, string>> = { resonance: 'higher is better', section: 'rounder is better' };

/** Performance goal rows (fixed): on/off · name · ideal (rule) · unit, or why the goal can't take part. */
function GoalRows({ project: p, onChange }: { project: Project; onChange: (p: Project) => void }) {
  const setIdeal = (id: RuleId, v: number | undefined) => {
    const rules = { ...p.rules };
    if (v === undefined) delete rules[id];
    else rules[id] = Math.min(v, RULES[id].max);
    onChange({ ...p, rules });
  };
  // All goals concern the vent: none for a closed box.
  if (p.enclosure !== 'bassReflex') return null;
  return (
    <>
      <h3 className="section">Goals</h3>
      <div className="goals perfgoals">
        {PERF_GOALS.map((g) => {
          const def = GOALS[g];
          const on = p.goals[g] !== false;
          const why = goalUnavailable(g, p);
          const rule = def.ideal && RULES[def.ideal];
          return (
            <div key={g} className={on && !why ? 'goal' : 'goal off'}>
              <input
                type="checkbox"
                checked={on}
                title="Use this goal"
                onChange={(e) => onChange({ ...p, goals: { ...p.goals, [g]: e.target.checked } })}
              />
              <span title={def.hint}>{def.name}</span>
              {def.ideal && rule ? (
                <span className="row tight">
                  <span className="muted small">ideal</span>
                  <NumField
                    width={56}
                    optional
                    value={p.rules[def.ideal]}
                    min={rule.min}
                    step={rule.step}
                    placeholder={String(rule.default)}
                    unit={rule.unit}
                    title={`${rule.why} Empty: ${rule.default} ${rule.unit}.`}
                    onChange={(v) => setIdeal(def.ideal!, v)}
                  />
                </span>
              ) : (
                <span className="muted small">{PREFERS[g]}</span>
              )}
              <span className="muted small">{why ?? ''}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

interface ResultListProps {
  project: Project;
  points: FeasiblePoint[];
  picks: FrontPick[];
  /** The designs the colour scales span (the front, or what the constraints keep). */
  shown: number[];
  goals: PerfGoal[];
  selected: Box | null;
  selectedVent?: string;
  onSelect: (pt: FeasiblePoint) => void;
}

/** How a goal's measure is written in the results. */
const fmtMeasure = (g: PerfGoal, v: number | undefined): string =>
  v === undefined ? '—' : g === 'velocity' ? v.toFixed(1) : g === 'section' ? v.toFixed(2) : String(Math.round(v));

/**
 * The listed designs: best per goal, then balanced (or, without goals, what the constraints keep). Each dimension is
 * coloured on the blue ramp over its range across the shown designs (dark = smallest); then each goal's measure.
 * Clicking a row selects it like the map does.
 */
function ResultList({ project, points, picks, shown, goals, selected, selectedVent, onSelect }: ResultListProps) {
  const bassReflex = project.enclosure === 'bassReflex';
  const isSel = (pt: FeasiblePoint) =>
    !!selected &&
    DIMS.every((k) => Math.abs(selected.ext[k] - pt.ext[k]) < 0.06) &&
    (!bassReflex || pt.ventKey === selectedVent);
  const range = Object.fromEntries(
    DIMS.map((k) => {
      const vs = shown.map((i) => points[i].ext[k]);
      return [k, [Math.min(...vs), Math.max(...vs)]];
    }),
  ) as Record<DimKey, [number, number]>;
  // Start the ramp above its darkest blues so every value stays readable on the card.
  const colour = (k: DimKey, v: number) => {
    const [lo, hi] = range[k];
    return hi > lo ? rampColor(0.3 + (0.7 * (v - lo)) / (hi - lo)) : undefined;
  };
  return (
    <table className="front">
      <thead>
        <tr>
          <th />
          {DIMS.map((k) => (
            <th key={k} className="right">
              {k.toUpperCase()}
            </th>
          ))}
          {goals.map((g) => (
            <th key={g} className="right" title={GOALS[g].name}>
              {GOALS[g].short}
              {GOALS[g].unit && <span className="unit"> {GOALS[g].unit}</span>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {picks.map(({ i, labels }) => {
          const pt = points[i];
          return (
            <tr key={i} className={isSel(pt) ? 'sel' : ''} onClick={() => onSelect(pt)}>
              <td className="label">{labels.join(', ')}</td>
              {DIMS.map((k) => (
                <td key={k} className="numcell" style={{ color: colour(k, pt.ext[k]) }}>
                  {Math.round(pt.ext[k])}
                </td>
              ))}
              {goals.map((g) => (
                <td key={g} className="numcell">
                  {fmtMeasure(g, goalMeasure(g, pt))}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Colour scale for the solved dimension, shown under the map. */
function Legend({ result }: { result: FeasibleResult }) {
  const s = result.solvedDim;
  const vals = result.points.map((p) => p.ext[s]);
  return (
    <span className="legend" title={`${cap(DIM_NAMES[s])} (external, mm)`}>
      <span className="muted small">{cap(DIM_NAMES[s])}</span>
      <span className="small">{r1(Math.min(...vals))}</span>
      <span className="ramp" style={{ background: `linear-gradient(to right, ${RAMP.join(',')})` }} />
      <span className="small">{r1(Math.max(...vals))}</span>
      <span className="unit">mm</span>
    </span>
  );
}

interface PadProps {
  result: FeasibleResult;
  /** Indices of the boxes drawn bright (the front, or what the constraints keep), the others dimmed. Empty = all bright. */
  bright: Set<number>;
  selected: Box | null;
  onSelect: (pt: FeasiblePoint) => void;
}

function Pad({ result, bright, selected, onSelect }: PadProps) {
  const { points, solvedDim: s, gridDims } = result;
  const [a, b] = gridDims;
  const svgRef = useRef<SVGSVGElement>(null);
  const [wrapRef, wrapW] = useWidth<HTMLDivElement>();
  const PAD_W = Math.max(160, wrapW - M.l - M.r);
  const PAD_H = Math.round(Math.min(420, Math.max(220, PAD_W * 0.72)));

  const grid = useMemo(() => {
    const xs = [...new Set(points.map((p) => p.ext[a]))].sort((p, q) => p - q);
    const ys = [...new Set(points.map((p) => p.ext[b]))].sort((p, q) => p - q);
    const xi = new Map(xs.map((v, i) => [v, i]));
    const yi = new Map(ys.map((v, i) => [v, i]));
    // One box per cell: a bright one when the cell has one, else the most preferred vent.
    const byCell = new Map<string, { p: FeasiblePoint; i: number; j: number; onFront: boolean }>();
    points.forEach((p, k) => {
      const i = xi.get(p.ext[a])!;
      const j = yi.get(p.ext[b])!;
      const key = `${i},${j}`;
      const onFront = bright.has(k);
      const cur = byCell.get(key);
      if (!cur || (onFront && !cur.onFront)) byCell.set(key, { p, i, j, onFront });
    });
    const cells = [...byCell.values()];
    const byIndex = new Map(cells.map((c) => [`${c.i},${c.j}`, c.p]));
    const vals = points.map((p) => p.ext[s]);
    return { xs, ys, cells, byIndex, lo: Math.min(...vals), hi: Math.max(...vals) };
  }, [points, bright, a, b, s]);

  const { xs, ys, cells, byIndex, lo, hi } = grid;
  const cw = PAD_W / xs.length;
  const ch = PAD_H / ys.length;
  const stepX = xs.length > 1 ? xs[1] - xs[0] : 1;
  const stepY = ys.length > 1 ? ys[1] - ys[0] : 1;

  // Continuous index position of a value (cell centres at integer indices).
  const idxX = (v: number) => (v - xs[0]) / stepX;
  const idxY = (v: number) => (v - ys[0]) / stepY;
  const pxX = (i: number) => M.l + (i + 0.5) * cw;
  const pxY = (j: number) => M.t + PAD_H - (j + 0.5) * ch;

  const nearest = (fi: number, fj: number): FeasiblePoint => {
    const exact = byIndex.get(`${Math.round(fi)},${Math.round(fj)}`);
    if (exact) return exact;
    let best = cells[0];
    let bestD = Infinity;
    for (const c of cells) {
      const d = ((c.i - fi) * cw) ** 2 + ((c.j - fj) * ch) ** 2;
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best.p;
  };

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    // The SVG scales to the container width; map screen pixels back to drawing units.
    const k = (M.l + PAD_W + M.r) / rect.width;
    const fi = ((e.clientX - rect.left) * k - M.l) / cw - 0.5;
    const fj = (M.t + PAD_H - (e.clientY - rect.top) * k) / ch - 0.5;
    const pt = nearest(fi, fj);
    if (!selected || pt.ext[a] !== selected.ext[a] || pt.ext[b] !== selected.ext[b]) onSelect(pt);
  };

  const sel = selected
    ? {
        i: Math.min(xs.length - 0.5, Math.max(-0.5, idxX(selected.ext[a]))),
        j: Math.min(ys.length - 0.5, Math.max(-0.5, idxY(selected.ext[b]))),
      }
    : null;

  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, -1], ArrowUp: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const i0 = sel ? Math.round(sel.i) : 0;
    const j0 = sel ? Math.round(sel.j) : 0;
    const next = byIndex.get(`${i0 + d[0]},${j0 + d[1]}`);
    if (next) onSelect(next);
  };

  // Tick at round values: the smallest "nice" spacing that gives at most `max` ticks.
  const ticks = (vals: number[], max = 6) => {
    const span = vals[vals.length - 1] - vals[0];
    const nice = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((n) => span / n <= max) ?? 1000;
    const idx = vals.map((v, i) => [v, i] as const).filter(([v]) => Math.abs(v / nice - Math.round(v / nice)) < 1e-6);
    return idx.length ? idx.map(([, i]) => i) : [0];
  };

  return (
    <div className="pad" ref={wrapRef}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${M.l + PAD_W + M.r} ${M.t + PAD_H + M.b}`}
        width="100%"
        tabIndex={0}
        role="slider"
        aria-label={`${DIM_NAMES[a]} and ${DIM_NAMES[b]}`}
        aria-valuetext={selected ? `${DIM_NAMES[a]} ${r1(selected.ext[a])}, ${DIM_NAMES[b]} ${r1(selected.ext[b])}` : 'none'}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => e.buttons & 1 && pick(e)}
        onKeyDown={onKey}
      >
        <rect x={M.l} y={M.t} width={PAD_W} height={PAD_H} className="pad-bg" />
        {cells.map(({ p, i, j, onFront }) => (
          <rect
            key={`${i},${j}`}
            className={bright.size > 0 && !onFront ? 'dim' : undefined}
            x={M.l + i * cw}
            y={M.t + PAD_H - (j + 1) * ch}
            width={cw + 0.6}
            height={ch + 0.6}
            fill={rampColor(hi === lo ? 0.5 : (p.ext[s] - lo) / (hi - lo))}
          />
        ))}
        {ticks(xs).map((i) => (
          <text key={`x${i}`} x={pxX(i)} y={M.t + PAD_H + 14} className="tick" textAnchor="middle">
            {r1(xs[i])}
          </text>
        ))}
        {ticks(ys).map((j) => (
          <text key={`y${j}`} x={M.l - 5} y={pxY(j) + 4} className="tick" textAnchor="end">
            {r1(ys[j])}
          </text>
        ))}
        <text x={M.l + PAD_W / 2} y={M.t + PAD_H + 30} className="axis" textAnchor="middle">
          {cap(DIM_NAMES[a])}
        </text>
        <text
          x={12}
          y={M.t + PAD_H / 2}
          className="axis"
          textAnchor="middle"
          transform={`rotate(-90 12 ${M.t + PAD_H / 2})`}
        >
          {cap(DIM_NAMES[b])}
        </text>
        {sel && (
          <g className="handle" pointerEvents="none">
            <line className="shadow" x1={M.l} x2={M.l + PAD_W} y1={pxY(sel.j)} y2={pxY(sel.j)} />
            <line className="shadow" x1={pxX(sel.i)} x2={pxX(sel.i)} y1={M.t} y2={M.t + PAD_H} />
            <line x1={M.l} x2={M.l + PAD_W} y1={pxY(sel.j)} y2={pxY(sel.j)} />
            <line x1={pxX(sel.i)} x2={pxX(sel.i)} y1={M.t} y2={M.t + PAD_H} />
            <circle className="halo" cx={pxX(sel.i)} cy={pxY(sel.j)} r={8} />
            <circle cx={pxX(sel.i)} cy={pxY(sel.j)} r={6} fill="#061a3a" />
          </g>
        )}
      </svg>
    </div>
  );
}
