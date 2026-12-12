import type { Project, VentSpec } from '../core/types';
import { refCount, velocityUse, ventSizing, type VentSize } from '../core/ventTuning';
import { NumField } from './NumField';
import { Row } from './FormRow';
import { pipeLabel } from '../core/pipes';
import type { VentModelControl } from './driverDbSource';

interface Props {
  project: Project;
  setVent: (v: Partial<VentSpec>) => void;
  /** The vent comes from a linked .vxe file. */
  linked: boolean;
  ventModel: VentModelControl;
}

const f1 = (v: number, digits = 1) => String(Number(v.toFixed(digits)));

/** `25.1 m/s (general), f₁ 772 Hz`. */
function perf(s: VentSize, p: Project): string {
  const parts: string[] = [];
  if (s.velocity !== undefined) parts.push(`${f1(s.velocity)} m/s (${velocityUse(p, s.velocity).label})`);
  if (Number.isFinite(s.resonanceHz)) parts.push(`f₁ ${f1(s.resonanceHz, 0)} Hz`);
  return parts.join(', ');
}

/** Where VituixCAD keeps its driver database. */
const DB_PATH = 'C:\\Users\\Public\\Documents\\VituixCAD\\Enclosure\\VituixCAD_Drivers.txt';

/**
 * Vent sizing: the air velocity at max input (the app's vent model, or VituixCAD's VmaxR typed in), and whether the solver keeps the vent as set or
 * offers any size with the same tuning (the Vent size slider in Free parameters). See docs/VENT_REQUIREMENTS.md.
 */
export function VentRequirements({ project: p, setVent, linked, ventModel: vm }: Props) {
  const V = p.vent;
  const sz = ventSizing(p);
  const vel = sz.velocity;
  const setVmax = (vmax: number | undefined) =>
    setVent({
      velocityRef:
        vmax === undefined
          ? undefined
          : {
              vmax,
              areaCm2: V.areaCm2,
              length: V.length,
              count: refCount(V),
              netVolumeL: p.netVolumeL,
              inputV: V.inputV,
              fileSig: V.fileSig,
            },
    });
  const range = sz.range;
  const db = vm.status;
  const modelled = vel.kind === 'ok' && vel.source === 'model' ? vel : null;
  const lengths = sz.sizes.filter((s) => s.count === sz.sizes[0]?.count).map((s) => s.length);

  return (
    <>
      <h3 className="section">Vent sizing</h3>
      {linked && (
        <div className="filerow small">
          <span className="muted">Driver data (VituixCAD):</span>
          <button
            className={db ? 'quiet' : undefined}
            title={`Choose VituixCAD's driver database (${DB_PATH}). With the linked .vxe, the app computes the vent's air velocity over frequency itself, so it can count velocity below f3 less (Rules: Vent velocity in band)${
              vm.canFollow
                ? '. Chosen once: it is read again whenever the .vxe is.'
                : ' (this browser reads it once per session).'
            }`}
            onClick={vm.choose}
          >
            {db ? `${db.file} ▾` : 'Choose VituixCAD_Drivers.txt…'}
          </button>
        </div>
      )}
      <div className="form3">
        <Row label="VmaxR (VituixCAD)" unit="m/s">
          {modelled ? (
            <span
              className="readout"
              title="Peak air velocity over all frequencies, from the app's vent model (what VituixCAD shows as VmaxR) for the vent as set at the file's input voltage."
            >
              {f1(modelled.peak.velocity)}
            </span>
          ) : (
            <NumField
              optional
              min={0}
              step={0.1}
              value={V.velocityRef?.vmax}
              placeholder="empty"
              title={
                'Peak air velocity VituixCAD shows in the info panel (STATISTICS → VmaxR) for the vent as set, with the input at the intended maximum. ' +
                'It applies to this vent, volume and input; read it again after changing them.'
              }
              onChange={setVmax}
            />
          )}
        </Row>
        <Row label="Vent size (Fb locked)">
          <select
            value={V.sizing}
            title="Fb stays as set either way. As set: build the vent with its area and length. Auto: any vent with the same tuning (VituixCAD's Fb locked), from the max air velocity down to the ideal one (Rules); pick it with the Vent size slider in Free parameters. Needs the air velocity: the vent model or VmaxR."
            onChange={(e) => setVent({ sizing: e.target.value as VentSpec['sizing'] })}
          >
            <option value="fixed">as set</option>
            <option value="auto">auto</option>
          </select>
        </Row>
      </div>
      <ul className="autonotes">
        <li>
          {linked ? 'From the file' : 'As set'}: {refCount(V) === 2 ? '2 × ' : ''}
          {f1(V.areaCm2 / refCount(V))} cm², {f1(V.length)} mm
          {V.inputV ? ` at ${f1(V.inputV, 2)} V` : ''}
          {perf(sz.asSet, p) && <> → {perf(sz.asSet, p)}</>}
          {vel.kind === 'none' && ' (velocity unknown: enter VmaxR)'}
        </li>
        {modelled && (
          <li>
            Vent model: peak {f1(modelled.peak.velocity)} m/s at {f1(modelled.peak.hz)} Hz
            {modelled.inBand && modelled.counted.velocity < modelled.peak.velocity - 0.05
              ? `; counted ${f1(modelled.counted.velocity)} m/s at ${f1(modelled.counted.hz)} Hz (below f3 ${f1(modelled.f3)} Hz at ${f1(modelled.slope)} dB/oct)`
              : modelled.inBand
                ? ` (at or above f3 ${f1(modelled.f3)} Hz: counts fully)`
                : ` (f3 ${f1(modelled.f3)} Hz; Vent velocity in band is off)`}
            .
          </li>
        )}
        {linked && !db && <li>Choose VituixCAD's driver database to compute the velocity here (else type VmaxR).</li>}
        {linked && db && 'needsPermission' in db && (
          <li>
            The browser needs your OK to read {db.file} again. <button onClick={vm.reconnect}>Reconnect</button>
          </li>
        )}
        {linked && vm.why && <li>No vent model: {vm.why}. Type VmaxR from VituixCAD.</li>}
        {vel.kind === 'stale' && <li>VmaxR is ignored: it was {vel.why}. Read it again in VituixCAD.</li>}
        {sz.mode === 'auto' && range && sz.sizes.length > 0 && (
          <li>
            Auto: same Fb at {f1(range.lo)}–{f1(range.hi)} cm²
            {lengths.length ? `, ${f1(Math.min(...lengths), 0)}–${f1(Math.max(...lengths), 0)} mm long` : ''}
            {sz.velocity.kind === 'ok' &&
              `: ${f1(sz.sizes[0].velocity!)}–${f1(sz.sizes[sz.sizes.length - 1].velocity!)} m/s`}
            , f₁ {f1(sz.sizes[0].resonanceHz, 0)}–{f1(sz.sizes[sz.sizes.length - 1].resonanceHz, 0)} Hz. The largest
            that fits is preferred; the Vent size slider (Free parameters) picks another.
          </li>
        )}
        {sz.mode === 'auto' && V.snapRound && V.shape === 'round' && (
          <li>
            Snap Ø:{' '}
            {sz.sizes.some((s) => s.pipe)
              ? [
                  ...new Set(
                    sz.sizes.filter((s) => s.pipe).map((s) => `${s.count > 1 ? '2 × ' : ''}${pipeLabel(s.pipe!)}`),
                  ),
                ].join(', ')
              : 'no standard pipe in this range'}
            .
          </li>
        )}
        {sz.notes.map((n) => (
          <li key={n}>{n} Using the vent as set.</li>
        ))}
      </ul>
      {linked && db && 'problems' in db && (
        <div className="diagnosis small">
          can't use {db.file}:
          <ul>
            {db.problems.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {sz.issues.length > 0 && (
        <div className="diagnosis small">
          {sz.issues.map((m) => (
            <div key={m}>{m}</div>
          ))}
        </div>
      )}
    </>
  );
}
