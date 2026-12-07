import { useState } from 'react';
import type { Enclosure, Project, VentSpec, VerticalAlign } from '../core/types';
import { NumField } from './NumField';
import { flangeGap, pairKey } from '../core/layout';
import { Diagram, Row } from './FormRow';
import {
  ClearancesDiagram,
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
      <div className="enclosure-head">
        <select
          className="enclosure-type"
          value={p.enclosure}
          title="Enclosure type"
          onChange={(e) => set('enclosure', e.target.value as Enclosure)}
        >
          <option value="closed">closed</option>
          <option value="vented">vented</option>
        </select>
        <label title="Every element on the vertical centre line, or in a mirrored left/right pair">
          <input type="checkbox" checked={p.symmetric} onChange={(e) => set('symmetric', e.target.checked)} /> symmetric
        </label>
      </div>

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
          <h3 className="section">Vent</h3>
          <div className="form3">
            <Row label="Number of vents">
              <select
                value={V.count}
                title="Auto: one vent when it fits, else two"
                onChange={(e) => {
                  const v = e.target.value;
                  setVent({ count: v === 'auto' ? 'auto' : (Number(v) as 1 | 2) });
                }}
              >
                <option value="auto">auto</option>
                <option value={1}>1</option>
                <option value={2}>2</option>
              </select>
            </Row>
            <Row label="Location">
              <select
                value={V.location}
                title="Auto: front when it fits, else rear. Front vents may sit anywhere on the baffle, also beside a driver."
                onChange={(e) => setVent({ location: e.target.value as VentSpec['location'] })}
              >
                <option value="auto">auto</option>
                <option value="front">front</option>
                <option value="rear">rear</option>
              </select>
            </Row>
            {V.count !== 1 && (
              <Row label="Arrangement (2 vents)">
                <select
                  value={V.arrangement}
                  title="Auto: side by side when it fits, else stacked; front vents may also sit apart (different row and column)."
                  onChange={(e) => setVent({ arrangement: e.target.value as VentSpec['arrangement'] })}
                >
                  <option value="auto">auto</option>
                  <option value="side">side by side</option>
                  <option value="stacked">stacked</option>
                </select>
              </Row>
            )}
            <Row label="Vent length (incl. panel)" unit="mm" dim="vent.length" hot={hot}>
              {num(V.length, (v) => setVent({ length: v }))}
            </Row>
            <Row label="Shape">
              <select
                value={V.shape}
                title="Auto: round or square when it fits, else flatter rectangles"
                onChange={(e) => setVent({ shape: e.target.value as VentSpec['shape'] })}
              >
                <option value="auto">auto</option>
                <option value="round">round</option>
                <option value="rect">rectangular</option>
              </select>
            </Row>
            <Row label="Inner area (total)" unit="cm²" dim="vent.size" hot={hot}>
              <NumField
                value={V.areaCm2}
                step={0.1}
                min={0}
                title="All vents together; two vents each get half"
                onChange={(v) => v !== undefined && setVent({ areaCm2: v })}
              />
            </Row>
            {V.shape !== 'round' && (
              <Row label="Max squeeze (long : short)" unit=": 1">
                <NumField
                  value={V.maxAspect}
                  step={0.5}
                  min={1}
                  title="Square when it fits; flattened up to this ratio only when that helps placement"
                  onChange={(v) => v !== undefined && v >= 1 && setVent({ maxAspect: v })}
                />
              </Row>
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
          {p.drivers.slice(1).map((b, i) => {
            const a = p.drivers[i];
            return (
              <Row key={pairKey(a, b)} label={`Driver flange gap (${a.name} – ${b.name})`} unit="mm" dim="layout.gap" hot={hot}>
                {num(flangeGap(L, a, b), (v) =>
                  set('layout', { ...L, pairGaps: { ...L.pairGaps, [pairKey(a, b)]: v } }),
                )}
              </Row>
            );
          })}
          {vented && (
            <Row label="Vent and driver gap (min)" unit="mm" dim="vent.flangeGap" hot={hot}>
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
              title="Top: drivers sit exactly at the top margin; extra baffle height goes below. Centre: drivers sit in the middle; both margins only set a minimum height."
              onChange={(e) => set('layout', { ...L, align: e.target.value as VerticalAlign })}
            >
              <option value="top">top</option>
              <option value="center">centre</option>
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
          <Row label="Driver side (min)" unit="mm" dim="clearances.basket" hot={hot}>
            {num(p.clearances.basket, (v) => set('clearances', { ...p.clearances, basket: v }))}
          </Row>
          <Row label="Driver back (min)" unit="mm" dim="clearances.rear" hot={hot}>
            {num(p.clearances.rear, (v) => set('clearances', { ...p.clearances, rear: v }))}
          </Row>
        </div>
        {vented && (
          <ul className="autonotes">
            <li>Vent side: automatic, tubes may touch the panels.</li>
            <li>Vent back: automatic, at least the side of a square with one vent's area.</li>
          </ul>
        )}
        <Diagram>
          <ClearancesDiagram vented={vented} {...hot} />
        </Diagram>
      </details>
    </section>
  );
}
