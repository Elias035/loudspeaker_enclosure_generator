import { useState } from 'react';
import { ENCLOSURE_NAMES, type Enclosure, type Project, type VentSpec, type VerticalAlign } from '../core/types';
import { NumField } from './NumField';
import { flangeGap, pairKey } from '../core/layout';
import { Diagram, FileButton, Fold, Row, SpecTable } from './FormRow';
import { driverMatches, type VxeEnclosure } from '../core/vxeFile';
import type { VxeBasisControl } from './vxeSource';
import type { VentModelControl } from './driverDbSource';
import { VentPrompts, VentRequirements } from './VentRequirements';
import { refCount } from '../core/ventTuning';
import { DEFAULT_ROUND_VENT_WALL } from '../core/bounds';
import {
  ClearancesDiagram,
  LayoutDiagram,
  marginLabels,
  PanelsDiagram,
  VentFront,
  VentSide,
  type HotProps,
} from './Diagrams';

const fmt = (v: number, digits = 1) => String(Number(v.toFixed(digits)));

type VxeRow = [string, string | [string, string]];

/** Input as VituixCAD has it: the voltage and, beside it, the power to Re. */
const input = (eg: number, pg?: number): VxeRow[1] =>
  pg === undefined ? `${fmt(eg, 2)} V` : [`${fmt(eg, 2)} V`, `${fmt(pg, pg < 10 ? 2 : 1)} W`];

/** What a VituixCAD file sets, one property per row (vent area per vent, as VituixCAD has it). */
function vxeRows(v: VxeEnclosure): VxeRow[] {
  const n = v.vent?.count ?? 0;
  return [
    ['Driver', `${v.driver.name}${v.driver.n > 1 ? `, ${v.driver.count}` : ''}`],
    ['Type', ENCLOSURE_NAMES[v.type]],
    ['Net volume', `${fmt(v.vb)} L`],
    ...(v.vent
      ? ([
          ['Vents', String(n)],
          ['Area', `${n > 1 ? `${n} × ` : ''}${fmt(v.vent.areaCm2)} cm²`],
          ['Length', `${fmt(v.vent.lengthCm * 10)} mm`],
          ['End correction', `${v.vent.endCorrection} × Ø`],
        ] as VxeRow[])
      : []),
    ['Fb', `${fmt(v.fb)} Hz`],
    ...(v.eg !== undefined ? ([['Input', input(v.eg, v.pg)]] as VxeRow[]) : []),
  ];
}

interface Props {
  project: Project;
  onChange: (p: Project) => void;
  vxe: VxeBasisControl;
  ventModel: VentModelControl;
}

export function ProjectForm({ project: p, onChange, vxe, ventModel }: Props) {
  const [hotId, setHot] = useState<string | null>(null);
  const [ventOpen, setVentOpen] = useState(false);
  const hot: HotProps = { hot: hotId, onHot: setHot };

  const set = <K extends keyof Project>(k: K, v: Project[K]) => onChange({ ...p, [k]: v });
  const L = p.layout;
  const V = p.vent;
  const slot = V.shape === 'slot';
  const setVent = (v: Partial<VentSpec>) => set('vent', { ...V, ...v });
  /** Values come from a VituixCAD file: their controls are hidden. */
  const linked = !!p.basis?.linked;
  const status = linked ? vxe.status : null;
  const bassReflex = p.enclosure === 'bassReflex';
  const margins = marginLabels(L.align);
  const num = (value: number, onSet: (v: number) => void, step?: number) => (
    <NumField value={value} step={step} min={0} onChange={(v) => v !== undefined && onSet(v)} />
  );

  return (
    <section className="card">
      <h2>Enclosure</h2>
      <div className="enclosure-head">
        {!linked && (
          <select
            className="enclosure-type"
            value={p.enclosure}
            title="Enclosure type"
            onChange={(e) => set('enclosure', e.target.value as Enclosure)}
          >
            <option value="closed">{ENCLOSURE_NAMES.closed}</option>
            <option value="bassReflex">{ENCLOSURE_NAMES.bassReflex}</option>
          </select>
        )}
        <span className="vxe-pick row tight">
          {(() => {
            const title = `Choose a VituixCAD enclosure file (.vxe) to base this enclosure on: type, net volume and vent area, length and number come from the file${
              vxe.canFollow ? ' and follow it whenever VituixCAD saves it again' : ' (this browser reads it once; Chrome or Edge follow later saves)'
            }.`;
            return p.basis ? (
              <FileButton file={p.basis.file} title={title} onClick={vxe.choose} />
            ) : (
              <button title={title} onClick={vxe.choose}>
                Choose .vxe…
              </button>
            );
          })()}
          <label title="On: the acoustic values come from the .vxe file. Off: standalone, the values stay and can be edited.">
            <input type="checkbox" disabled={!p.basis} checked={linked} onChange={(e) => vxe.setLinked(e.target.checked)} /> link
            .vxe
          </label>
        </span>
      </div>
      {status && 'ok' in status && (
        <>
          {!driverMatches(p.drivers, status.ok) && (
            <p className="softwarn">
              no driver like “{status.ok.driver.model}” in the driver list (file is for {status.ok.driver.count})
            </p>
          )}
          {status.builtIn && (
            <p className="muted small">
              the example's file, built into the app (it follows no file on disk).{' '}
              <button className="quiet" onClick={vxe.choose}>
                Choose .vxe…
              </button>
            </p>
          )}
          {status.once && (
            <p className="muted small">
              read once: this browser can't follow the file, re-open it after saving in VituixCAD.{' '}
              <button className="quiet" onClick={vxe.choose}>
                Re-open
              </button>
            </p>
          )}
        </>
      )}
      {status && 'needsPermission' in status && (
        <p className="muted small">
          the browser needs your OK to read {status.file} again.{' '}
          <button onClick={vxe.reconnect}>Reconnect</button>
        </p>
      )}
      {status && 'needsFile' in status && (
        <p className="muted small">
          choose {status.file} again to read it (the last values stay).{' '}
          <button onClick={vxe.choose}>Choose .vxe…</button>
        </p>
      )}
      {status && 'problems' in status && (
        <div className="diagnosis small">
          can't use {status.file} (the last values stay):
          <ul>
            {status.problems.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {status && 'ok' in status && (
        <Fold label="details">
          <SpecTable rows={vxeRows(status.ok)} />
        </Fold>
      )}

      {!linked && (
        <div className="form3">
          <Row label="Net volume" unit="L">
            {num(p.netVolumeL, (v) => set('netVolumeL', v), 0.1)}
          </Row>
        </div>
      )}

      <details className="collapsible">
        <summary>Material</summary>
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
          {bassReflex && (
            <Row label="Vent wall (round)" unit="mm" dim="material.ventWallRound" hot={hot}>
              <NumField
                optional
                min={0}
                step={0.1}
                value={p.material.ventWallRound}
                placeholder={String(DEFAULT_ROUND_VENT_WALL)}
                title={`Wall of a round vent tube. Empty: ${DEFAULT_ROUND_VENT_WALL} mm, a typical PVC pipe wall (Ø110 drain pipe). Standard pipes (Snap Ø) use their own wall.`}
                onChange={(v) => set('material', { ...p.material, ventWallRound: v })}
              />
            </Row>
          )}
          {bassReflex && (
            <Row label="Vent wall (rectangular)" unit="mm" dim="material.ventWallRect" hot={hot}>
              <NumField
                optional
                min={0}
                value={p.material.ventWallRect}
                placeholder={String(p.material.panel)}
                title="Wall of a rectangular vent tube. Empty: same as the panels (a slot built from board)."
                onChange={(v) => set('material', { ...p.material, ventWallRect: v })}
              />
            </Row>
          )}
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
        <Diagram>
          <PanelsDiagram {...hot} />
        </Diagram>
      </details>

      {bassReflex && (
        <details className="collapsible" onToggle={(e) => setVentOpen(e.currentTarget.open)}>
          <summary>Vent</summary>
          <div className="form3">
            <Row label="Number of vents">
              <select
                value={slot ? 1 : V.count}
                disabled={slot}
                title={
                  slot
                    ? 'A slot is always one vent.'
                    : `Vents to build. Each count gets its own length on the tuning curve, so Fb stays the same as for the vent as set${
                        linked ? ' in the file' : ''
                      }. Auto: one vent when it fits, else two.`
                }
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
            {V.count !== 1 && !slot && (
              <p className="softwarn">
                {V.count === 2 ? 'Two vents' : 'Number of vents auto'} makes the search slow: a few seconds after each change.
              </p>
            )}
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
            {V.count !== 1 && !slot && (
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
            {!linked && (
              <Row label="Length" unit="mm" dim="vent.length" hot={hot}>
                <NumField
                  value={V.length}
                  min={0}
                  title="Physical tube length, including the panel it is mounted in"
                  onChange={(v) => v !== undefined && setVent({ length: v })}
                />
              </Row>
            )}
            <Row label="Shape">
              <select
                value={V.shape}
                title="Round: a tube (Snap Ø in Free parameters limits it to standard pipes). Rectangular: square when it fits, else flatter, up to Max squeeze. Slot: one vent across the whole inside width, along the bottom panel (else the top); the side panels and that panel are three of its walls, a shelf the fourth."
                onChange={(e) => setVent({ shape: e.target.value as VentSpec['shape'] })}
              >
                <option value="round">round</option>
                <option value="rect">rect.</option>
                <option value="slot">slot</option>
              </select>
            </Row>
            {!linked && (
              <Row label="Inner area (total)" unit="cm²" dim="vent.size" hot={hot}>
                <NumField
                  value={V.areaCm2}
                  step={0.1}
                  min={0}
                  title={`All vents of the vent as set together (${refCount(V)} vent${refCount(V) > 1 ? 's' : ''}; with Number of vents auto, area and length are for one vent)`}
                  onChange={(v) => v !== undefined && setVent({ areaCm2: v })}
                />
              </Row>
            )}
            {!linked && (
              <Row label="End correction" unit="× Ø">
                <NumField
                  value={V.endCorrection}
                  step={0.01}
                  min={0}
                  title="VituixCAD's end correction: both ends together, in units of one vent's Ø. Default 0.732 (one flanged, one free end). Sets the tuning curve and the vent resonance."
                  onChange={(v) => v !== undefined && setVent({ endCorrection: v })}
                />
              </Row>
            )}
            {V.shape === 'rect' && (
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
            <Row label="Outer end radius" unit="mm" dim="vent.endRadiusOuter" hot={hot}>
              <NumField
                optional
                min={0}
                step={0.1}
                value={V.endRadiusOuter}
                placeholder="0"
                disabled={slot}
                title={
                  slot
                    ? 'Not supported for slots'
                    : "A quarter-round on the edge of the vent opening at the face of the panel it is mounted in (a router roundover, or a flared port flange). Empty or 0: sharp. The vent is built longer by as much as the rounded end takes off its effective length, so Fb stays as in VituixCAD; the opening on the panel grows by the radius on each side. A rectangular tube uses a panel as one of its walls only when the radius fits in that panel's thickness."
                }
                onChange={(v) => setVent({ endRadiusOuter: v })}
              />
            </Row>
            <Row label="Inner end radius" unit="mm" dim="vent.endRadiusInner" hot={hot}>
              <NumField
                optional
                min={0}
                step={0.1}
                value={V.endRadiusInner}
                placeholder="0"
                disabled={slot}
                title={
                  slot
                    ? 'Not supported for slots'
                    : "A quarter-round flare at the tube's inner end, turning outward (a flared port end, or a rounded tube end). Empty or 0: sharp. The vent is built longer by as much as the rounded end takes off its effective length, so Fb stays as in VituixCAD; the lip keeps the clearances at the inner end, and Vent back (min) is measured from it."
                }
                onChange={(v) => setVent({ endRadiusInner: v })}
              />
            </Row>
          </div>
          <VentRequirements project={p} setVent={setVent} linked={linked} ventModel={ventModel}>
            <Diagram>
              <VentFront vent={V} {...hot} />
              <VentSide rounded={!slot} {...hot} />
            </Diagram>
          </VentRequirements>
        </details>
      )}
      {/* Folded, what needs action still shows, right under the Vent header. */}
      {bassReflex && !ventOpen && (
        <div className="foldprompts">
          <VentPrompts project={p} linked={linked} ventModel={ventModel} />
        </div>
      )}

      <details className="collapsible">
        <summary>Baffle layout</summary>
        <div className="form3">
          <Row label="Symmetric">
            <input
              type="checkbox"
              checked={p.symmetric}
              title="Every element on the vertical centre line, or in a mirrored left/right pair"
              onChange={(e) => set('symmetric', e.target.checked)}
            />
          </Row>
          <Row label="Driver position" dim="layout.align" hot={hot}>
            <select
              value={L.align}
              title="Top: drivers sit exactly at the top margin; extra baffle height goes below. Centre: drivers sit in the middle (with a front slot: in the middle of the baffle above it); both margins only set a minimum height. Auto: the drivers may sit anywhere between the margins, per design (Free parameters: Tweeter height / Tweeter to top)."
              onChange={(e) => set('layout', { ...L, align: e.target.value as VerticalAlign })}
            >
              <option value="top">top</option>
              <option value="center">centre</option>
              <option value="auto">auto</option>
            </select>
          </Row>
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
          {bassReflex && (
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
          <div className="formsep" />
          <Row label="Driver side (min)" unit="mm" dim="clearances.basket" hot={hot}>
            {num(p.clearances.basket, (v) => set('clearances', { ...p.clearances, basket: v }))}
          </Row>
          {bassReflex && (
            <Row label="Vent side (min)" unit="mm" dim="clearances.ventSide" hot={hot}>
              <NumField
                optional
                min={0}
                value={p.clearances.ventSide}
                placeholder="0"
                title="Least space between a vent tube and the side, top and bottom panels. Empty: tubes may touch them. A tube that uses a panel as its wall sits against it."
                onChange={(v) => set('clearances', { ...p.clearances, ventSide: v })}
              />
            </Row>
          )}
        </div>
        <Diagram>
          <LayoutDiagram align={L.align} vent={bassReflex ? V : undefined} {...hot} />
          <ClearancesDiagram vent={bassReflex} {...hot} />
        </Diagram>
      </details>

    </section>
  );
}
