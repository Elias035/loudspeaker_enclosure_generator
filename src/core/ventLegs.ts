import type { FoldDir, PanelSide, VentFold, VentPlacement, VentSection } from './types';
import type { Rect } from './driver';

/**
 * The legs of a folded vent as boxes, the one description of its shape: placement (vent.ts), the drawing
 * (BafflePreview.tsx) and the checks all use it. x and y are external mm from the top-left corner seen from the front;
 * z is the depth from the inner face of the panel the vent is mounted in. Boxes are outsides (walls included); a round
 * tube takes its square.
 */
export interface Box3 extends Rect {
  z0: number;
  z1: number;
}

export interface FoldLegs {
  /** From the mounting panel to the outside of the fold's end. */
  leg1: Box3;
  /** The part beside leg 1, to the inner opening. */
  leg2: Box3;
  /** The flare's lip at the inner opening (round tubes with flared ends). */
  lip?: Box3;
  /** The space kept free in front of the inner opening. */
  free: Box3;
}

export const isVertical = (d: FoldDir): boolean => d === 'up' || d === 'down';
/** Which way a direction points along its axis (external mm grow right and down). */
export const dirSign = (d: FoldDir): 1 | -1 => (d === 'down' || d === 'right' ? 1 : -1);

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
  // U-turn: leg 2 beside leg 1, back towards the mounting panel. Rectangular: leg 1's wall is the divider between them.
  const opening = f.corner - f.leg2;
  const d = s * f.spacing!;
  const [a, b] = section.kind === 'round' ? [lo + d, hi + d] : [near, near + d];
  const [a1, b1] = [Math.min(a, b) - lip, Math.max(a, b) + lip];
  return {
    leg1,
    leg2: box(a, b, opening, far),
    ...(lip > 0 ? { lip: box(a1, b1, opening, opening + lip, lip) } : {}),
    free: box(a1, b1, opening - free, opening, lip),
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
