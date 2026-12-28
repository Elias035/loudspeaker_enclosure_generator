import type { BendKind, FoldDir, PanelSide, PipeBend, VentFold, VentPlacement, VentSection } from './types';
import type { Rect } from './driver';

/**
 * The legs of a folded vent as boxes, the one description of its shape: placement (vent.ts), the drawing
 * (BafflePreview.tsx) and the checks all use it. x and y are external mm from the top-left corner seen from the front;
 * z is the depth from the inner face of the panel the vent is mounted in. Boxes are outsides (walls included); a round
 * tube takes its square, and a pipe bend a row of boxes along its arc.
 */
export interface Box3 extends Rect {
  z0: number;
  z1: number;
}

export interface FoldLegs {
  /** From the mounting panel to the outside of the fold's end (round: to where the bend starts). */
  leg1: Box3;
  /** The part beside leg 1, to the inner opening (round: from where the bend ends). */
  leg2: Box3;
  /** Round: the bend(s), the pipe between two bends, and the sockets. */
  bends?: Box3[];
  /** The flare's lip at the inner opening (round tubes with flared ends). */
  lip?: Box3;
  /** The space kept free in front of the inner opening. */
  free: Box3;
}

export const isVertical = (d: FoldDir): boolean => d === 'up' || d === 'down';
/** Which way a direction points along its axis (external mm grow right and down). */
export const dirSign = (d: FoldDir): 1 | -1 => (d === 'down' || d === 'right' ? 1 : -1);

/** Every solid part of a folded tube. */
export const solidParts = (l: FoldLegs): Box3[] => [l.leg1, l.leg2, ...(l.bends ?? []), ...(l.lip ? [l.lip] : [])];

/** Boxes along the arc of a pipe bend: fine enough for a long bend, whose arc runs well inside its corner. */
const ARC_BOXES: Record<BendKind, number> = { long: 10, short: 4 };

/** Whether a round vent's leg 2 has a socket at the bend: a long bend always, a short one when its plain end isn't enough. */
export const leg2Socket = (b: PipeBend, leg2: number): boolean => b.plain === undefined || leg2 > b.plain + 1e-6;

/**
 * Where the sockets of a pipe's fold are, besides the one on leg 1: those across, from `a` to `b` from leg 1's axis towards
 * leg 2, and, on a U-turn, whether leg 2 has one at its bend. A long U-turn's two sockets, mouth to mouth, count as one; of
 * two short bends the second one's socket holds the first one's plain end (its mouth at most at the end of that bend).
 */
export function bendSockets(f: Pick<VentFold, 'spacing' | 'leg2'>, b: PipeBend): { across: [number, number][]; leg2: boolean } {
  const leg2 = leg2Socket(b, f.leg2);
  if (f.spacing === undefined) return { across: leg2 ? [[b.z, b.z + b.socketDepth]] : [], leg2 };
  const end = f.spacing - b.z;
  return { across: [[b.plain === undefined ? b.z : Math.max(b.z, end - b.socketDepth), end]], leg2 };
}

/** Centre of the airway along the fold's axis: the footprint's, unless a panel is the tube's wall on that axis. */
function airwayCentre(r: Rect, open: PanelSide | null, section: VentSection, vertical: boolean): number {
  if (section.kind === 'rect') {
    if (vertical && open === 'top') return r.y0 + section.h / 2;
    if (vertical && open === 'bottom') return r.y1 - section.h / 2;
    if (!vertical && open === 'left') return r.x0 + section.w / 2;
    if (!vertical && open === 'right') return r.x1 - section.w / 2;
  }
  return vertical ? (r.y0 + r.y1) / 2 : (r.x0 + r.x1) / 2;
}

/**
 * The legs of one tube: `r` its opening's outside on the mounting panel, `open` the panel it uses as its wall, `lip`
 * how far a flare reaches beyond the tube at the inner opening, `free` the space in front of that opening.
 */
export function foldLegs(
  r: Rect,
  open: PanelSide | null,
  section: VentSection,
  f: VentFold,
  dir: FoldDir,
  lip: number,
  free: number,
): FoldLegs {
  const v = isVertical(dir);
  const s = dirSign(dir);
  /** From `a` to `b` along the axis, the tube's own width across it grown by `g`. */
  const box = (a: number, b: number, z0: number, z1: number, g = 0): Box3 => {
    const [lo, hi] = a < b ? [a, b] : [b, a];
    return v ? { x0: r.x0 - g, x1: r.x1 + g, y0: lo, y1: hi, z0, z1 } : { x0: lo, x1: hi, y0: r.y0 - g, y1: r.y1 + g, z0, z1 };
  };
  if (f.bend) return pipeLegs(v ? (r.y0 + r.y1) / 2 : (r.x0 + r.x1) / 2, v ? r.y1 - r.y0 : r.x1 - r.x0, f, f.bend, s, lip, free, box);
  const far = f.corner + f.after;
  const [lo, hi] = v ? [r.y0, r.y1] : [r.x0, r.x1];
  const near = s > 0 ? hi : lo; // leg 1's edge towards leg 2
  const leg1: Box3 = { ...r, z0: 0, z1: far };
  if (f.angle === 90) {
    const end = airwayCentre(r, open, section, v) + s * f.leg2;
    const [z0, z1] = [f.corner - f.before, far];
    return {
      leg1,
      leg2: box(near, end, z0, z1),
      ...(lip > 0 ? { lip: box(end - s * lip, end, z0 - lip, z1 + lip, lip) } : {}),
      free: box(end, end + s * free, z0 - lip, z1 + lip, lip),
    };
  }
  // U-turn: leg 2 beside leg 1, back towards the mounting panel. Leg 1's wall is the divider between them.
  const opening = f.corner - f.leg2;
  const d = s * f.spacing!;
  return { leg1, leg2: box(near, near + d, opening, far), free: box(near, near + d, opening - free, opening) };
}

/**
 * The legs of a pipe (outer Ø `od`, leg 1's axis at `c` along the fold's axis) that turns through pipe bends: straight
 * legs, arcs of the bend's radius and its sockets. `box` as in `foldLegs`.
 */
function pipeLegs(
  c: number,
  od: number,
  f: VentFold,
  b: PipeBend,
  s: 1 | -1,
  lip: number,
  free: number,
  box: (a: number, b: number, z0: number, z1: number, g?: number) => Box3,
): FoldLegs {
  const [half, sock, grow] = [od / 2, b.socketDia / 2, (b.socketDia - od) / 2];
  /** u: from leg 1's axis towards leg 2. */
  const at = (u0: number, u1: number, z0: number, z1: number, g = 0) => box(c + s * u0, c + s * u1, z0, z1, g);
  const start = f.corner - b.z; // where the bend leaves leg 1's straight part
  const [ro, ri] = [b.z + half, Math.max(0, b.z - half)];
  const bends: Box3[] = [];
  const n = ARC_BOXES[f.bend!.kind];
  /** The quarter turn from depth to across; `mirror`: the second bend of a U-turn, about its own corner. */
  const arc = (mirror?: number) => {
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [(i * Math.PI) / (2 * n), ((i + 1) * Math.PI) / (2 * n)];
      const [u0, u1] = [b.z - ro * Math.cos(a0), b.z - ri * Math.cos(a1)];
      const [z0, z1] = [start + ri * Math.sin(a0), start + ro * Math.sin(a1)];
      bends.push(mirror === undefined ? at(u0, u1, z0, z1) : at(mirror - u1, mirror - u0, z0, z1));
    }
  };
  const leg1 = at(-half, half, 0, start);
  arc();
  bends.push(at(-sock, sock, start - b.socketDepth, start, grow));
  const sockets = bendSockets(f, b);
  for (const [u0, u1] of sockets.across) bends.push(at(u0, u1, f.corner - sock, f.corner + sock, grow));
  if (f.angle === 90) {
    const end = f.leg2;
    const [z0, z1] = [f.corner - half, f.corner + half];
    return {
      leg1,
      leg2: at(b.z, end, z0, z1),
      bends,
      ...(lip > 0 ? { lip: at(end - lip, end, z0 - lip, z1 + lip, lip) } : {}),
      free: at(end, end + free, z0 - lip, z1 + lip, lip),
    };
  }
  const d = f.spacing!;
  const opening = f.corner - f.leg2;
  arc(d);
  bends.push(at(b.z, d - b.z, f.corner - half, f.corner + half));
  if (sockets.leg2) bends.push(at(d - sock, d + sock, start - b.socketDepth, start, grow));
  const [a0, a1] = [d - half - lip, d + half + lip];
  return {
    leg1,
    leg2: at(d - half, d + half, opening, start),
    bends,
    ...(lip > 0 ? { lip: at(a0, a1, opening, opening + lip, lip) } : {}),
    free: at(a0, a1, opening - free, opening, lip),
  };
}

/** The legs of tube `i` of a placed folded vent. */
export function placedLegs(pl: VentPlacement, i: number): FoldLegs {
  const { x, y } = pl.centres[i];
  const r = { x0: x - pl.outerW / 2, y0: y - pl.outerH / 2, x1: x + pl.outerW / 2, y1: y + pl.outerH / 2 };
  const lip = pl.section.kind === 'round' ? (pl.flares?.inner ?? 0) : 0;
  return foldLegs(r, pl.open[i], pl.section, pl.fold!, pl.fold!.dirs[i], lip, pl.endClearance);
}

/** Gap between two boxes (0 when they touch or overlap). */
export const boxGap = (a: Box3, b: Box3): number =>
  Math.hypot(
    Math.max(a.x0 - b.x1, 0, b.x0 - a.x1),
    Math.max(a.y0 - b.y1, 0, b.y0 - a.y1),
    Math.max(a.z0 - b.z1, 0, b.z0 - a.z1),
  );

export const boxesOverlap = (a: Box3, b: Box3, eps = 1e-6): boolean =>
  a.x0 < b.x1 - eps && b.x0 < a.x1 - eps && a.y0 < b.y1 - eps && b.y0 < a.y1 - eps && a.z0 < b.z1 - eps && b.z0 < a.z1 - eps;
