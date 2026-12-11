import type { Project } from '../core/types';
import { RULE_IDS, RULES, type RuleId } from '../core/rules';
import { NumField } from './NumField';
import { Row } from './FormRow';

interface Props {
  project: Project;
  onChange: (p: Project) => void;
}

/** Rules the solver works with: each field empty = the justified default (placeholder, reason in the tooltip). */
export function RulesCard({ project: p, onChange }: Props) {
  const changed = RULE_IDS.filter((id) => p.rules[id] !== undefined).length;
  const setRule = (id: RuleId, v: number | undefined) => {
    const rules = { ...p.rules };
    if (v === undefined) delete rules[id];
    else rules[id] = Math.min(v, RULES[id].max);
    onChange({ ...p, rules });
  };

  return (
    <details className="card cardfold">
      <summary>
        <h2>Rules</h2>
        {changed > 0 && <span className="muted small">{changed} changed</span>}
      </summary>
      <div className="form3">
        {RULE_IDS.map((id) => {
          const r = RULES[id];
          return (
            <Row key={id} label={r.label} unit={r.unit}>
              <NumField
                optional
                value={p.rules[id]}
                min={r.min}
                step={r.step}
                placeholder={String(r.default)}
                title={`${r.why} Empty: ${r.default} ${r.unit}.`}
                onChange={(v) => setRule(id, v)}
              />
            </Row>
          );
        })}
      </div>
      {changed > 0 && (
        <button
          className="quiet"
          title="Clear every rule here back to its default"
          onClick={() => onChange({ ...p, rules: {} })}
        >
          Reset rules
        </button>
      )}
    </details>
  );
}
