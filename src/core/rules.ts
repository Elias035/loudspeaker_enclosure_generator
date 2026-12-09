import type { Project } from './types';

/**
 * Rules: arguable limits and preferences the solver works with. Each has a justified default; the user can replace
 * any of them in the Rules card (Project.rules). Edit the defaults and reasons here.
 */
export type RuleId = 'driverBackMin' | 'driverBackIdeal' | 'ventBackMin' | 'ventBackIdeal' | 'ventVelocityIdeal';

export interface RuleDef {
  label: string;
  unit: string;
  default: number;
  /** Why the default is what it is (tooltip). */
  why: string;
  min: number;
  max: number;
  step?: number;
}

export const RULES: Record<RuleId, RuleDef> = {
  driverBackMin: {
    label: 'Driver back (min)',
    unit: 'mm',
    default: 20,
    why: "Hard minimum between the deepest driver and the back panel, so air can leave the magnet's vent and the panel can flex without touching it.",
    min: 0,
    max: 500,
  },
  driverBackIdeal: {
    label: 'Driver back (ideal)',
    unit: 'mm',
    default: 50,
    why: 'Room behind the magnet for airflow and damping material; more counts for nothing. Less is allowed down to Driver back (min).',
    min: 0,
    max: 1000,
  },
  ventBackMin: {
    label: 'Vent back (min)',
    unit: '× D_h',
    default: 0.5,
    why: "At D_h/4 the end opening (perimeter × gap) only equals the tube's area; D_h/2 doubles it, so the end doesn't throttle the flow. D_h = 4 · area / perimeter (round: Ø).",
    min: 0,
    max: 10,
    step: 0.05,
  },
  ventBackIdeal: {
    label: 'Vent back (ideal)',
    unit: '× Ø',
    default: 1.5,
    why: "VituixCAD's end correction assumes free space at the tube end; a nearer wall lowers Fb and adds flow noise. At 1.5 Ø the effect is negligible. Ø of a round vent with the same area. More counts for nothing.",
    min: 0,
    max: 10,
    step: 0.1,
  },
  ventVelocityIdeal: {
    label: 'Vent air velocity (ideal)',
    unit: 'm/s',
    default: 17.2,
    why: "VituixCAD's turbulence warning threshold (5 % of the speed of sound): below it a vent is practically free of noise and compression, so a larger vent gains nothing. Auto vent size searches from the max air velocity down to this, and designs above it count as worse.",
    min: 1,
    max: 100,
    step: 0.5,
  },
};

export const RULE_IDS = Object.keys(RULES) as RuleId[];

export type Rules = Partial<Record<RuleId, number>>;

/** The rule's value for this project: the user's own, else the default. */
export const rule = (p: Pick<Project, 'rules'>, id: RuleId): number => p.rules?.[id] ?? RULES[id].default;

/** How many rules the user has replaced. */
export const changedRules = (p: Pick<Project, 'rules'>): number => RULE_IDS.filter((id) => p.rules?.[id] !== undefined).length;
