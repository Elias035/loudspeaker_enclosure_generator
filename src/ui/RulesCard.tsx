import { useEffect, useState } from 'react';
import type { Project } from '../core/types';
import { DEFAULT_PIPE_TABLE, parsePipeTable } from '../core/pipes';
import { RULE_IDS, RULES, ruleOn, type RuleId } from '../core/rules';
import { NumField } from './NumField';
import { Row } from './FormRow';

interface Props {
  project: Project;
  onChange: (p: Project) => void;
}

/**
 * Rules the solver works with: each field empty = the justified default (placeholder, reason in the tooltip). Toggle
 * rules are checkboxes; changing one from its default counts as changed.
 */
export function RulesCard({ project: p, onChange }: Props) {
  const changed = RULE_IDS.filter((id) => p.rules[id] !== undefined).length + (p.pipeTable !== undefined ? 1 : 0);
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
          if (r.kind === 'toggle') {
            return (
              <Row key={id} label={r.label}>
                <input
                  type="checkbox"
                  checked={ruleOn(p, id)}
                  title={`${r.why} Default: ${r.default ? 'on' : 'off'}.`}
                  onChange={(e) => setRule(id, Number(e.target.checked) === r.default ? undefined : Number(e.target.checked))}
                />
              </Row>
            );
          }
          return (
            <Row key={id} label={r.label} unit={r.unit} inactive={r.needs !== undefined && !ruleOn(p, r.needs)}>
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
      <PipeTable project={p} onChange={onChange} />
      {changed > 0 && (
        <button
          className="quiet"
          title="Clear every rule here back to its default, the standard pipes too"
          onClick={() => onChange({ ...p, rules: {}, pipeTable: undefined })}
        >
          Reset rules
        </button>
      )}
    </details>
  );
}

/**
 * The standard pipes round vents are made of, with their bends, as text (see DEFAULT_PIPE_TABLE), in a fold. Applied when
 * the box loses focus, so typing doesn't re-solve; lines that aren't a pipe are listed under it and skipped.
 */
function PipeTable({ project: p, onChange }: Props) {
  const saved = p.pipeTable ?? DEFAULT_PIPE_TABLE;
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [saved]);
  const { pipes, problems } = parsePipeTable(text);
  const commit = () => {
    if (text !== saved) onChange({ ...p, pipeTable: text === DEFAULT_PIPE_TABLE ? undefined : text });
  };

  return (
    <details className="fold">
      <summary>
        standard pipes (round vents){p.pipeTable !== undefined && <span className="muted"> · changed</span>}
      </summary>
      <textarea
        className="paste"
        rows={Math.min(14, text.split('\n').length + 1)}
        spellCheck={false}
        value={text}
        title="One pipe per line: outer Ø × wall, mm, as sold (e.g. 110 × 2.7). Then its 90° bends, each after a |: “short z, socket Ø × depth, plain end” and “long z, socket Ø × depth” (z: from the corner point, where the axes cross, to the bottom of the socket; plain end: from the corner point to its end). Without a short bend its size is estimated from the Ø; without a long one the pipe has none. # starts a comment (a series name, its standard). Vent size free offers every pipe in the air velocity range, plus the next one up. Applied when you leave the box."
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
      />
      <p className="muted small">
        {pipes.length} pipe{pipes.length === 1 ? '' : 's'}
        {pipes.length > 0 && `, Ø${pipes[0].od}…${pipes[pipes.length - 1].od}`}
      </p>
      {problems.length > 0 && (
        <div className="diagnosis small">
          skipped:
          <ul>
            {problems.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {p.pipeTable !== undefined && (
        <button className="quiet" title="Back to the default table: PP HT pipe (EN 1451-1) and PVC-U KG pipe (EN 1401-1)" onClick={() => onChange({ ...p, pipeTable: undefined })}>
          Default pipes
        </button>
      )}
    </details>
  );
}
