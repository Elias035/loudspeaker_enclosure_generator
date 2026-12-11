import type { Project } from './types';

/**
 * Rules: arguable limits and preferences the solver works with. Each has a justified default; the user can replace
 * any of them in the Rules card (Project.rules). Edit the defaults and reasons here.
 */
export type RuleId = 'driverBackMin' | 'ventBackMin' | 'ventVelocityMax' | 'ventVelocityIdeal' | 'searchStep';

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
  searchStep: {
    label: 'Search step',
    unit: 'mm',
    default: 5,
    why: 'Grid step for the external dimensions the search tries (and the Width / Height / Depth sliders move by); minimize / maximize keep designs within half a step of the best. 5 mm is finer than panels are usually cut, and keeps the search fast. Smaller is slower.',
    min: 1,
    max: 50,
  },
  driverBackMin: {
    label: 'Driver back (min)',
    unit: 'mm',
    default: 20,
    why: "Hard minimum between the deepest driver and the back panel, so air can leave the magnet's vent and the panel can flex without touching it.",
    min: 0,
    max: 500,
  },
  ventBackMin: {
    label: 'Vent back (min)',
    unit: '× D_h',
    default: 1.5,
    why: "The usual rule of thumb is at least one vent Ø free behind the tube's inner end; 1.5 keeps a margin over it. At D_h/4 the end opening (perimeter × gap) only equals the tube's area; at D_h it is four times the area, so the end neither throttles the flow nor shifts Fb much. D_h = 4 · area / perimeter (round: Ø).",
    min: 0,
    max: 10,
    step: 0.05,
  },
  ventVelocityMax: {
    label: 'Vent air velocity (max)',
    unit: 'm/s',
    default: 40,
    why: 'Top of the PA / SPL range (≈ 12 % of the speed of sound): faster vents chuff and compress audibly whatever the use. Auto vent size searches from this down to the ideal; the Vent size slider says what each velocity suits.',
    min: 1,
    max: 100,
    step: 0.5,
  },
  ventVelocityIdeal: {
    label: 'Vent air velocity (ideal)',
    unit: 'm/s',
    default: 17.2,
    why: "VituixCAD's turbulence warning threshold (5 % of the speed of sound): below it a vent is practically free of noise and compression, so a larger vent gains nothing. Auto vent size searches from the max air velocity down to this.",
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
