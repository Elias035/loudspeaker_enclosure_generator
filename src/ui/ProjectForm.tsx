import type { DimConstraint, DimKey, Project, VerticalAlign } from '../core/types';
import { NumField } from './NumField';

interface Props {
  project: Project;
  onChange: (p: Project) => void;
}

const DIM_LABEL: Record<DimKey, string> = { w: 'Width', h: 'Height', d: 'Depth' };

export function ProjectForm({ project: p, onChange }: Props) {
  const set = <K extends keyof Project>(k: K, v: Project[K]) => onChange({ ...p, [k]: v });
  const setCon = (dim: DimKey, c: DimConstraint) => set('constraints', { ...p.constraints, [dim]: c });

  return (
    <section className="card">
      <h2>Box</h2>
      <div className="grid2">
        <label>Net volume (L)</label>
        <NumField value={p.netVolumeL} step={0.1} min={0} onChange={(v) => v !== undefined && set('netVolumeL', v)} />

        <label>Bracing allowance</label>
        <span className="row">
          <NumField
            value={p.bracing.value}
            step={0.1}
            min={0}
            width={56}
            onChange={(v) => v !== undefined && set('bracing', { ...p.bracing, value: v })}
          />
          <select
            value={p.bracing.mode}
            onChange={(e) => set('bracing', { mode: e.target.value as 'percent' | 'litres', value: p.bracing.value })}
          >
            <option value="percent">% of net</option>
            <option value="litres">L</option>
          </select>
        </span>

        <label>Panel thickness (mm)</label>
        <NumField
          value={p.material.panel}
          min={0}
          onChange={(v) => v !== undefined && set('material', { ...p.material, panel: v })}
        />

        <label>Baffle thickness (mm)</label>
        <NumField
          value={p.material.baffle}
          min={0}
          onChange={(v) => v !== undefined && set('material', { ...p.material, baffle: v })}
        />
      </div>

      <h3>Baffle layout</h3>
      <div className="grid2">
        <label>Gap between flanges</label>
        <NumField value={p.layout.gap} onChange={(v) => v !== undefined && set('layout', { ...p.layout, gap: v })} />
        <label>Top margin</label>
        <NumField
          value={p.layout.marginTop}
          onChange={(v) => v !== undefined && set('layout', { ...p.layout, marginTop: v })}
        />
        <label>Bottom margin</label>
        <NumField
          value={p.layout.marginBottom}
          onChange={(v) => v !== undefined && set('layout', { ...p.layout, marginBottom: v })}
        />
        <label>Side margin (min)</label>
        <NumField
          value={p.layout.marginSide}
          onChange={(v) => v !== undefined && set('layout', { ...p.layout, marginSide: v })}
        />
        <label>Horizontal offset</label>
        <NumField
          value={p.layout.offsetX}
          title="Column offset from the baffle centre, + = right (front view)"
          onChange={(v) => v !== undefined && set('layout', { ...p.layout, offsetX: v })}
        />
        <label>Stack position</label>
        <select
          value={p.layout.align}
          onChange={(e) => set('layout', { ...p.layout, align: e.target.value as VerticalAlign })}
        >
          <option value="top">Top</option>
          <option value="center">Centre</option>
          <option value="bottom">Bottom</option>
        </select>
      </div>

      <h3>Clearances (mm)</h3>
      <div className="grid2">
        <label>Around baskets</label>
        <NumField
          value={p.clearances.basket}
          onChange={(v) => v !== undefined && set('clearances', { ...p.clearances, basket: v })}
        />
        <label>Behind deepest driver</label>
        <NumField
          value={p.clearances.rear}
          onChange={(v) => v !== undefined && set('clearances', { ...p.clearances, rear: v })}
        />
      </div>

      <h3>Constraints (mm)</h3>
      <table className="constraints">
        <thead>
          <tr>
            <th></th>
            <th>Ref</th>
            <th>Min</th>
            <th>Max</th>
            <th>Fixed</th>
          </tr>
        </thead>
        <tbody>
          {(['w', 'h', 'd'] as DimKey[]).map((dim) => {
            const c = p.constraints[dim];
            return (
              <tr key={dim}>
                <td>{DIM_LABEL[dim]}</td>
                <td>
                  <select value={c.ref} onChange={(e) => setCon(dim, { ...c, ref: e.target.value as 'ext' | 'int' })}>
                    <option value="ext">ext</option>
                    <option value="int">int</option>
                  </select>
                </td>
                <td>
                  <NumField optional width={60} value={c.min} onChange={(v) => setCon(dim, { ...c, min: v })} />
                </td>
                <td>
                  <NumField optional width={60} value={c.max} onChange={(v) => setCon(dim, { ...c, max: v })} />
                </td>
                <td>
                  <NumField optional width={60} value={c.fixed} onChange={(v) => setCon(dim, { ...c, fixed: v })} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="grid2">
        <label>Search step (mm, external)</label>
        <NumField value={p.step} min={1} onChange={(v) => v !== undefined && v >= 1 && set('step', v)} />
      </div>
    </section>
  );
}
