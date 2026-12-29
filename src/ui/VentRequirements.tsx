import type { ReactNode } from 'react';
import type { Project, VentSpec } from '../core/types';
import { refCount, ventSizing } from '../core/ventTuning';
import { NumField } from './NumField';
import { FileButton, Fold, Row, SpecTable } from './FormRow';
import { pipeLabel } from '../core/pipes';
import type { VentModelControl } from './driverDbSource';

interface Props {
  project: Project;
  setVent: (v: Partial<VentSpec>) => void;
  /** The vent comes from a linked .vxe file. */
  linked: boolean;
  ventModel: VentModelControl;
  /** Shown under the details fold (the vent diagram). */
  children?: ReactNode;
}

const f1 = (v: number, digits = 1) => String(Number(v.toFixed(digits)));
/** `10.5–24.3`. */
const span = (a: number, b: number, digits = 1) => `${f1(Math.min(a, b), digits)}–${f1(Math.max(a, b), digits)}`;

/** Where VituixCAD keeps its driver database. */
const DB_PATH = 'C:\\Users\\Public\\Documents\\VituixCAD\\Enclosure\\VituixCAD_Drivers.txt';

/**
 * Vent sizing (the second half of the Enclosure card's Vent section): the air velocity at max input (the app's vent model, or VituixCAD's VmaxR typed in), and whether the solver keeps the vent as set or
 * offers any size with the same tuning (the Vent size slider in Free parameters). See docs/VENT_REQUIREMENTS.md.
 */
export function VentRequirements({ project: p, setVent, linked, ventModel: vm, children }: Props) {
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

  // Details: how the velocity was found (vent model) and the free range. The vent as set is in the file's details
  // (linked) or the fields above; the built vent's velocity and f₁ are hints at the Vent size slider.
  const rows: [string, ReactNode, string?][] = [];
  if (modelled) {
    rows.push(['Peak', `${f1(modelled.peak.velocity)} m/s at ${f1(modelled.peak.hz)} Hz`, "Highest air velocity over all frequencies: VituixCAD's VmaxR."]);
    if (modelled.inBand)
      rows.push([
        'In band',
        `${f1(modelled.counted.velocity)} m/s at ${f1(modelled.counted.hz)} Hz`,
        `Highest air velocity with velocity below f3 counted less, by ${f1(modelled.slope)} dB/oct (Rules: Vent velocity in band). This one sizes the vent.`,
      ]);
    rows.push(['f3', `${f1(modelled.f3)} Hz`]);
  }
  const free = sz.mode === 'free' && range && sz.sizes.length > 0;
  if (free) {
    const first = sz.sizes[0];
    const last = sz.sizes[sz.sizes.length - 1];
    const why = 'Any vent with the same Fb, from the max air velocity down to the ideal one (Rules). The Vent size slider (Free parameters) picks one; it starts at the largest that fits with the least bend.';
    rows.push(['Area (free)', `${span(range.lo, range.hi)} cm²`, why]);
    if (lengths.length) rows.push(['Length (free)', `${span(Math.min(...lengths), Math.max(...lengths), 0)} mm`, why]);
    if (first.velocity !== undefined && last.velocity !== undefined) rows.push(['Air velocity (free)', `${span(first.velocity, last.velocity)} m/s`, why]);
    rows.push(['f₁ (free)', `${span(first.resonanceHz, last.resonanceHz, 0)} Hz`, why]);
    if (V.shape === 'round') {
      const pipes = [...new Set(sz.sizes.filter((s) => s.pipe).map((s) => `${s.count > 1 ? '2 × ' : ''}${pipeLabel(s.pipe!)}`))];
      rows.push(['Standard pipes', pipes.length ? pipes.join(', ') : 'none in this range']);
    }
  }

  return (
    <div className="ventsizing">
      {linked && (
        <div className="filerow small">
          <span className="muted">Driver data (VituixCAD):</span>
          {(() => {
            const title = `Choose VituixCAD's driver database (${DB_PATH}). With the linked .vxe, the app computes the vent's air velocity over frequency itself, so it can count velocity below f3 less (Rules: Vent velocity in band)${
              vm.canFollow ? '. Chosen once: it is read again whenever the .vxe is.' : ' (this browser reads it once per session).'
            }`;
            return db && 'builtIn' in db ? (
              <>
                <span className="muted">built-in, the examples' drivers only</span>
                <button title={title} onClick={vm.choose}>
                  Choose VituixCAD_Drivers.txt…
                </button>
              </>
            ) : db ? (
              <FileButton file={db.file} title={title} onClick={vm.choose} />
            ) : (
              <button title={title} onClick={vm.choose}>
                Choose VituixCAD_Drivers.txt…
              </button>
            );
          })()}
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
            title="Fb stays as set either way. As set: build the vent with its area and length. Free: any vent with the same tuning (VituixCAD's Fb locked), from the max air velocity down to the ideal one (Rules); pick it with the Vent size slider in Free parameters. Needs the air velocity: the vent model or VmaxR."
            onChange={(e) => setVent({ sizing: e.target.value as VentSpec['sizing'] })}
          >
            <option value="fixed">as set</option>
            <option value="free">free</option>
          </select>
        </Row>
      </div>
      <VentPrompts project={p} linked={linked} ventModel={vm} />
      {rows.length > 0 && (
        <Fold label="details">
          <SpecTable className="wide" rows={rows} />
        </Fold>
      )}
      {children}
    </div>
  );
}

/**
 * What needs action for the vent's air velocity (choose the driver database, type VmaxR, why a free size fell back) and
 * what can't be tried. Shown inside the Vent section, and under its header while it is folded.
 */
export function VentPrompts({ project: p, linked, ventModel: vm }: Pick<Props, 'project' | 'linked' | 'ventModel'>) {
  const sz = ventSizing(p);
  const vel = sz.velocity;
  const db = vm.status;
  return (
    <>
    <ul className="autonotes">
      {vel.kind === 'none' && !linked && <li>Air velocity unknown: enter VmaxR.</li>}
      {linked && !db && <li>Choose VituixCAD's driver database to compute the velocity here (else type VmaxR).</li>}
      {linked && db && 'needsPermission' in db && (
        <li>
          The browser needs your OK to read {db.file} again. <button onClick={vm.reconnect}>Reconnect</button>
        </li>
      )}
      {linked && vm.why && <li>No vent model: {vm.why}. Type VmaxR from VituixCAD.</li>}
      {vel.kind === 'stale' && <li>VmaxR is ignored: it was {vel.why}. Read it again in VituixCAD.</li>}
      {sz.notes.map((n) => (
        <li key={n}>{n} Using the vent as set.</li>
      ))}
      {sz.pipeNote && <li>{sz.pipeNote}</li>}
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
