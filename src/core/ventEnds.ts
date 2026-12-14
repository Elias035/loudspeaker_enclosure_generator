import type { VentSection, VentSpec } from './types';

/**
 * Rounded and flared vent ends. VituixCAD models a straight tube with sharp ends; a rounded end counts for less
 * effective length, so the app builds the vent longer by as much: L_build = L_curve − ΔL_outer − ΔL_inner, which keeps
 * the .vxe's effective length L + k·D₁, so Fb and f₁ stay as VituixCAD predicts. Velocities are unchanged (same throat
 * area); rounded ends get no credit there. Sources and accuracy: docs/VENT_RESEARCH.md, docs/VENT_REQUIREMENTS.md.
 *
 * For each rounded end, against a sharp end at the same overall length (to the panel face, or to the inner lip):
 *   ΔL = f · a · T(r / a)   (negative: the rounded end counts for less)
 * with a = D/2 (round) or D_h/2 (rectangular), r the end radius, f = 1 (round) or 1 + 0.75 · (1 − short/long)
 * (rectangular), and T from the tables below (potential flow, low frequency, linear).
 */

/** T(r/a) for the outer end: a rounded hole edge in a panel (flanged). */
const T_FLANGED: [number, number][] = [
  [0, 0],
  [0.1, -0.0201],
  [0.2, -0.0526],
  [0.3, -0.0897],
  [0.5, -0.1757],
  [0.75, -0.2992],
  [1.0, -0.4336],
  [1.5, -0.7276],
  [2.0, -1.0461],
];

/** T(r/a) for the inner end: a flare on a thin-walled tube (wall 0.05a), free in the box. */
const T_FREE: [number, number][] = [
  [0, 0],
  [0.25, -0.0367],
  [0.5, -0.1135],
  [1.0, -0.3384],
  [2.0, -0.919],
  [4.0, -2.2998],
];

/** Linear interpolation in a table; beyond the last point, the last segment extended. */
function lookup(table: [number, number][], x: number): { t: number; beyond: boolean } {
  const n = table.length;
  const beyond = x > table[n - 1][0] + 1e-9;
  let i = 1;
  while (i < n - 1 && x > table[i][0]) i++;
  const [x0, t0] = table[i - 1];
  const [x1, t1] = table[i];
  return { t: t0 + ((t1 - t0) * (x - x0)) / (x1 - x0), beyond };
}

/** The end radii a vent spec asks for, mm (0 = sharp). Slots have none: only the shelf edge could be rounded. */
export function endRadii(spec: Pick<VentSpec, 'shape' | 'endRadiusOuter' | 'endRadiusInner'>): { outer: number; inner: number } {
  if (spec.shape === 'slot') return { outer: 0, inner: 0 };
  const r = (v: number | undefined) => (v !== undefined && v > 0 ? v : 0);
  return { outer: r(spec.endRadiusOuter), inner: r(spec.endRadiusInner) };
}

export interface EndLength {
  /** Length to add to the straight, sharp-ended tube, mm (≥ 0). */
  added: number;
  /** A radius is beyond the computed range: the added length is extrapolated. */
  approximate: boolean;
}

/** How much longer to build a vent of this section with these end radii than the straight, sharp-ended tube. */
export function roundedEndsLength(section: VentSection, rOuter: number, rInner: number): EndLength {
  if (!(rOuter > 0) && !(rInner > 0)) return { added: 0, approximate: false };
  const a = section.kind === 'round' ? section.dia / 2 : (section.w * section.h) / (section.w + section.h);
  const f = section.kind === 'round' ? 1 : 1 + 0.75 * (1 - Math.min(section.w, section.h) / Math.max(section.w, section.h));
  let added = 0;
  let approximate = false;
  for (const [r, table] of [
    [rOuter, T_FLANGED],
    [rInner, T_FREE],
  ] as const) {
    if (!(r > 0) || !(a > 0)) continue;
    const { t, beyond } = lookup(table as [number, number][], r / a);
    added -= f * a * t;
    approximate ||= beyond;
  }
  return { added, approximate };
}
