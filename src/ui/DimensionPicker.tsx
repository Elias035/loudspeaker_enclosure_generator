import type { Constraint, ConstraintMode, ConstraintQuantity, DimConstraint, DimKey, Dims, FeasiblePoint, Project, RatioPreset, VentPick } from '../core/types';
import type { ExactResult, FeasibleResult } from '../core/solver';
import { autoMins, DIM_NAMES, toExt } from '../core/bounds';
import { useMemo } from 'react';
import { activeConstraints, CONSTRAINT_HINTS, CONSTRAINT_NAMES, CONSTRAINT_UNITS, MODE_NAMES, RATIOS, type ConstraintStep } from '../core/constraints';
import { NumField } from './NumField';
import { FreeParameters } from './FreeParameters';

interface Props {
  project: Project;
  onProjectChange: (p: Project) => void;
  result: FeasibleResult;
  /** The constraint filtering steps over `result.points` (see `constraintSteps`). */
  steps: ConstraintStep[];
  /** The selected design, and the two external dimensions it was solved from. */
  exact: ExactResult | null;
  given: Partial<Dims>;
  /** The vent picked for it, if any. */
  ventPick?: VentPick;
  /** Free parameters: select a design's box (keeping the vent pick), or pick the vent. */
  onPickBox: (pt: FeasiblePoint) => void;
  onVentPick: (pick: VentPick) => void;
  onShift: (shift: number) => void;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const DIMS: DimKey[] = ['w', 'h', 'd'];

export function DimensionPicker({ project, onProjectChange, result, steps, exact, given, ventPick, onPickBox, onVentPick, onShift }: Props) {
  const { diagnosis } = result;
  const mins = useMemo(() => autoMins(project), [project]);
  const m = project.material;

  const setDim = (dim: DimKey, patch: Partial<DimConstraint>) =>
    onProjectChange({ ...project, dimConstraints: { ...project.dimConstraints, [dim]: { ...project.dimConstraints[dim], ...patch } } });

  return (
    <section className="card">
      <h2>Dimensions</h2>

      {diagnosis.length > 0 && (
        <div className="diagnosis" role="alert">
          <b>Nothing fits.</b>
          <ul>
            {diagnosis.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      <h3 className="section">Constraints</h3>
      <div className="goals dimrows">
        {DIMS.map((dim) => {
          const c = project.dimConstraints[dim];
          const r = mins[dim];
          const autoMin = r1(toExt(dim, r.value, m));
          return (
            <div key={dim} className={c.on ? 'goal dimrow' : 'goal dimrow off'}>
              <input type="checkbox" checked={c.on} title={`Constrain the ${DIM_NAMES[dim]}; off = free`} onChange={(e) => setDim(dim, { on: e.target.checked })} />
              <span className="dimname">{cap(DIM_NAMES[dim])}</span>
              <select value={c.mode} onChange={(e) => setDim(dim, { mode: e.target.value as ConstraintMode, on: true })}>
                {(Object.keys(MODE_NAMES) as ConstraintMode[]).map((k) => (
                  <option key={k} value={k}>
                    {MODE_NAMES[k]}
                  </option>
                ))}
              </select>
              {c.mode === 'value' ? (
                <NumField width={64} optional value={c.value} placeholder={String(autoMin)} unit="mm" onChange={(v) => setDim(dim, { value: v, on: true })} />
              ) : (
                <span />
              )}
              <span className="muted small" title={`Automatic minimum: ${r.reason}`}>
                ≥ {autoMin} mm, {r.label}
              </span>
            </div>
          );
        })}
      </div>
      <ConstraintRows constraints={project.constraints} onChange={(constraints) => onProjectChange({ ...project, constraints })} />

      <FreeParameters
        project={project}
        result={result}
        steps={steps}
        exact={exact}
        given={given}
        pick={ventPick}
        onProjectChange={onProjectChange}
        onPickBox={onPickBox}
        onVentPick={onVentPick}
        onShift={onShift}
      />

      <div className="steprow">
        <label>Search step</label>
        <NumField
          value={project.step}
          min={1}
          unit="mm"
          onChange={(v) => v !== undefined && v >= 1 && onProjectChange({ ...project, step: v })}
        />
      </div>
    </section>
  );
}

const newId = () => Math.random().toString(36).slice(2, 10);

/** Constraint rows: on/off · quantity · mode · value (=) or ratio preset · ✕. */
function ConstraintRows({ constraints, onChange }: { constraints: Constraint[]; onChange: (c: Constraint[]) => void }) {
  const set = (id: string, patch: Partial<Constraint>) => onChange(constraints.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const add = () => onChange([...constraints, { id: newId(), on: true, quantity: 'twHeight', mode: 'value' }]);
  const active = new Set(activeConstraints(constraints).map((c) => c.id));
  return (
    <div className="optrows">
      {constraints.length > 0 && (
        <div className="goals">
          {constraints.map((c) => (
            <div key={c.id} className={c.on ? 'goal' : 'goal off'}>
              <input type="checkbox" checked={c.on} title="Use this constraint" onChange={(e) => set(c.id, { on: e.target.checked })} />
              <select
                value={c.quantity}
                title={CONSTRAINT_HINTS[c.quantity]}
                onChange={(e) => set(c.id, { quantity: e.target.value as ConstraintQuantity })}
              >
                {(Object.keys(CONSTRAINT_NAMES) as ConstraintQuantity[]).map((q) => (
                  <option key={q} value={q} title={CONSTRAINT_HINTS[q]}>
                    {CONSTRAINT_NAMES[q]}
                  </option>
                ))}
              </select>
              {c.quantity === 'ratio' ? (
                <>
                  <span className="muted small">closest to</span>
                  <select value={c.preset ?? 'cuberoot2'} onChange={(e) => set(c.id, { preset: e.target.value as RatioPreset })}>
                    {(Object.keys(RATIOS) as RatioPreset[]).map((r) => (
                      <option key={r} value={r}>
                        {RATIOS[r].label}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <>
                  <select value={c.mode} onChange={(e) => set(c.id, { mode: e.target.value as ConstraintMode })}>
                    {(Object.keys(MODE_NAMES) as ConstraintMode[]).map((k) => (
                      <option key={k} value={k}>
                        {MODE_NAMES[k]}
                      </option>
                    ))}
                  </select>
                  {c.mode === 'value' ? (
                    <NumField
                      width={64}
                      optional
                      value={c.value}
                      placeholder="value"
                      unit={CONSTRAINT_UNITS[c.quantity]}
                      title={c.on && !active.has(c.id) ? 'Enter a value to use this constraint' : undefined}
                      onChange={(v) => set(c.id, { value: v })}
                    />
                  ) : (
                    <span />
                  )}
                </>
              )}
              <button className="x" title="Remove this constraint" onClick={() => onChange(constraints.filter((x) => x.id !== c.id))}>
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      <button className="addgoal" onClick={add} title="Minimize / maximize apply in list order; '=' fixes the value exactly">
        + add constraint
      </button>
    </div>
  );
}
