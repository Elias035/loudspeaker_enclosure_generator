import { useState } from 'react';
import type { SavedDesign } from './storage';
import { describeVent, ventPerformance } from './ventText';
import { baffleOf } from '../core/bounds';
import { ENCLOSURE_NAMES } from '../core/types';

interface Props {
  saved: SavedDesign[];
  onLoad: (d: SavedDesign) => void;
  onDelete: (id: string) => void;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

interface CompareRow {
  label: string;
  unit: string;
  value: (d: SavedDesign) => string | number;
  /** Leave the row out when every design has the same value. */
  hideIfSame?: boolean;
}

const COMPARE_ROWS: CompareRow[] = [
  { label: 'Footprint', unit: 'cm²', value: (d) => r1((d.box.ext.w * d.box.ext.d) / 100) },
  { label: 'Baffle area', unit: 'cm²', value: (d) => r1((d.box.ext.w * d.box.ext.h) / 100) },
  { label: 'Net volume', unit: 'L', value: (d) => r2(d.project.netVolumeL) },
  { label: 'Panel / baffle', unit: 'mm', value: (d) => `${d.project.material.panel} / ${baffleOf(d.project.material)}` },
  { label: 'Drivers', unit: '', value: (d) => d.project.drivers.map((x) => x.name).join(', '), hideIfSame: true },
  { label: 'Vent', unit: '', value: (d) => (d.vent ? describeVent(d.vent) : ENCLOSURE_NAMES.closed), hideIfSame: true },
  { label: 'Vent air velocity / resonance', unit: '', value: (d) => (d.vent ? ventPerformance(d.vent) : '—'), hideIfSame: true },
];

export function SavedDesigns({ saved, onLoad, onDelete }: Props) {
  const [compare, setCompare] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setCompare((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const chosen = saved.filter((d) => compare.has(d.id));

  return (
    <section className="card">
      <h2>Saved designs</h2>
      {saved.length === 0 ? (
        <p className="muted">None yet. Pick a size and press Save design.</p>
      ) : (
        <table className="saved">
          <thead>
            <tr>
              <th title="Tick to compare">⇄</th>
              <th>Name</th>
              <th className="right">W × H × D</th>
              <th className="right gapl">Net</th>
              <th></th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {saved.map((d) => (
              <tr key={d.id}>
                <td>
                  <input type="checkbox" checked={compare.has(d.id)} onChange={() => toggle(d.id)} />
                </td>
                <td>{d.name}</td>
                <td className="numcell">
                  {r1(d.box.ext.w)} × {r1(d.box.ext.h)} × {r1(d.box.ext.d)}
                </td>
                <td className="numcell gapl">{r2(d.project.netVolumeL)}</td>
                <td className="unit">L</td>
                <td className="nowrap">
                  <button onClick={() => onLoad(d)} title="Restore this design's inputs and dimensions">
                    Load
                  </button>
                  <button onClick={() => onDelete(d.id)} title="Delete">
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {chosen.length >= 2 && (
        <>
          <h3>Compare</h3>
          <div className="tablewrap">
            <table className="compare">
              <thead>
                <tr>
                  <th></th>
                  {chosen.map((d) => (
                    <th key={d.id} className="right">
                      {d.name}
                    </th>
                  ))}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {COMPARE_ROWS.map(({ label, unit, value, hideIfSame }) => {
                  const vals = chosen.map((d) => String(value(d)));
                  const same = vals.every((v) => v === vals[0]);
                  if (same && hideIfSame) return null;
                  return (
                    <tr key={label} className={same ? 'same' : ''}>
                      <td>{label}</td>
                      {vals.map((v, k) => (
                        <td key={chosen[k].id} className="numcell">
                          {v}
                        </td>
                      ))}
                      <td className="unit">{unit}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {saved.length > 0 && chosen.length < 2 && <p className="muted small">Tick two or more designs to compare.</p>}

    </section>
  );
}
