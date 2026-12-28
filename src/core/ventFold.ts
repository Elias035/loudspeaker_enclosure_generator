import { lookup } from './ventEnds';

/**
 * Folded vents: tuning rules for bends. VituixCAD models a straight tube; a bend makes the air's path count for less
 * than its centre line length, so the app builds a folded vent longer by as much, which keeps the .vxe's effective
 * length L + k·D₁ (as for rounded ends, ventEnds.ts):
 *   centre line length = length on the tuning curve + roundedEndsLength(…).added − Σ ΔL_bend
 * The centre line is the polyline through the corner points, from the outer face of the panel the vent
 * is mounted in to the plane of the inner opening. Corner points:
 * - 90° corner, rectangular or round: where the two leg centre lines (axes) cross; for a round bend of radius R that is
 *   the crossing of the straight pipes' axes (drain-pipe z-lengths), not the arc;
 * - 180° turn around a divider: two points, each on its leg's centre line, g/2 beyond the divider's tip.
 * Rectangular channels use w, the side in the plane of the turn (exact for any depth); round tubes their inner Ø.
 * Ends and bends are independent while a wall separates the next leg from the room or the box. Potential flow (low
 * frequency, linear); losses are not modelled. Derivation and accuracy: docs/FOLDED_VENT_CALCULATIONS.md; rules:
 * docs/plans/FOLDED_VENT_PLAN.md. Not covered: legs of different widths, other angles, rounded divider tips,
 * radiused rectangular bends, tapered legs.
 */

/** One bend of a folded vent. Sizes mm. */
export type Bend =
  /** Rectangular channel, 90°. width: the channel's side in the plane of the turn. chamfer: corner block leg, 0 = sharp. */
  | { kind: 'corner'; width: number; chamfer?: number }
  /** Rectangular channel, 180° around a divider: gap = divider tip to end wall, divider = its thickness. */
  | { kind: 'turn'; width: number; gap: number; divider: number; chamfer?: number }
  /** Round tube elbow. radius: centre line radius, 0 = mitre. dia: inner Ø. */
  | { kind: 'elbow'; dia: number; angle: 90 | 45; radius: number };

/** ΔL / w of a 90° corner against c / w, c the leg of a 45° corner block on the outer corner (0 = sharp). */
const T_CORNER: [number, number][] = [
  [0, -0.4413],
  [0.25, -0.4407],
  [0.5, -0.4315],
  [0.75, -0.3912],
  [1.0, -0.2794],
];

/** g / w columns of C_TIP. */
const TURN_GAPS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0];

/**
 * C_tip(g/w, t/w) of a 180° turn, one row per divider t/w: the extra length, in w, of the turn region beyond the
 * divider-tip plane. ΔL / w = C_tip − g/w − 1 − t/w.
 */
const C_TIP: [number, number[]][] = [
  [0.05, [1.3269, 1.1229, 1.0379, 1.0002, 0.983, 0.9714, 0.9684]],
  [0.1, [1.4473, 1.2129, 1.1147, 1.0706, 1.0502, 1.0362, 1.0324]],
  [0.25, [1.7733, 1.4487, 1.3103, 1.2461, 1.2152, 1.1926, 1.1856]],
  [0.5, [2.2844, 1.8036, 1.5933, 1.4913, 1.4395, 1.3983, 1.3835]],
  [1.0, [3.287, 2.4795, 2.1127, 1.9236, 1.8199, 1.7272, 1.6848]],
  [2.0, [5.2871, 3.814, 3.1173, 2.7345, 2.5071, 2.275, 2.1337]],
];

/** ΔL / D of round elbows against R / D (0 = mitre), axes-crossing polyline. Beyond the last point: elbowFormula. */
const E_90: [number, number][] = [
  [0, -0.392],
  [0.5, -0.374],
  [0.75, -0.434],
  [1.0, -0.517],
  [1.5, -0.708],
  [2.0, -0.909],
  [3.0, -1.321],
];
const E_45: [number, number][] = [
  [0, -0.079],
  [0.5, -0.073],
  [1.0, -0.079],
  [2.0, -0.109],
];

/** T_corner(c / w); beyond c = w it holds T_corner(1), approximate. */
function corner(cw: number): { t: number; approximate: boolean } {
  return { t: lookup(T_CORNER, Math.min(Math.max(cw, 0), 1)).t, approximate: cw > 1 + 1e-9 };
}

/** C_tip of one divider row at g / w, within the table. */
const cTipRow = (row: number[], gw: number) => lookup(TURN_GAPS.map((g, j): [number, number] => [g, row[j]]), gw).t;

/** Large-radius elbows: the analytic bend body plus the axes-crossing offset (the junction term is ≈ 0 there). */
function elbowFormula(dia: number, radius: number, angle: number): number {
  const th = (angle * Math.PI) / 180;
  const b = dia / (2 * radius);
  const f = (b * b) / (2 * (1 - Math.sqrt(1 - b * b)));
  return -radius * th * (1 - f) + radius * (th - 2 * Math.tan(th / 2));
}

/** ΔL of one bend against its share of the corner-point polyline, mm (negative). */
export function bendDeltaL(b: Bend): { dL: number; approximate: boolean } {
  if (!((b.kind === 'elbow' ? b.dia : b.width) > 0)) return { dL: 0, approximate: false };
  switch (b.kind) {
    case 'corner': {
      const c = corner((b.chamfer ?? 0) / b.width);
      return { dL: c.t * b.width, approximate: c.approximate };
    }
    case 'turn': {
      const w = b.width;
      const g = b.gap / w;
      const t = b.divider / w;
      const gLo = TURN_GAPS[0];
      const gHi = TURN_GAPS[TURN_GAPS.length - 1];
      // Bilinear: along g in each row, then along t. g beyond the table: the end column held (C_tip, not ΔL),
      // approximate. t/w below 0.05: the 0.05 row; beyond 2: the last two rows extended (C_tip grows by about 1/g per
      // unit of t, as the physics does), not approximate.
      const gq = Math.min(Math.max(g, gLo), gHi);
      const col = C_TIP.map(([tw, row]): [number, number] => [tw, cTipRow(row, gq)]);
      let dL = lookup(col, Math.max(t, C_TIP[0][0])).t - g - 1 - t;
      let approximate = g < gLo - 1e-9 || g > gHi + 1e-9;
      // Corner blocks on the turn's two outer corners: twice the 90° corner's change.
      if ((b.chamfer ?? 0) > 0) {
        const c = corner(b.chamfer! / w);
        dL += 2 * (c.t - T_CORNER[0][1]);
        approximate ||= c.approximate;
      }
      return { dL: dL * w, approximate };
    }
    case 'elbow': {
      const table = b.angle === 90 ? E_90 : E_45;
      const r = Math.max(b.radius, 0);
      if (r / b.dia > table[table.length - 1][0]) return { dL: elbowFormula(b.dia, r, b.angle), approximate: false };
      return { dL: lookup(table, r / b.dia).t * b.dia, approximate: false };
    }
  }
}

/** How much longer to build the folded vent's centre line than the length on the tuning curve: −Σ ΔL (≥ 0). */
export function foldedLength(bends: Bend[]): { added: number; approximate: boolean } {
  let added = 0;
  let approximate = false;
  for (const b of bends) {
    const r = bendDeltaL(b);
    added -= r.dL;
    approximate ||= r.approximate;
  }
  return { added, approximate };
}
