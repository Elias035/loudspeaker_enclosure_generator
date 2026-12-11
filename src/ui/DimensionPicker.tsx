import { useMemo } from 'react';
import type { Box, Constraint, ConstraintMode, ConstraintQuantity, DimKey, Dims, FeasiblePoint, PerfGoal, Project, RatioPreset, VentPick } from '../core/types';
import type { ExactResult, FeasibleResult } from '../core/solver';
import { DIM_NAMES, toExt } from '../core/bounds';
import { activeConstraints, constraintSteps, CONSTRAINT_HINTS, CONSTRAINT_NAMES, CONSTRAINT_UNITS, MODE_NAMES, RATIOS } from '../core/constraints';
import { activeGoals, goalMeasure, goalUnavailable, GOALS, PERF_GOALS, scoreFront, type FrontPick } from '../core/goals';
import { RULES, type RuleId } from '../core/rules';
import { NumField } from './NumField';
import { FreeParameters } from './FreeParameters';

interface Props {
  project: Project;
  onProjectChange: (p: Project) => void;
  result: FeasibleResult;
  selected: Box | null;
  /** `ventKey` of the selected design's vent. */
  selectedVent?: string;
  onSelect: (pt: FeasiblePoint) => void;
  /** The selected design, and the two external dimensions it was solved from. */
  exact: ExactResult | null;
  given: Partial<Dims>;
  /** The vent picked for it, if any. */
  ventPick?: VentPick;
  /** Free parameters: select a design's box (keeping the vent pick), or pick the vent. */
  onPickBox: (pt: FeasiblePoint) => void;
  onVentPick: (pick: VentPick) => void;
}

// Sequential blue ramp for the dark surface: low values recede (dark) → high values bright.
const RAMP = ['#0e3d7e', '#1757ac', '#2370cd', '#338ced', '#6aabf1', '#9dc8f7', '#cce3fd'];

function rampColor(t: number): string {
  const x = Math.min(1, Math.max(0, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(x));
  const f = x - i;
  const a = RAMP[i].match(/\w\w/g)!.map((h) => parseInt(h, 16));
  const b = RAMP[i + 1].match(/\w\w/g)!.map((h) => parseInt(h, 16));
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',')})`;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const DIMS: DimKey[] = ['w', 'h', 'd'];
/** Most designs listed when no goal ranks them. */
const MAX_LISTED = 12;

export function DimensionPicker({ project, onProjectChange, result, selected, selectedVent, onSelect, exact, given, ventPick, onPickBox, onVentPick }: Props) {
  const { ranges, diagnosis } = result;
  const m = project.material;
  const steps = useMemo(() => constraintSteps(result.points, project), [result, project]);
  const keep = useMemo(() => (steps.length ? steps[steps.length - 1].keep : result.points.map((_, i) => i)), [steps, result]);
  const { front, picks } = useMemo(() => scoreFront(result.points, project, keep), [result, project, keep]);
  const goals = activeGoals(project);
  const narrowed = keep.length < result.points.length;
  // Without goals: the designs the constraints keep, when few enough to list.
  const listed: FrontPick[] = goals.length ? picks : narrowed && keep.length <= MAX_LISTED ? keep.map((i) => ({ i, labels: [] })) : [];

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
      />

      <h3 className="section">{goals.length ? 'Best trade-offs' : 'Designs'}</h3>
      {result.points.length === 0 ? (
        <p className="muted small">Nothing fits.</p>
      ) : listed.length === 0 ? (
        <p className="muted small">
          {keep.length} designs fit. Add a constraint or switch a goal on to list the best.
        </p>
      ) : (
        <ResultList
          project={project}
          points={result.points}
          picks={listed}
          shown={goals.length ? front : keep}
          goals={goals}
          selected={selected}
          selectedVent={selectedVent}
          onSelect={onSelect}
        />
      )}
      {goals.length > 0 && front.length > 0 && (
        <p className="muted small">{front.length === 1 ? '1 design' : `${front.length} designs`} on the front.</p>
      )}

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

interface ResultListProps {
  project: Project;
  points: FeasiblePoint[];
  picks: FrontPick[];
  /** The designs the colour scales span (the front, or what the constraints keep). */
  shown: number[];
  goals: PerfGoal[];
  selected: Box | null;
  selectedVent?: string;
  onSelect: (pt: FeasiblePoint) => void;
}

/** How a goal's measure is written in the results. */
const fmtMeasure = (g: PerfGoal, v: number | undefined): string =>
  v === undefined ? '—' : g === 'velocity' ? v.toFixed(1) : g === 'section' ? v.toFixed(2) : String(Math.round(v));

/**
 * The listed designs: best per goal, then balanced (or, without goals, what the constraints keep). Each dimension is
 * coloured on the blue ramp over its range across the shown designs (dark = smallest); then each goal's measure.
 * Clicking a row selects that design.
 */
function ResultList({ project, points, picks, shown, goals, selected, selectedVent, onSelect }: ResultListProps) {
  const bassReflex = project.enclosure === 'bassReflex';
  const isSel = (pt: FeasiblePoint) =>
    !!selected &&
    DIMS.every((k) => Math.abs(selected.ext[k] - pt.ext[k]) < 0.06) &&
    (!bassReflex || pt.ventKey === selectedVent);
  const range = Object.fromEntries(
    DIMS.map((k) => {
      const vs = shown.map((i) => points[i].ext[k]);
      return [k, [Math.min(...vs), Math.max(...vs)]];
    }),
  ) as Record<DimKey, [number, number]>;
  // Start the ramp above its darkest blues so every value stays readable on the card.
  const colour = (k: DimKey, v: number) => {
    const [lo, hi] = range[k];
    return hi > lo ? rampColor(0.3 + (0.7 * (v - lo)) / (hi - lo)) : undefined;
  };
  return (
    <table className="front">
      <thead>
        <tr>
          <th />
          {DIMS.map((k) => (
            <th key={k} className="right">
              {k.toUpperCase()}
            </th>
          ))}
          {goals.map((g) => (
            <th key={g} className="right" title={GOALS[g].name}>
              {GOALS[g].short}
              {GOALS[g].unit && <span className="unit"> {GOALS[g].unit}</span>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {picks.map(({ i, labels }) => {
          const pt = points[i];
          return (
            <tr key={i} className={isSel(pt) ? 'sel' : ''} onClick={() => onSelect(pt)}>
              <td className="label">{labels.join(', ')}</td>
              {DIMS.map((k) => (
                <td key={k} className="numcell" style={{ color: colour(k, pt.ext[k]) }}>
                  {Math.round(pt.ext[k])}
                </td>
              ))}
              {goals.map((g) => (
                <td key={g} className="numcell">
                  {fmtMeasure(g, goalMeasure(g, pt))}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
