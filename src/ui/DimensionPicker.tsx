import type { Constraint, ConstraintMode, ConstraintQuantity, DimKey, Dims, FeasiblePoint, PerfGoal, Project, RatioPreset, VentPick } from '../core/types';
import type { ExactResult, FeasibleResult } from '../core/solver';
import { DIM_NAMES, toExt } from '../core/bounds';
import { activeConstraints, CONSTRAINT_HINTS, CONSTRAINT_NAMES, CONSTRAINT_UNITS, MODE_NAMES, RATIOS, type ConstraintStep } from '../core/constraints';
import { goalUnavailable, GOALS, PERF_GOALS } from '../core/goals';
import { RULES, type RuleId } from '../core/rules';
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
  const { ranges, diagnosis } = result;
  const m = project.material;

  const setLimit = (dim: DimKey, key: 'min' | 'max', v: number | undefined) =>
    onProjectChange({
      ...project,
      limits: { ...project.limits, [dim]: { ...project.limits[dim], ref: 'ext', [key]: v } },
    });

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
      <div className="constraints">
        <span />
        <span className="muted small">min</span>
        <span />
        <span className="muted small">max</span>
        <span />
        {DIMS.map((dim) => {
          const c = project.limits[dim];
          const r = ranges[dim];
          const autoMin = r1(toExt(dim, r.min.value, m));
          return [
            <label key={`${dim}l`}>{cap(DIM_NAMES[dim])}</label>,
            <span key={`${dim}min`} className="mincell">
              <NumField
                optional
                width={64}
                value={c.min}
                placeholder={String(autoMin)}
                title={`Minimum ${autoMin} mm: ${r.min.reason}`}
                onChange={(v) => setLimit(dim, 'min', v)}
              />
              <span className="muted small" title={r.min.reason}>
                {r.min.label}
              </span>
            </span>,
            <span key={`${dim}dash`} className="muted dash">
              –
            </span>,
            <NumField
              key={`${dim}max`}
              optional
              width={64}
              unit="mm"
              value={c.max}
              placeholder="none"
              onChange={(v) => setLimit(dim, 'max', v)}
            />,
            <label key={`${dim}minz`} className="minimize" title="Keep only the smallest designs on this dimension. Applied in W, H, D order, before the constraint rows below.">
              <input
                type="checkbox"
                checked={!!c.minimize}
                onChange={(e) =>
                  onProjectChange({ ...project, limits: { ...project.limits, [dim]: { ...c, minimize: e.target.checked || undefined } } })
                }
              />
              minimize
            </label>,
          ];
        })}
      </div>
      <ConstraintRows constraints={project.constraints} onChange={(constraints) => onProjectChange({ ...project, constraints })} />

      <GoalRows project={project} onChange={onProjectChange} />

      <FreeParameters
        project={project}
        result={result}
        steps={steps}
        exact={exact}
        given={given}
        pick={ventPick}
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
    <>
      {constraints.length > 0 && (
        <div className="goals constraintrows">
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
      <button className="addgoal" onClick={add} title="Smallest / largest apply in list order; '=' fixes the value exactly">
        + add constraint
      </button>
    </>
  );
}

/** What a goal without an ideal prefers. */
const PREFERS: Partial<Record<PerfGoal, string>> = { resonance: 'higher is better', section: 'rounder is better' };

/** Performance goal rows (fixed): on/off · name · ideal (rule) · unit, or why the goal can't take part. */
function GoalRows({ project: p, onChange }: { project: Project; onChange: (p: Project) => void }) {
  const setIdeal = (id: RuleId, v: number | undefined) => {
    const rules = { ...p.rules };
    if (v === undefined) delete rules[id];
    else rules[id] = Math.min(v, RULES[id].max);
    onChange({ ...p, rules });
  };
  // All goals concern the vent: none for a closed box.
  if (p.enclosure !== 'bassReflex') return null;
  return (
    <>
      <h3 className="section">Goals</h3>
      <div className="goals perfgoals">
        {PERF_GOALS.map((g) => {
          const def = GOALS[g];
          const on = p.goals[g] !== false;
          const why = goalUnavailable(g, p);
          const rule = def.ideal && RULES[def.ideal];
          return (
            <div key={g} className={on && !why ? 'goal' : 'goal off'}>
              <input
                type="checkbox"
                checked={on}
                title="Use this goal"
                onChange={(e) => onChange({ ...p, goals: { ...p.goals, [g]: e.target.checked } })}
              />
              <span title={def.hint}>{def.name}</span>
              {def.ideal && rule ? (
                <span className="row tight">
                  <span className="muted small">ideal</span>
                  <NumField
                    width={56}
                    optional
                    value={p.rules[def.ideal]}
                    min={rule.min}
                    step={rule.step}
                    placeholder={String(rule.default)}
                    unit={rule.unit}
                    title={`${rule.why} Empty: ${rule.default} ${rule.unit}.`}
                    onChange={(v) => setIdeal(def.ideal!, v)}
                  />
                </span>
              ) : (
                <span className="muted small">{PREFERS[g]}</span>
              )}
              <span className="muted small">{why ?? ''}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}
