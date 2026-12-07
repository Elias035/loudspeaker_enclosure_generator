import type { ReactNode } from 'react';
import type { Enclosure, Project, VentSpec, VerticalAlign } from '../core/types';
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
  const V = p.vent;
  const setVent = (v: Partial<VentSpec>) => set('vent', { ...V, ...v });
  const num = (value: number, onSet: (v: number) => void, step?: number) => (
    <NumField value={value} step={step} min={0} onChange={(v) => v !== undefined && onSet(v)} />
  );

  return (
    <section className="card">
      <h2>Box</h2>
      <div className="form3">
        <Row label="Enclosure">
          <select value={p.enclosure} onChange={(e) => set('enclosure', e.target.value as Enclosure)}>
            <option value="closed">closed</option>
            <option value="vented">vented</option>
          </select>
        </Row>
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

      {p.enclosure === 'vented' && (
        <>
          <h3>Vent</h3>
          <div className="form3">
            <Row label="Shape">
              <select value={V.shape} onChange={(e) => setVent({ shape: e.target.value as VentSpec['shape'] })}>
                <option value="round">round</option>
                <option value="rect">rectangular</option>
              </select>
            </Row>
            {V.shape === 'round' ? (
              <Row
                label="Inner size (each)"
                unit={
                  <select
                    value={V.sizeBy}
                    title="Give the inner diameter or the inner area"
                    onChange={(e) => setVent({ sizeBy: e.target.value as VentSpec['sizeBy'] })}
                  >
                    <option value="diameter">mm Ø</option>
                    <option value="area">cm²</option>
                  </select>
                }
              >
                {V.sizeBy === 'diameter'
                  ? num(V.diameter, (v) => setVent({ diameter: v }))
                  : num(V.areaCm2, (v) => setVent({ areaCm2: v }), 0.1)}
              </Row>
            ) : (
              <>
                <Row label="Inner area (each)" unit="cm²">
                  {num(V.areaCm2, (v) => setVent({ areaCm2: v }), 0.1)}
                </Row>
                <Row label="Max squeeze (long : short)" unit=": 1">
                  <NumField
                    value={V.maxAspect}
                    step={0.5}
                    min={1}
                    title="Square when it fits; flattened up to this ratio only when that helps placement"
                    onChange={(v) => v !== undefined && v >= 1 && setVent({ maxAspect: v })}
                  />
                </Row>
              </>
            )}
            <Row label="Tube length (incl. panel)" unit="mm">
              {num(V.length, (v) => setVent({ length: v }))}
            </Row>
            <Row label="Wall thickness" unit="mm">
              {num(V.wall, (v) => setVent({ wall: v }))}
            </Row>
            <Row label="Clearance at inner end" unit="mm">
              {num(V.endGap, (v) => setVent({ endGap: v }))}
            </Row>
            <Row label="Clearance from inner sides" unit="mm">
              {num(V.sideClearance, (v) => setVent({ sideClearance: v }))}
            </Row>
            <Row label="Gap between vent and flange" unit="mm">
              {num(V.flangeGap, (v) => setVent({ flangeGap: v }))}
            </Row>
            <Row label="Number of vents">
              <select value={V.count} onChange={(e) => setVent({ count: Number(e.target.value) as 1 | 2 })}>
                <option value={1}>1</option>
                <option value={2}>2</option>
              </select>
            </Row>
          </div>
        </>
      )}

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
