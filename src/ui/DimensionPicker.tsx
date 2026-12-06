import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import type { Box, DimKey, FeasiblePoint, Project } from '../core/types';
import type { FeasibleResult } from '../core/solver';
import { DIM_NAMES, toExt } from '../core/bounds';
import { NumField } from './NumField';

interface Props {
  project: Project;
  onProjectChange: (p: Project) => void;
  result: FeasibleResult;
  selected: Box | null;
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

export function DimensionPicker({ project, onProjectChange, result, selected, onSelect }: Props) {
  const { ranges, diagnosis } = result;
  const m = project.material;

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

      {result.points.length > 0 && <Pad result={result} selected={selected} onSelect={onSelect} />}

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
    </section>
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
  selected: Box | null;
  onSelect: (pt: FeasiblePoint) => void;
}

function Pad({ result, selected, onSelect }: PadProps) {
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
    const cells = points.map((p) => ({ p, i: xi.get(p.ext[a])!, j: yi.get(p.ext[b])! }));
    const byIndex = new Map(cells.map((c) => [`${c.i},${c.j}`, c.p]));
    const vals = points.map((p) => p.ext[s]);
    return { xs, ys, cells, byIndex, lo: Math.min(...vals), hi: Math.max(...vals) };
  }, [points, a, b, s]);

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
        {cells.map(({ p, i, j }) => (
          <rect
            key={`${i},${j}`}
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
