import { useState, type ReactNode } from 'react';
import type { Enclosure, Project, VentSpec, VerticalAlign } from '../core/types';
import { NumField } from './NumField';
import {
  ClearancesDiagram,
  LabelText,
  LayoutDiagram,
  marginLabels,
  PanelsDiagram,
  VentFront,
  VentSide,
  type HotProps,
} from './Diagrams';

interface Props {
  project: Project;
  onChange: (p: Project) => void;
}

interface RowProps {
  label: string;
  children: ReactNode;
  unit?: ReactNode;
  /** Id of the dimension this field sets in a diagram; links field and dimension highlighting. */
  dim?: string;
  hot?: HotProps;
  /** Shown dimmed: the value only acts as a minimum with the current settings. */
  inactive?: boolean;
}

/** One form row: label | value | unit. All rows share the same columns so values line up. */
function Row({ label, children, unit, dim, hot, inactive }: RowProps) {
  const link =
    dim && hot
      ? {
          onMouseEnter: () => hot.onHot(dim),
          onMouseLeave: () => hot.onHot(null),
          onFocus: () => hot.onHot(dim),
          onBlur: () => hot.onHot(null),
        }
      : {};
  return (
    <>
      <label className={[dim && hot?.hot === dim ? 'hot' : '', inactive ? 'inactive' : ''].join(' ').trim() || undefined} {...link}>
        <LabelText label={label} />
      </label>
      <span className="val" {...link}>
        {children}
      </span>
      <span className="unit">{unit}</span>
    </>
  );
}

/** Schematic under a section's fields: open the first time its section is opened, then folds as the user leaves it. */
function Diagram({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <details className="diagram" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>diagram</summary>
      {children}
    </details>
  );
}

export function ProjectForm({ project: p, onChange }: Props) {
  const [hotId, setHot] = useState<string | null>(null);
  const hot: HotProps = { hot: hotId, onHot: setHot };

  const set = <K extends keyof Project>(k: K, v: Project[K]) => onChange({ ...p, [k]: v });
  const L = p.layout;
  const V = p.vent;
  const setVent = (v: Partial<VentSpec>) => set('vent', { ...V, ...v });
  const vented = p.enclosure === 'vented';
  const margins = marginLabels(L.align);
  const num = (value: number, onSet: (v: number) => void, step?: number) => (
    <NumField value={value} step={step} min={0} onChange={(v) => v !== undefined && onSet(v)} />
  );

  return (
    <section className="card">
      <h2>Enclosure</h2>
      <select
        className="enclosure-type"
        value={p.enclosure}
        title="Enclosure type"
        onChange={(e) => set('enclosure', e.target.value as Enclosure)}
      >
        <option value="closed">closed</option>
        <option value="vented">vented</option>
      </select>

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
      </div>

      <details className="collapsible">
        <summary>Panels</summary>
        <div className="form3">
          <Row label="Panel thickness" unit="mm" dim="material.panel" hot={hot}>
            {num(p.material.panel, (v) => set('material', { ...p.material, panel: v }))}
          </Row>
          <Row label="Baffle thickness" unit="mm" dim="material.baffle" hot={hot}>
            <NumField
              optional
              min={0}
              value={p.material.baffle}
              placeholder={String(p.material.panel)}
              title="Empty: same as the panels"
              onChange={(v) => set('material', { ...p.material, baffle: v })}
            />
          </Row>
        </div>
        <Diagram>
          <PanelsDiagram {...hot} />
        </Diagram>
      </details>

      {vented && (
        <>
          <h3>Vent</h3>
          <div className="form3">
            <Row label="Number of vents">
              <select value={V.count} onChange={(e) => setVent({ count: Number(e.target.value) as 1 | 2 })}>
                <option value={1}>1</option>
                <option value={2}>2</option>
              </select>
            </Row>
            <Row label="Vent length (incl. panel)" unit="mm" dim="vent.length" hot={hot}>
              {num(V.length, (v) => setVent({ length: v }))}
            </Row>
            <Row label="Shape">
              <select value={V.shape} onChange={(e) => setVent({ shape: e.target.value as VentSpec['shape'] })}>
                <option value="round">round</option>
                <option value="rect">rectangular</option>
              </select>
            </Row>
            {V.shape === 'round' ? (
              <Row
                label="Inner size (each)"
                dim="vent.size"
                hot={hot}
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
                <Row label="Inner size (each)" unit="cm²" dim="vent.size" hot={hot}>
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
            <Row label="Wall thickness" unit="mm" dim="vent.wall" hot={hot}>
              {num(V.wall, (v) => setVent({ wall: v }))}
            </Row>
          </div>
          <Diagram>
            <VentFront vent={V} show={['vent.size', 'vent.wall']} {...hot} />
            <VentSide show={['vent.length']} {...hot} />
          </Diagram>
        </>
      )}

      <details className="collapsible">
        <summary>Baffle layout</summary>
        <div className="form3">
          <Row label={margins.top} unit="mm" dim="layout.marginTop" hot={hot} inactive={!margins.topActive}>
            {num(L.marginTop, (v) => set('layout', { ...L, marginTop: v }))}
          </Row>
          <Row label="Driver flange gap" unit="mm" dim="layout.gap" hot={hot}>
            {num(L.gap, (v) => set('layout', { ...L, gap: v }))}
          </Row>
          {vented && (
            <Row label="Vent and driver gap" unit="mm" dim="vent.flangeGap" hot={hot}>
              {num(V.flangeGap, (v) => setVent({ flangeGap: v }))}
            </Row>
          )}
          <Row label={margins.bottom} unit="mm" dim="layout.marginBottom" hot={hot} inactive={!margins.bottomActive}>
            {num(L.marginBottom, (v) => set('layout', { ...L, marginBottom: v }))}
          </Row>
          <Row label="Side margin (min)" unit="mm" dim="layout.marginSide" hot={hot}>
            {num(L.marginSide, (v) => set('layout', { ...L, marginSide: v }))}
          </Row>
          <Row label="Driver position" dim="layout.align" hot={hot}>
            <select
              value={L.align}
              title="Top: drivers sit at the top margin. Bottom: at the bottom margin. Centre: in the middle. Any extra baffle height goes to the other side(s); those margins only set a minimum height."
              onChange={(e) => set('layout', { ...L, align: e.target.value as VerticalAlign })}
            >
              <option value="top">top</option>
              <option value="center">centre</option>
              <option value="bottom">bottom</option>
            </select>
          </Row>
        </div>
        <Diagram>
          <LayoutDiagram align={L.align} {...hot} />
          {vented && <VentFront vent={V} show={['vent.flangeGap']} {...hot} />}
        </Diagram>
      </details>

      <details className="collapsible">
        <summary>Clearances</summary>
        <div className="form3">
          <Row label="Driver side" unit="mm" dim="clearances.basket" hot={hot}>
            {num(p.clearances.basket, (v) => set('clearances', { ...p.clearances, basket: v }))}
          </Row>
          <Row label="Driver back" unit="mm" dim="clearances.rear" hot={hot}>
            {num(p.clearances.rear, (v) => set('clearances', { ...p.clearances, rear: v }))}
          </Row>
          {vented && (
            <>
              <Row label="Vent side" unit="mm" dim="vent.sideClearance" hot={hot}>
                {num(V.sideClearance, (v) => setVent({ sideClearance: v }))}
              </Row>
              <Row label="Vent back" unit="mm" dim="vent.endGap" hot={hot}>
                {num(V.endGap, (v) => setVent({ endGap: v }))}
              </Row>
            </>
          )}
        </div>
        <Diagram>
          <ClearancesDiagram vented={vented} {...hot} />
        </Diagram>
      </details>
    </section>
  );
}
