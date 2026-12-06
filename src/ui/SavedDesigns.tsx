import { useRef, useState } from 'react';
import type { SavedDesign } from './storage';
import { internalLitres } from '../core/solver';

interface Props {
  saved: SavedDesign[];
  onLoad: (d: SavedDesign) => void;
  onDelete: (id: string) => void;
  onExport: () => void;
  onImport: (file: File) => void;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

export function SavedDesigns({ saved, onLoad, onDelete, onExport, onImport }: Props) {
  const [compare, setCompare] = useState<Set<string>>(new Set());
  const fileRef = useRef<HTMLInputElement>(null);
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
        <p className="muted">None yet. Select a feasible combination and save it.</p>
      ) : (
        <table className="saved">
          <thead>
            <tr>
              <th title="Compare">⇄</th>
              <th>Name</th>
              <th>Ext W×H×D (mm)</th>
              <th>Net</th>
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
                <td className="numcell">{d.project.netVolumeL} L</td>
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
                    <th key={d.id}>{d.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['Ext W', (d) => r1(d.box.ext.w)],
                    ['Ext H', (d) => r1(d.box.ext.h)],
                    ['Ext D', (d) => r1(d.box.ext.d)],
                    ['Int W×H×D', (d) => `${r1(d.box.int.w)}×${r1(d.box.int.h)}×${r1(d.box.int.d)}`],
                    ['Footprint (cm²)', (d) => r1((d.box.ext.w * d.box.ext.d) / 100)],
                    ['Baffle area (cm²)', (d) => r1((d.box.ext.w * d.box.ext.h) / 100)],
                    ['External vol. (L)', (d) => ((d.box.ext.w * d.box.ext.h * d.box.ext.d) / 1e6).toFixed(1)],
                    ['Internal vol. (L)', (d) => internalLitres(d.box.int).toFixed(2)],
                    ['Net (L)', (d) => d.project.netVolumeL],
                    ['Panel / baffle', (d) => `${d.project.material.panel} / ${d.project.material.baffle}`],
                    ['Drivers', (d) => d.project.drivers.map((x) => x.name).join(', ')],
                  ] as [string, (d: SavedDesign) => string | number][]
                ).map(([label, f]) => (
                  <tr key={label}>
                    <td>{label}</td>
                    {chosen.map((d) => (
                      <td key={d.id} className="numcell">
                        {f(d)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {saved.length > 0 && chosen.length < 2 && <p className="muted small">Tick two or more designs to compare.</p>}

      <div className="row">
        <button onClick={onExport}>Export JSON</button>
        <button onClick={() => fileRef.current?.click()}>Import JSON</button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImport(f);
            e.target.value = '';
          }}
        />
      </div>
    </section>
  );
}
