import { useMemo, useState } from 'react';
import type { Box, DimKey, FeasiblePoint, Material } from '../core/types';
import type { FeasibleResult } from '../core/solver';
import { DIM_NAMES, toExt } from '../core/bounds';

interface Props {
  result: FeasibleResult;
  material: Material;
  selected: Box | null;
  onSelect: (pt: FeasiblePoint) => void;
}

// Sequential blue ramp for the dark surface: low values recede (dark) → high values bright (steps 700–100).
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
const MAX_AXIS_CELLS = 160;
const MAX_ROWS = 300;

type SortKey = `${'ext' | 'int'}.${DimKey}` | 'tightest';

const samePoint = (a: Box | null, b: Box) =>
  !!a && a.ext.w === b.ext.w && a.ext.h === b.ext.h && Math.abs(a.ext.d - b.ext.d) < 1e-6;

export function FeasibleSet({ result, material, selected, onSelect }: Props) {
  const { points, ranges, solvedDim, gridDims, grossL, diagnosis, truncated } = result;
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'ext.w', asc: true });
  const [hover, setHover] = useState<FeasiblePoint | null>(null);

  const sorted = useMemo(() => {
    const get = (p: FeasiblePoint): number | string =>
      sort.key === 'tightest' ? p.tightest : p[sort.key.slice(0, 3) as 'ext' | 'int'][sort.key[4] as DimKey];
    return [...points].sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      const c = va < vb ? -1 : va > vb ? 1 : 0;
      return sort.asc ? c : -c;
    });
  }, [points, sort]);

  return (
    <section className="card">
      <h2>Feasible set</h2>
      <p>
        Gross internal volume to enclose: <b>{grossL.toFixed(2)} L</b>. {points.length} feasible combination
        {points.length === 1 ? '' : 's'}
        {truncated ? ' (search cut short — increase the step or tighten constraints)' : ''}. {cap(DIM_NAMES[solvedDim])} is
        solved from volume; {DIM_NAMES[gridDims[0]]} and {DIM_NAMES[gridDims[1]]} are stepped.
      </p>

      <table className="ranges">
        <thead>
          <tr>
            <th></th>
            <th>Min (int / ext)</th>
            <th>Set by</th>
            <th>Max (int / ext)</th>
            <th>Set by</th>
          </tr>
        </thead>
        <tbody>
          {(['w', 'h', 'd'] as DimKey[]).map((dim) => {
            const r = ranges[dim];
            return (
              <tr key={dim}>
                <td>{cap(DIM_NAMES[dim])}</td>
                <td className="numcell">
                  {r1(r.min.value)} / {r1(toExt(dim, r.min.value, material))}
                </td>
                <td className="muted">{r.min.reason}</td>
                <td className="numcell">{r.max ? `${r1(r.max.value)} / ${r1(toExt(dim, r.max.value, material))}` : '—'}</td>
                <td className="muted">{r.max?.reason ?? ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {diagnosis.length > 0 && (
        <div className="diagnosis" role="alert">
          <b>No feasible box.</b>
          <ul>
            {diagnosis.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      {points.length > 0 && (
        <Heatmap
          result={result}
          selected={selected}
          hover={hover}
          setHover={setHover}
          onSelect={onSelect}
        />
      )}

      {points.length > 0 && (
        <>
          <h3>All combinations</h3>
          <div className="tablewrap">
            <table className="points">
              <thead>
                <tr>
                  {(['ext.w', 'ext.h', 'ext.d', 'int.w', 'int.h', 'int.d', 'tightest'] as SortKey[]).map((k) => (
                    <th
                      key={k}
                      className="sortable"
                      onClick={() => setSort((s) => ({ key: k, asc: s.key === k ? !s.asc : true }))}
                    >
                      {k === 'tightest' ? 'Closest limit' : `${k.slice(0, 3)} ${k[4].toUpperCase()}`}
                      {sort.key === k ? (sort.asc ? ' ▲' : ' ▼') : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.slice(0, MAX_ROWS).map((p) => (
                  <tr
                    key={`${p.ext.w}x${p.ext.h}x${p.ext.d}`}
                    className={samePoint(selected, p) ? 'selected' : ''}
                    onClick={() => onSelect(p)}
                  >
                    <td className="numcell">{r1(p.ext.w)}</td>
                    <td className="numcell">{r1(p.ext.h)}</td>
                    <td className="numcell">{r1(p.ext.d)}</td>
                    <td className="numcell muted">{r1(p.int.w)}</td>
                    <td className="numcell muted">{r1(p.int.h)}</td>
                    <td className="numcell muted">{r1(p.int.d)}</td>
                    <td className="muted nowrap" title={p.tightestReason}>
                      {DIM_NAMES[p.tightest]} +{r1(p.slack[p.tightest])} mm · {p.tightestReason.split(':')[0]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sorted.length > MAX_ROWS && <p className="muted">Showing {MAX_ROWS} of {sorted.length} rows.</p>}
        </>
      )}
    </section>
  );
}

interface HeatmapProps {
  result: FeasibleResult;
  selected: Box | null;
  hover: FeasiblePoint | null;
  setHover: (p: FeasiblePoint | null) => void;
  onSelect: (p: FeasiblePoint) => void;
}

function Heatmap({ result, selected, hover, setHover, onSelect }: HeatmapProps) {
  const { points, solvedDim, gridDims } = result;
  const [a, b] = gridDims;
  const xs = [...new Set(points.map((p) => p.ext[a]))].sort((p, q) => p - q);
  const ys = [...new Set(points.map((p) => p.ext[b]))].sort((p, q) => p - q);
  if (xs.length > MAX_AXIS_CELLS || ys.length > MAX_AXIS_CELLS) {
    return <p className="muted">Grid too large to draw ({xs.length} × {ys.length}); increase the step to see the map.</p>;
  }
  const vals = points.map((p) => p.ext[solvedDim]);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const cell = Math.max(4, Math.min(22, Math.floor(560 / Math.max(xs.length, ys.length))));
  const ml = 48;
  const mb = 34;
  const W = ml + xs.length * cell + 8;
  const H = ys.length * cell + mb + 8;
  const xi = new Map(xs.map((v, i) => [v, i]));
  const yi = new Map(ys.map((v, i) => [v, i]));
  const tx = Math.max(1, Math.ceil(32 / cell));
  const ty = Math.max(1, Math.ceil(16 / cell));
  const tip = hover;
  return (
    <div className="heatmap">
      <h3>
        {cap(DIM_NAMES[solvedDim])} (external) by {DIM_NAMES[a]} × {DIM_NAMES[b]} — click a cell to select
      </h3>
      <div className="legend">
        <span>{r1(lo)} mm</span>
        <span className="ramp" style={{ background: `linear-gradient(to right, ${RAMP.join(',')})` }} />
        <span>{r1(hi)} mm</span>
        <span className="muted">{tip ? `${DIM_NAMES[a]} ${r1(tip.ext[a])} × ${DIM_NAMES[b]} ${r1(tip.ext[b])} → ${DIM_NAMES[solvedDim]} ${r1(tip.ext[solvedDim])} mm` : ' '}</span>
      </div>
      <svg width={W} height={H} role="img" aria-label="Feasible combinations heatmap" onMouseLeave={() => setHover(null)}>
        {points.map((p) => {
          const x = ml + xi.get(p.ext[a])! * cell;
          const y = 4 + (ys.length - 1 - yi.get(p.ext[b])!) * cell;
          const isSel = samePoint(selected, p);
          return (
            <rect
              key={`${p.ext[a]}-${p.ext[b]}`}
              x={x + 0.5}
              y={y + 0.5}
              width={cell - 1}
              height={cell - 1}
              rx={Math.min(3, cell / 4)}
              fill={rampColor(hi === lo ? 0.5 : (p.ext[solvedDim] - lo) / (hi - lo))}
              stroke={isSel ? '#ffffff' : hover === p ? '#9c9c9c' : 'none'}
              strokeWidth={isSel ? 2 : 1}
              onMouseEnter={() => setHover(p)}
              onClick={() => onSelect(p)}
              style={{ cursor: 'pointer' }}
            >
              <title>
                {`${DIM_NAMES[a]} ${r1(p.ext[a])}, ${DIM_NAMES[b]} ${r1(p.ext[b])} → ${DIM_NAMES[solvedDim]} ${r1(p.ext[solvedDim])} mm (ext)`}
              </title>
            </rect>
          );
        })}
        {xs.map((v, i) =>
          i % tx === 0 ? (
            <text key={`x${v}`} x={ml + i * cell + cell / 2} y={4 + ys.length * cell + 13} className="tick" textAnchor="middle">
              {r1(v)}
            </text>
          ) : null,
        )}
        {ys.map((v, i) =>
          i % ty === 0 ? (
            <text key={`y${v}`} x={ml - 4} y={4 + (ys.length - 1 - i) * cell + cell / 2 + 4} className="tick" textAnchor="end">
              {r1(v)}
            </text>
          ) : null,
        )}
        <text x={ml + (xs.length * cell) / 2} y={H - 4} className="axis" textAnchor="middle">
          {cap(DIM_NAMES[a])} (ext, mm)
        </text>
      </svg>
      <div className="muted small">Vertical axis: {DIM_NAMES[b]} (ext, mm)</div>
    </div>
  );
}
