import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import type { Box, DimKey, FeasiblePoint, Goal, GoalKind, GoalQuantity, Project, RatioPreset } from '../core/types';
import type { FeasibleResult } from '../core/solver';
import { DIM_NAMES, toExt } from '../core/bounds';
import { activeGoals, AIM_ONLY, GOAL_HINTS, GOAL_NAMES, GOAL_UNITS, RATIOS, scoreFront, type FrontPick, type ScoringMode } from '../core/goals';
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
  // Temporary: compare the three ways of forming the front.
  const [mode, setMode] = useState<ScoringMode>('A');
  const { front, picks } = useMemo(() => scoreFront(result.points, project, mode), [result, project, mode]);
  const frontSet = useMemo(() => new Set(front), [front]);

  const setCon = (dim: DimKey, key: 'min' | 'max', v: number | undefined) =>
    onProjectChange({
      ...project,
      constraints: { ...project.constraints, [dim]: { ...project.constraints[dim], ref: 'ext', [key]: v } },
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

      {result.points.length > 0 && <Pad result={result} front={frontSet} selected={selected} onSelect={onSelect} />}

      <div className="steprow">
        <label>Search step</label>
        <NumField
          value={project.step}
          min={1}
          unit="mm"
          onChange={(v) => v !== undefined && v >= 1 && onProjectChange({ ...project, step: v })}
        />
        {result.points.length > 0 && <Legend result={result} />}
      </div>

      <div className="constraints">
        <span />
        <span className="muted small">min</span>
        <span />
        <span className="muted small">max</span>
        {DIMS.map((dim) => {
          const c = project.constraints[dim];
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
                onChange={(v) => setCon(dim, 'min', v)}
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
              onChange={(v) => setCon(dim, 'max', v)}
            />,
          ];
        })}
      </div>

      <Goals goals={project.goals} onChange={(goals) => onProjectChange({ ...project, goals })} />

      <h3 className="section fronthead">
        Best trade-offs
        <label className="scoring" title="Temporary: how the built-in clearance goals take part. A: as goals of their own. B: only between designs equal on your goals. C: not at all.">
          Scoring{' '}
          <select value={mode} onChange={(e) => setMode(e.target.value as ScoringMode)}>
            <option>A</option>
            <option>B</option>
            <option>C</option>
          </select>
        </label>
      </h3>
      {activeGoals(project.goals).length === 0 ? (
        <p className="muted small">Add a goal to list the best trade-offs.</p>
      ) : (
        <FrontList
          project={project}
          points={result.points}
          picks={picks}
          front={front}
          selected={selected}
          selectedVent={selectedVent}
          onSelect={onSelect}
        />
      )}
    </section>
  );
}

const KIND_NAMES: Record<GoalKind, string> = { min: 'minimize', max: 'maximize', aim: 'aim at' };

/** Goal rows: on/off · quantity · kind · target (aim only) · unit · ✕. */
function Goals({ goals, onChange }: { goals: Goal[]; onChange: (g: Goal[]) => void }) {
  const set = (id: string, patch: Partial<Goal>) => onChange(goals.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const add = () =>
    onChange([...goals, { id: Math.random().toString(36).slice(2, 10), on: true, quantity: 'd', kind: 'min' }]);
  return (
    <>
      <h3 className="section">Goals</h3>
      {goals.length > 0 && (
        <div className="goals">
          {goals.map((g) => {
            const aimOnly = AIM_ONLY.has(g.quantity);
            const kind = aimOnly ? 'aim' : g.kind;
            return (
              <div key={g.id} className={g.on ? 'goal' : 'goal off'}>
                <input type="checkbox" checked={g.on} title="Use this goal" onChange={(e) => set(g.id, { on: e.target.checked })} />
                <select
                  value={g.quantity}
                  title={GOAL_HINTS[g.quantity]}
                  onChange={(e) => {
                    const q = e.target.value as GoalQuantity;
                    set(g.id, { quantity: q, ...(AIM_ONLY.has(q) ? { kind: 'aim' as const } : {}) });
                  }}
                >
                  {(Object.keys(GOAL_NAMES) as GoalQuantity[]).map((q) => (
                    <option key={q} value={q} title={GOAL_HINTS[q]}>
                      {GOAL_NAMES[q]}
                    </option>
                  ))}
                </select>
                <select value={kind} disabled={aimOnly} onChange={(e) => set(g.id, { kind: e.target.value as GoalKind })}>
                  {(Object.keys(KIND_NAMES) as GoalKind[])
                    .filter((k) => !aimOnly || k === 'aim')
                    .map((k) => (
                      <option key={k} value={k}>
                        {KIND_NAMES[k]}
                      </option>
                    ))}
                </select>
                {g.quantity === 'ratio' ? (
                  <select value={g.preset ?? 'cuberoot2'} onChange={(e) => set(g.id, { preset: e.target.value as RatioPreset })}>
                    {(Object.keys(RATIOS) as RatioPreset[]).map((r) => (
                      <option key={r} value={r}>
                        {RATIOS[r].label}
                      </option>
                    ))}
                  </select>
                ) : kind === 'aim' ? (
                  <NumField
                    width={64}
                    optional
                    value={g.target}
                    placeholder="value"
                    unit={GOAL_UNITS[g.quantity]}
                    onChange={(v) => set(g.id, { target: v })}
                  />
                ) : (
                  <span />
                )}
                <button className="x" title="Remove this goal" onClick={() => onChange(goals.filter((x) => x.id !== g.id))}>
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}
      <button className="addgoal" onClick={add}>
        + add goal
      </button>
    </>
  );
}

interface FrontListProps {
  project: Project;
  points: FeasiblePoint[];
  picks: FrontPick[];
  /** Every front member: the colour scale of each dimension spans them. */
  front: number[];
  selected: Box | null;
  selectedVent?: string;
  onSelect: (pt: FeasiblePoint) => void;
}

/**
 * The labelled picks of the front: best per goal, then balanced. Each dimension is coloured on the blue ramp over its
 * range across the whole front (dark = smallest). Clicking a row selects it like the map does.
 */
function FrontList({ project, points, picks, front, selected, selectedVent, onSelect }: FrontListProps) {
  const vented = project.enclosure === 'vented';
  const isSel = (pt: FeasiblePoint) =>
    !!selected &&
    DIMS.every((k) => Math.abs(selected.ext[k] - pt.ext[k]) < 0.06) &&
    (!vented || pt.ventKey === selectedVent);
  if (picks.length === 0) return <p className="muted small">Nothing fits.</p>;
  const range = Object.fromEntries(
    DIMS.map((k) => {
      const vs = front.map((i) => points[i].ext[k]);
      return [k, [Math.min(...vs), Math.max(...vs)]];
    }),
  ) as Record<DimKey, [number, number]>;
  // Start the ramp above its darkest blues so every value stays readable on the card.
  const colour = (k: DimKey, v: number) => {
    const [lo, hi] = range[k];
    return hi > lo ? rampColor(0.3 + (0.7 * (v - lo)) / (hi - lo)) : undefined;
  };
  return (
    <>
      <table className="front">
        <thead>
          <tr>
            <th />
            {DIMS.map((k) => (
              <th key={k} className="right">
                {k.toUpperCase()}
              </th>
            ))}
            <th />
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
                <td className="unit">mm</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="muted small">{front.length === 1 ? '1 design' : `${front.length} designs`} on the front, all bright on the map.</p>
    </>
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
  /** Indices of front members: drawn bright, the other boxes dimmed. Empty = no front. */
  front: Set<number>;
  selected: Box | null;
  onSelect: (pt: FeasiblePoint) => void;
}

function Pad({ result, front, selected, onSelect }: PadProps) {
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
    // One box per cell: a front member when the cell has one, else the most preferred vent.
    const byCell = new Map<string, { p: FeasiblePoint; i: number; j: number; onFront: boolean }>();
    points.forEach((p, k) => {
      const i = xi.get(p.ext[a])!;
      const j = yi.get(p.ext[b])!;
      const key = `${i},${j}`;
      const onFront = front.has(k);
      const cur = byCell.get(key);
      if (!cur || (onFront && !cur.onFront)) byCell.set(key, { p, i, j, onFront });
    });
    const cells = [...byCell.values()];
    const byIndex = new Map(cells.map((c) => [`${c.i},${c.j}`, c.p]));
    const vals = points.map((p) => p.ext[s]);
    return { xs, ys, cells, byIndex, lo: Math.min(...vals), hi: Math.max(...vals) };
  }, [points, front, a, b, s]);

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
            className={front.size > 0 && !onFront ? 'dim' : undefined}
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
