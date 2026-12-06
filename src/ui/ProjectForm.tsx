import type { ReactNode } from 'react';
import type { Project, VerticalAlign } from '../core/types';
import { NumField } from './NumField';

interface Props {
  project: Project;
  onChange: (p: Project) => void;
}

/** One form row: label | value | unit. All rows share the same columns so values line up. */
function Row({ label, children, unit }: { label: string; children: ReactNode; unit?: ReactNode }) {
  return (
    <>
      <label>{label}</label>
      <span className="val">{children}</span>
      <span className="unit">{unit}</span>
    </>
  );
}

export function ProjectForm({ project: p, onChange }: Props) {
  const set = <K extends keyof Project>(k: K, v: Project[K]) => onChange({ ...p, [k]: v });
  const L = p.layout;
  const num = (value: number, onSet: (v: number) => void, step?: number) => (
    <NumField value={value} step={step} min={0} onChange={(v) => v !== undefined && onSet(v)} />
  );

  return (
    <section className="card">
      <h2>Box</h2>
      <div className="form3">
        <Row label="Net volume" unit="L">
          {num(p.netVolumeL, (v) => set('netVolumeL', v), 0.1)}
        </Row>
        <Row
          label="Bracing allowance"
          unit={
            <select
              value={p.bracing.mode}
              onChange={(e) => set('bracing', { mode: e.target.value as 'percent' | 'litres', value: p.bracing.value })}
            >
              <option value="percent">% of net</option>
              <option value="litres">L</option>
            </select>
          }
        >
          {num(p.bracing.value, (v) => set('bracing', { ...p.bracing, value: v }), 0.1)}
        </Row>
        <Row label="Panel thickness" unit="mm">
          {num(p.material.panel, (v) => set('material', { ...p.material, panel: v }))}
        </Row>
        <Row label="Baffle thickness" unit="mm">
          {num(p.material.baffle, (v) => set('material', { ...p.material, baffle: v }))}
        </Row>
      </div>

      <details className="collapsible">
        <summary>Baffle layout</summary>
        <div className="form3">
          <Row label="Gap between flanges" unit="mm">
            {num(L.gap, (v) => set('layout', { ...L, gap: v }))}
          </Row>
          <Row label="Top margin" unit="mm">
            {num(L.marginTop, (v) => set('layout', { ...L, marginTop: v }))}
          </Row>
          <Row label="Bottom margin" unit="mm">
            {num(L.marginBottom, (v) => set('layout', { ...L, marginBottom: v }))}
          </Row>
          <Row label="Side margin (min)" unit="mm">
            {num(L.marginSide, (v) => set('layout', { ...L, marginSide: v }))}
          </Row>
          <Row label="Place drivers in">
            <select value={L.align} onChange={(e) => set('layout', { ...L, align: e.target.value as VerticalAlign })}>
              <option value="top">top</option>
              <option value="center">centre</option>
              <option value="bottom">bottom</option>
            </select>
          </Row>
        </div>
      </details>

      <details className="collapsible">
        <summary>Clearances</summary>
        <div className="form3">
          <Row label="Around baskets" unit="mm">
            {num(p.clearances.basket, (v) => set('clearances', { ...p.clearances, basket: v }))}
          </Row>
          <Row label="Behind deepest driver" unit="mm">
            {num(p.clearances.rear, (v) => set('clearances', { ...p.clearances, rear: v }))}
          </Row>
        </div>
      </details>
    </section>
  );
}
