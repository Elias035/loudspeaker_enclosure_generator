import type {
  Dims,
  PanelSide,
  Project,
  VentArrangement,
  VentLocation,
  VentPlacement,
  VentSection,
  VentSpec,
} from './types';
import { depthAtRadius } from './driver';
import { basketDia, stackPositions } from './layout';
import { baffleOf } from './bounds';

const MM3_PER_L = 1e6;
const EPS = 1e-6;

/** Aspect ratios tried for rectangular vents, squarest first. */
export const ASPECT_LADDER = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** One candidate cross-section: inner section plus the tube's outer footprint. */
export interface VentShape {
  section: VentSection;
  aspect: number;
  outerW: number;
  outerH: number;
}

/** Inner cross-section area of all vents together, mm². */
export const ventTotalArea = (spec: VentSpec): number => spec.areaCm2 * 100;

/** Counts the requirements allow, preferred first (one vent is simpler). */
export const ventCounts = (spec: VentSpec): (1 | 2)[] => (spec.count === 'auto' ? [1, 2] : [spec.count]);

/**
 * Candidate shapes for one of `count` vents (each gets an equal share of the area), grouped by squareness:
 * index 0 is the squarest group. Shape 'auto': round joins the square group (round first), then flatter
 * rectangles.
 */
export function ventShapes(spec: VentSpec, count: 1 | 2 = 1): VentShape[][] {
  const A = ventTotalArea(spec) / count;
  if (!(A > 0)) return [];
  const w2 = 2 * spec.wall;
  const dia = 2 * Math.sqrt(A / Math.PI);
  const round: VentShape = { section: { kind: 'round', dia }, aspect: 1, outerW: dia + w2, outerH: dia + w2 };
  if (spec.shape === 'round') return [[round]];
  const maxA = Math.max(1, spec.maxAspect);
  const aspects = ASPECT_LADDER.filter((a) => a < maxA - EPS);
  aspects.push(maxA);
  const rect = aspects.map((a) => {
    const long = Math.sqrt(A * a);
    const short = Math.sqrt(A / a);
    const wide: VentShape = { section: { kind: 'rect', w: long, h: short }, aspect: a, outerW: long + w2, outerH: short + w2 };
    if (a <= 1 + EPS) return [wide];
    const tall: VentShape = { section: { kind: 'rect', w: short, h: long }, aspect: a, outerW: short + w2, outerH: long + w2 };
    return [wide, tall];
  });
  if (spec.shape === 'auto') rect[0] = [round, ...rect[0]];
  return rect;
}

/**
 * v: side of a square with the airway's area. The same for every shape of one vent, so squareness doesn't move the
 * end-clearance limit or goal.
 */
export const ventSquareSide = (section: VentSection): number =>
  section.kind === 'round' ? (Math.sqrt(Math.PI) / 2) * section.dia : Math.sqrt(section.w * section.h);

/** Least free space at a tube's inner end: v (automatic hard limit). */
export const ventEndGap = (section: VentSection): number => ventSquareSide(section);

/*
 * Tuning. VituixCAD's model (read off .vxe samples, see vxeFile.ts): Fb ∝ √(S / (Vb·(L + k·D₁))), with S the total
 * area, L the physical length, D₁ the Ø of one vent (equal-area circle) and k the end correction. At a given net
 * volume the tuning stays the same while the acoustic inertance per unit density, (L + k·D₁) / S, does.
 */

/** Ø of the circle with one vent's area, mm. */
export const ventEqDia = (spec: VentSpec, count: 1 | 2): number => Math.sqrt((4 * ventTotalArea(spec)) / count / Math.PI);

/** (L + k·D₁) / S, 1/mm: equal values give equal tuning. */
export const ventInertance = (spec: VentSpec, count: 1 | 2, length = spec.length): number =>
  (length + spec.endCorrection * ventEqDia(spec, count)) / ventTotalArea(spec);

/** Physical length that gives inertance `K` with the spec's area and end correction. */
export const lengthForInertance = (K: number, spec: VentSpec, count: 1 | 2): number =>
  K * ventTotalArea(spec) - spec.endCorrection * ventEqDia(spec, count);

/**
 * Total area (cm²) that gives inertance `K` at physical length `length` (mm). With x = √S:
 * K·x² − k·√(4 / (Nπ))·x − L = 0, the positive root.
 */
export function areaForInertance(K: number, length: number, endCorrection: number, count: 1 | 2): number {
  const b = endCorrection * Math.sqrt(4 / (count * Math.PI));
  const x = (b + Math.sqrt(b * b + 4 * K * length)) / (2 * K);
  return (x * x) / 100;
}

/** The count the stored length belongs to: the first the requirements allow (1 for auto). */
export const ventRefCount = (spec: VentSpec): 1 | 2 => ventCounts(spec)[0];

/**
 * Physical length for `count` vents: the stored length, or, with the tuning kept and another count than the
 * stored length belongs to, the length that keeps the tuning.
 */
export function ventLength(spec: VentSpec, count: 1 | 2): number {
  const ref = ventRefCount(spec);
  if (!spec.keepTuning || count === ref) return spec.length;
  return lengthForInertance(ventInertance(spec, ref), spec, count);
}

const round = (v: number, step: number) => Math.round(v / step) * step;

/**
 * Applies a form edit to the vent requirements. With the tuning kept (VituixCAD's behaviour): a new area, end
 * correction or count recomputes the length; a new length recomputes the area. Returns null when the edit would
 * need a length or area of zero or less.
 */
export function editVent(spec: VentSpec, edit: Partial<VentSpec>): VentSpec | null {
  const next = { ...spec, ...edit };
  if (!next.keepTuning || edit.keepTuning !== undefined || !(ventTotalArea(spec) > 0)) return next;
  const K = ventInertance(spec, ventRefCount(spec));
  if (edit.length !== undefined) {
    if (!(edit.length > 0)) return null;
    const areaCm2 = round(areaForInertance(K, edit.length, next.endCorrection, ventRefCount(next)), 0.01);
    return areaCm2 > 0 ? { ...next, areaCm2 } : null;
  }
  if (edit.areaCm2 !== undefined || edit.endCorrection !== undefined || edit.count !== undefined) {
    if (!(ventTotalArea(next) > 0)) return null;
    const length = round(lengthForInertance(K, next, ventRefCount(next)), 0.1);
    return length > 0 ? { ...next, length } : null;
  }
  return next;
}

/** Tube length inside the box: the physical length minus the panel it is mounted in. */
export function ventInsideLength(p: Project, location: VentLocation, count: 1 | 2 = ventRefCount(p.vent)): number {
  return Math.max(0, ventLength(p.vent, count) - (location === 'front' ? baffleOf(p.material) : p.material.panel));
}

/** Volume the tubes take inside the box (outer cross-section × inside length × count), litres. */
export function ventDisplacementL(shape: VentShape, insideLength: number, count: number): number {
  const outerArea =
    shape.section.kind === 'round' ? (Math.PI * shape.outerW ** 2) / 4 : shape.outerW * shape.outerH;
  return (outerArea * insideLength * count) / MM3_PER_L;
}

/** Vent locations the requirements allow. */
export const ventLocations = (spec: VentSpec): VentLocation[] =>
  spec.location === 'auto' ? ['front', 'rear'] : [spec.location];

/** Arrangements the requirements allow. */
export function ventArrangements(spec: VentSpec, location: VentLocation, count: 1 | 2, symmetric = false): VentArrangement[] {
  if (count === 1) return ['single'];
  // Front pairs may also sit apart (different row and column); only 'auto' allows that.
  // A pair apart can't be mirrored.
  const possible: VentArrangement[] = location === 'front' && !symmetric ? ['side', 'stacked', 'apart'] : ['side', 'stacked'];
  return spec.arrangement === 'auto' ? possible : possible.filter((a) => a === spec.arrangement);
}

/** Why the requirements leave nothing to try, or null when they don't. */
export function ventSpecIssue(spec: VentSpec): string | null {
  if (!(ventTotalArea(spec) > 0)) return 'Vent area must be positive.';
  return null;
}

/**
 * Panel a rectangular tube uses as one wall of its airway (it has no tube wall there): one panel, or 'sides' for a
 * side-by-side pair, each tube against its own side panel. null = a free-standing tube.
 */
export type Against = PanelSide | 'sides' | null;

/**
 * Panels a tube may use as a wall, per arrangement. A pair apart (front only) has none. Symmetric: single tubes and
 * stacked pairs stay on the centre line, so never against a side panel.
 */
function againstOptions(arrangement: VentArrangement, symmetric: boolean): Against[] {
  if (arrangement === 'single') return symmetric ? ['top', 'bottom'] : ['left', 'right', 'top', 'bottom'];
  if (arrangement === 'side') return ['bottom', 'top', 'sides'];
  if (arrangement === 'stacked') return symmetric ? [] : ['left', 'right'];
  return [];
}

/** The tube's footprint without the wall on the panel side. */
function againstShape(shape: VentShape, against: Against, wall: number): VentShape {
  if (!against) return shape;
  const horizontal = against === 'left' || against === 'right' || against === 'sides';
  return horizontal ? { ...shape, outerW: shape.outerW - wall } : { ...shape, outerH: shape.outerH - wall };
}

/** Per tube: the panel that is its wall. */
function tubeOpen(against: Against, count: 1 | 2): (PanelSide | null)[] {
  if (against === 'sides') return ['left', 'right'];
  return Array<PanelSide | null>(count).fill(against);
}

export interface VentConfig {
  shape: VentShape;
  /** Panel used as one airway wall (rectangular only). */
  against: Against;
  count: 1 | 2;
  /** Preference group: fewer vents first, then squarer shapes (0 = most preferred). */
  rank: number;
  location: VentLocation;
  arrangement: VentArrangement;
  /** Physical tube length (incl. panel); depends on the count when the tuning is kept. */
  length: number;
  insideLength: number;
  /** Least free space at the inner end (automatic hard limit). */
  endGap: number;
  displacementL: number;
}

/** Every count × shape × location × arrangement the requirements allow, in preference order. */
export function ventConfigs(p: Project): VentConfig[] {
  const out: VentConfig[] = [];
  let rank = 0;
  for (const count of ventCounts(p.vent)) {
    for (const group of ventShapes(p.vent, count)) {
      let any = false;
      for (const location of ventLocations(p.vent)) {
        const insideLength = ventInsideLength(p, location, count);
        for (const arrangement of ventArrangements(p.vent, location, count, p.symmetric)) {
          for (const base of group) {
            const variants: Against[] = base.section.kind === 'rect' ? [null, ...againstOptions(arrangement, p.symmetric)] : [null];
            for (const against of variants) {
              const shape = againstShape(base, against, p.vent.wall);
              any = true;
              out.push({
                shape,
                against,
                count,
                rank,
                location,
                arrangement,
                length: ventLength(p.vent, count),
                insideLength,
                endGap: ventEndGap(shape.section),
                displacementL: ventDisplacementL(shape, insideLength, count),
              });
            }
          }
        }
      }
      if (any) rank++;
    }
  }
  return out;
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Row footprint and tube offsets (top-left corners) within the row. */
function rowOf(
  cfg: { arrangement: VentArrangement; shape: { outerW: number; outerH: number } },
  gap: number,
): { w: number; h: number; tubes: { dx: number; dy: number }[] } {
  const { outerW: ow, outerH: oh } = cfg.shape;
  if (cfg.arrangement === 'side') return { w: 2 * ow + gap, h: oh, tubes: [{ dx: 0, dy: 0 }, { dx: ow + gap, dy: 0 }] };
  if (cfg.arrangement === 'stacked') return { w: ow, h: 2 * oh + gap, tubes: [{ dx: 0, dy: 0 }, { dx: 0, dy: oh + gap }] };
  return { w: ow, h: oh, tubes: [{ dx: 0, dy: 0 }] };
}

/**
 * Smallest distance from a tube's airway centre to the inner face of a side, top or bottom panel. Pushes vents away
 * from the walls; a tube against a panel is only half its inner size from it.
 */
function wallDistance(rects: Rect[], open: (PanelSide | null)[], section: VentSection, ext: Dims, t: number): number {
  const iw = section.kind === 'round' ? section.dia : section.w;
  const ih = section.kind === 'round' ? section.dia : section.h;
  let d = Infinity;
  rects.forEach((r, i) => {
    const x = open[i] === 'left' ? r.x0 + iw / 2 : open[i] === 'right' ? r.x1 - iw / 2 : (r.x0 + r.x1) / 2;
    const y = open[i] === 'top' ? r.y0 + ih / 2 : open[i] === 'bottom' ? r.y1 - ih / 2 : (r.y0 + r.y1) / 2;
    d = Math.min(d, x - t, ext.w - t - x, y - t, ext.h - t - y);
  });
  return d;
}

/** Tube rectangles of a row whose top-left corner is at (x0, y0). */
const rowRects = (x0: number, y0: number, row: ReturnType<typeof rowOf>, ow: number, oh: number): Rect[] =>
  row.tubes.map(({ dx, dy }) => ({ x0: x0 + dx, y0: y0 + dy, x1: x0 + dx + ow, y1: y0 + dy + oh }));


/** Distance from a point to a rectangle (0 inside). */
function rectDist(r: Rect, x: number, y: number): number {
  return Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1));
}

/** Gap between two rectangles (0 when they touch or overlap). */
function rectGap(a: Rect, b: Rect): number {
  return Math.hypot(Math.max(a.x0 - b.x1, 0, b.x0 - a.x1), Math.max(a.y0 - b.y1, 0, b.y0 - a.y1));
}

const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.y0 < b.y1 - EPS && b.y0 < a.y1 - EPS;

/** Most candidate spots kept per box before pairing them up (bounds the pair search). */
const MAX_SPOTS = 30;

/**
 * Front vents: anywhere on the baffle. Candidate spots are combinations of horizontal and vertical positions: the
 * centre line, beside each flange, between flanges, midway to the panels, and flush with the panels. A spot is
 * valid when the tube stays inside the panels, keeps `vent.flangeGap` from every flange, and clears every driver
 * body (grown by the basket clearance) inside the box. Pairs: two valid spots of the configuration's arrangement
 * that keep the gap between them.
 */
function placeFront(p: Project, int: Dims, ext: Dims, cfg: VentConfig, finish: (rects: Rect[], obstacle: number) => VentPlacement): VentFit {
  const m = p.material;
  const t = m.panel;
  const tb = baffleOf(m);
  const c = p.clearances.basket;
  const gap = p.vent.flangeGap;
  const { outerW: ow, outerH: oh } = cfg.shape;
  const extD = (dInt: number) => fmt(dInt + tb + t);

  const needD = cfg.insideLength + cfg.endGap;
  if (int.d < needD - EPS) return { issue: `front vent: depth needs ≥ ${extD(needD)}` };
  if (ow > int.w + EPS) return { issue: `front vent: width needs ≥ ${fmt(ow + 2 * t)}` };
  if (oh > int.h + EPS) return { issue: `front vent: height needs ≥ ${fmt(oh + 2 * t)}` };

  const drivers = stackPositions(p.drivers, p.layout, m, p.clearances, ext.w, ext.h).drivers.map((d) => ({
    ...d,
    r: d.driver.flangeDia / 2,
  }));

  const valid = (r: Rect): boolean => {
    if (r.x0 < t - EPS || r.x1 > ext.w - t + EPS || r.y0 < t - EPS || r.y1 > ext.h - t + EPS) return false;
    for (const d of drivers) {
      const rho = rectDist(r, d.x, d.y);
      if (rho < d.r + gap - EPS) return false;
      if (depthAtRadius(d.driver, rho - c + EPS) - tb > EPS) return false;
    }
    return true;
  };

  // Candidate centres. Symmetric: single tubes and stacked pairs on the centre line; side-by-side pairs mirrored.
  const centreOnly = p.symmetric && cfg.arrangement !== 'side';
  const xs = new Set<number>([ext.w / 2, t + ow / 2, ext.w - t - ow / 2]);
  const ys = new Set<number>([ext.h / 2, t + oh / 2, ext.h - t - oh / 2]);
  for (const d of drivers) {
    const xl = d.x - d.r - gap - ow / 2;
    const xr = d.x + d.r + gap + ow / 2;
    xs.add(xl).add(xr).add((t + d.x - d.r) / 2).add((d.x + d.r + ext.w - t) / 2);
    ys.add(d.y).add(d.y - d.r - gap - oh / 2).add(d.y + d.r + gap + oh / 2);
  }
  const byY = [...drivers].sort((a, b) => a.y - b.y);
  if (byY.length) {
    ys.add((t + byY[0].y - byY[0].r) / 2);
    const last = byY[byY.length - 1];
    ys.add((last.y + last.r + ext.h - t) / 2);
    for (let i = 1; i < byY.length; i++) ys.add((byY[i - 1].y + byY[i - 1].r + byY[i].y - byY[i].r) / 2);
  }

  if (centreOnly) {
    xs.clear();
    xs.add(ext.w / 2);
  }
  const rectAt = (x: number, y: number): Rect => ({ x0: x - ow / 2, y0: y - oh / 2, x1: x + ow / 2, y1: y + oh / 2 });
  // Spots flush with a panel, for tubes that use it as a wall.
  const flush: Record<PanelSide, (r: Rect) => boolean> = {
    left: (r) => Math.abs(r.x0 - t) < EPS,
    right: (r) => Math.abs(r.x1 - (ext.w - t)) < EPS,
    top: (r) => Math.abs(r.y0 - t) < EPS,
    bottom: (r) => Math.abs(r.y1 - (ext.h - t)) < EPS,
  };
  const open = tubeOpen(cfg.against, cfg.count);
  const okFor = (i: number) => (r: Rect) => open[i] === null || flush[open[i]!](r);

  const spots: { r: Rect; wd: number }[] = [];
  for (const x of xs) for (const y of ys) {
    const r = rectAt(x, y);
    if (valid(r)) spots.push({ r, wd: wallDistance([r], [null], cfg.shape.section, ext, t) });
  }
  if (spots.length === 0) return { issue: 'front vent: no free spot on the baffle' };
  spots.sort((a, b) => b.wd - a.wd);

  if (cfg.count === 1) {
    const s = spots.find((s) => okFor(0)(s.r));
    return s ? { placement: finish([s.r], 0) } : { issue: `front vent: no free spot against the ${cfg.against} panel` };
  }

  if (p.symmetric && cfg.arrangement === 'side') {
    // Mirrored pair: a left tube and its mirror image, which is valid too (the drivers are centred).
    let pair: Rect[] | null = null;
    for (const s of spots) {
      const a = s.r;
      if (a.x1 > ext.w / 2 + EPS || !okFor(0)(a)) continue;
      const b = { x0: ext.w - a.x1, x1: ext.w - a.x0, y0: a.y0, y1: a.y1 };
      if (!okFor(1)(b) || overlaps(a, b) || rectGap(a, b) < gap - EPS || !valid(b)) continue;
      pair = [a, b];
      break; // spots are sorted best first
    }
    return pair ? { placement: finish(pair, 0) } : { issue: 'front vents: no room for a mirrored pair on the baffle' };
  }

  // Best spots per tube (a tube against a panel only takes spots flush with it).
  const as = spots.filter((s) => okFor(0)(s.r)).slice(0, MAX_SPOTS);
  const bs = spots.filter((s) => okFor(1)(s.r)).slice(0, MAX_SPOTS);
  const sameY = (a: Rect, b: Rect) => Math.abs(a.y0 - b.y0) < EPS;
  const sameX = (a: Rect, b: Rect) => Math.abs(a.x0 - b.x0) < EPS;
  let best: Rect[] | null = null;
  let bestWd = -Infinity;
  for (let i = 0; i < as.length; i++) {
    for (let j = 0; j < bs.length; j++) {
      const a = as[i].r;
      const b = bs[j].r;
      // Order: left tube first (side), upper tube first (stacked), else either way.
      if (cfg.arrangement === 'side' && !(sameY(a, b) && a.x0 < b.x0)) continue;
      if (cfg.arrangement === 'stacked' && !(sameX(a, b) && a.y0 < b.y0)) continue;
      if (cfg.arrangement === 'apart' && (sameX(a, b) || sameY(a, b) || a.y0 > b.y0)) continue;
      if (overlaps(a, b) || rectGap(a, b) < gap - EPS) continue;
      const wd = Math.min(as[i].wd, bs[j].wd);
      if (wd > bestWd + EPS) {
        best = [a, b];
        bestWd = wd;
      }
    }
  }
  return best ? { placement: finish(best, 0) } : { issue: 'front vents: no room for two on the baffle' };
}

export interface VentFit {
  placement?: VentPlacement;
  /** Why it doesn't fit (external mm), when it doesn't. */
  issue?: string;
}

const fmt = (v: number) => (Math.round(v * 10) / 10).toString();

/** Try to place one configuration in a box with the given internal dimensions. */
export function placeVent(p: Project, int: Dims, cfg: VentConfig): VentFit {
  const m = p.material;
  const t = m.panel;
  const c = p.clearances.basket;
  // Tubes may touch the side, top and bottom panels: no clearance to them.
  const sc = 0;
  const gap = p.vent.flangeGap;
  const tb = baffleOf(m);
  const ext: Dims = { w: int.w + 2 * t, h: int.h + 2 * t, d: int.d + tb + t };
  const extD = (dInt: number) => fmt(dInt + tb + t);
  const where = `${cfg.location} vent`;

  const open = tubeOpen(cfg.against, cfg.count);
  const finish = (rects: Rect[], obstacle: number): VentPlacement => {
    return {
      location: cfg.location,
      arrangement: cfg.arrangement,
      section: cfg.shape.section,
      aspect: cfg.shape.aspect,
      outerW: cfg.shape.outerW,
      outerH: cfg.shape.outerH,
      centres: rects.map((r) => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 })),
      open,
      length: cfg.length,
      insideLength: cfg.insideLength,
      endClearance: int.d - cfg.insideLength - obstacle,
      wallDist: wallDistance(rects, open, cfg.shape.section, ext, t),
      displacementL: cfg.displacementL,
    };
  };

  if (cfg.location === 'front') return placeFront(p, int, ext, cfg, finish);

  // Rear panel: tubes run forward, towards the baffle and the drivers mounted in it.
  const row = rowOf(cfg, gap);
  if (row.w > int.w - 2 * sc + EPS) return { issue: `${where}: width needs ≥ ${fmt(row.w + 2 * sc + 2 * t)}` };
  if (row.h > int.h - 2 * sc + EPS) return { issue: `${where}: height needs ≥ ${fmt(row.h + 2 * sc + 2 * t)}` };

  const sp = stackPositions(p.drivers, p.layout, m, p.clearances, ext.w, ext.h);
  const bands = sp.drivers.map(({ driver, x, y }) => {
    const r = basketDia(driver) / 2 + c;
    return { driver, x, y, rect: { x0: x - r, y0: y - r, x1: x + r, y1: y + r } };
  });

  const xl = t + sc;
  const xr = ext.w - t - sc - row.w;
  const yt = t + sc;
  const yb = ext.h - t - sc - row.h;
  const clampX = (x: number) => Math.min(xr, Math.max(xl, x));
  const clampY = (y: number) => Math.min(yb, Math.max(yt, y));

  // Horizontal candidates: centred; side-by-side pair spread with equal free air; beside the driver column.
  const xs: { x0: number; tubes?: { dx: number; dy: number }[] }[] = [{ x0: clampX(ext.w / 2 - row.w / 2) }];
  if (cfg.arrangement === 'side') {
    const free = (int.w - 2 * cfg.shape.outerW) / 3;
    if (free >= gap - EPS) {
      xs.push({ x0: t + free, tubes: [{ dx: 0, dy: 0 }, { dx: cfg.shape.outerW + free, dy: 0 }] });
    }
  }
  // Beside the driver column is off-centre: not symmetric.
  if (bands.length && !p.symmetric) {
    const colL = Math.min(...bands.map((b) => b.rect.x0));
    const colR = Math.max(...bands.map((b) => b.rect.x1));
    if (colL - t - sc >= row.w) xs.push({ x0: clampX((t + colL) / 2 - row.w / 2) });
    if (ext.w - t - sc - colR >= row.w) xs.push({ x0: clampX((colR + ext.w - t) / 2 - row.w / 2) });
  }

  // Vertical candidates: centre of each free gap between baskets, the middle, and near top/bottom.
  const ys = new Set<number>([
    clampY(ext.h / 2 - row.h / 2),
    yt,
    yb,
    // Just clear of a basket, so the tube passes only the drivers it must.
    ...bands.flatMap((b) => [clampY(b.rect.y1), clampY(b.rect.y0 - row.h)]),
  ]);
  const sorted = bands.map((b) => b.rect).sort((a, b) => a.y0 - b.y0);
  let cursor = t + sc;
  for (const r of sorted) {
    if (r.y0 - cursor >= row.h) ys.add(clampY((cursor + r.y0) / 2 - row.h / 2));
    cursor = Math.max(cursor, r.y1);
  }
  if (ext.h - t - sc - cursor >= row.h) ys.add(clampY((cursor + ext.h - t - sc) / 2 - row.h / 2));

  // A tube using a panel as its wall sits flush against that panel.
  let xsUse = xs;
  let ysUse: Iterable<number> = ys;
  if (cfg.against === 'left') xsUse = [{ x0: xl }];
  if (cfg.against === 'right') xsUse = [{ x0: xr }];
  if (cfg.against === 'sides') xsUse = [{ x0: t, tubes: [{ dx: 0, dy: 0 }, { dx: int.w - cfg.shape.outerW, dy: 0 }] }];
  if (cfg.against === 'top') ysUse = [yt];
  if (cfg.against === 'bottom') ysUse = [yb];

  let best: VentPlacement | null = null;
  let leastNeed = Infinity;
  for (const xc of xsUse) {
    const r = xc.tubes ? { ...row, tubes: xc.tubes } : row;
    for (const y0 of ysUse) {
      const rects = r.tubes.map(({ dx, dy }) => ({
        x0: xc.x0 + dx,
        y0: y0 + dy,
        x1: xc.x0 + dx + cfg.shape.outerW,
        y1: y0 + dy + cfg.shape.outerH,
      }));
      let obstacle = 0;
      // A tube must clear the driver's outline (grown by the basket clearance) where it reaches the tube.
      for (const b of bands) {
        for (const rc of rects) {
          const rho = Math.hypot(Math.max(rc.x0 - b.x, 0, b.x - rc.x1), Math.max(rc.y0 - b.y, 0, b.y - rc.y1));
          obstacle = Math.max(obstacle, depthAtRadius(b.driver, rho - c + EPS) - tb);
        }
      }
      const need = cfg.insideLength + cfg.endGap + obstacle;
      leastNeed = Math.min(leastNeed, need);
      if (int.d < need - EPS) continue;
      const pl = finish(rowRects(xc.x0, y0, r, cfg.shape.outerW, cfg.shape.outerH), obstacle);
      // Most free space at the tube end first, then to the side panels.
      if (!best || lexLess([-pl.endClearance, -pl.wallDist], [-best.endClearance, -best.wallDist])) best = pl;
    }
  }
  if (best) return { placement: best };
  const hasDriverBehind = leastNeed > cfg.insideLength + cfg.endGap + EPS;
  return {
    issue: `${where}: depth needs ≥ ${extD(leastNeed)}${hasDriverBehind ? ' (driver in the way)' : ''}`,
  };
}

const ARR_ORDER: Record<VentArrangement, number> = { single: 0, side: 0, stacked: 1, apart: 2 };

/** Free space at the inner end counts up to 3 v ("prefer more", saturating). */
export const VENT_BACK_SATURATION = 3;

/** How far the free space at the tube end falls short of saturation, mm (0 = saturated). */
export const ventBackDeficit = (pl: VentPlacement): number =>
  Math.max(0, VENT_BACK_SATURATION * ventSquareSide(pl.section) - pl.endClearance);

/** Identifies a configuration: count, location, arrangement, panel wall and cross-section. */
export function ventKey(cfg: VentConfig): string {
  const s = cfg.shape.section;
  const sec = s.kind === 'round' ? 'round' : `rect ${cfg.shape.aspect} ${s.w >= s.h ? 'wide' : 'tall'}`;
  return [cfg.count, cfg.location, cfg.arrangement, cfg.against ?? '-', sec].join('|');
}

export interface VentChoice {
  cfg: VentConfig;
  int: Dims;
  placement: VentPlacement;
}

/**
 * The best fitting placement of each preference group, most preferred group first. Within a group:
 * front → side by side → stacked → apart → most free space at the tube end → most free space to the side panels.
 */
function* groupBests(
  configs: VentConfig[],
  p: Project,
  intFor: (cfg: VentConfig) => Dims | null,
  worthTrying: (cfg: VentConfig, int: Dims) => boolean = () => true,
): Generator<VentChoice> {
  let i = 0;
  while (i < configs.length) {
    const rank = configs[i].rank;
    let best: (VentChoice & { key: number[] }) | null = null;
    for (; i < configs.length && configs[i].rank === rank; i++) {
      const cfg = configs[i];
      const head = [cfg.location === 'front' ? 0 : 1, ARR_ORDER[cfg.arrangement]];
      // Location and arrangement come first: once one fits, worse ones can't win.
      if (best && lexLess(best.key.slice(0, 2), head)) continue;
      const int = intFor(cfg);
      if (!int || !worthTrying(cfg, int)) continue;
      const { placement } = placeVent(p, int, cfg);
      if (!placement) continue;
      const key = [...head, -placement.endClearance, -placement.wallDist];
      if (!best || lexLess(key, best.key)) best = { cfg, int, placement, key };
    }
    if (best) yield best;
  }
}

/**
 * Pick the best fitting placement. `intFor` gives the box for a configuration (its volume depends on the
 * vent's displacement) or null when that box breaks a dimension limit.
 * Preference: fewer vents → squarest shape → (within a group) see `groupBests`.
 */
export function chooseVent(configs: VentConfig[], p: Project, intFor: (cfg: VentConfig) => Dims | null): VentChoice | null {
  for (const b of groupBests(configs, p, intFor)) return b;
  return null;
}

/**
 * Vent candidates for one box, for the goals to rank: the most preferred fitting group, then each less preferred
 * group only while it has more free space at the tube end, by at least a search step (squareness is given up only
 * for back clearance), until that is saturated.
 */
export function ventCandidates(configs: VentConfig[], p: Project, intFor: (cfg: VentConfig) => Dims | null): VentChoice[] {
  const out: VentChoice[] = [];
  let least = Infinity;
  // Gains below one search step count as none (the front treats them as equal).
  const minGain = Math.max(p.step, EPS);
  // The tube end is at most the box depth minus the tube away from the opposite panel: skip what can't gain enough.
  const worthTrying = (cfg: VentConfig, int: Dims) =>
    least === Infinity || VENT_BACK_SATURATION * ventSquareSide(cfg.shape.section) - (int.d - cfg.insideLength) < least - minGain;
  for (const b of groupBests(configs, p, intFor, worthTrying)) {
    const def = ventBackDeficit(b.placement);
    if (def < least - minGain || least === Infinity) {
      out.push(b);
      least = def;
    }
    if (least <= EPS) break;
  }
  return out;
}

function lexLess(a: number[], b: number[]): boolean {
  for (let k = 0; k < a.length; k++) {
    if (a[k] < b[k] - EPS) return true;
    if (a[k] > b[k] + EPS) return false;
  }
  return false;
}

/** Why no vent fits: the closest miss per location, for the most preferred group. */
export function ventIssues(configs: VentConfig[], p: Project, intFor: (cfg: VentConfig) => Dims | null): string[] {
  const out: string[] = [];
  const first = configs[0]?.rank;
  for (const location of ['front', 'rear'] as VentLocation[]) {
    const cfgs = configs.filter((c) => c.rank === first && c.location === location);
    for (const cfg of cfgs) {
      const int = intFor(cfg);
      if (!int) continue;
      const { issue } = placeVent(p, int, cfg);
      if (issue) {
        out.push(issue);
        break;
      }
    }
  }
  return out;
}

/**
 * Inner airway of tube `i` (rectangular), external mm. Centred in the tube footprint, or flush with the panel that
 * forms one of its walls.
 */
export function boreRect(pl: VentPlacement, i: number): { x: number; y: number; w: number; h: number } {
  if (pl.section.kind !== 'rect') throw new Error('rectangular vents only');
  const { w, h } = pl.section;
  const c = pl.centres[i];
  const ox = c.x - pl.outerW / 2;
  const oy = c.y - pl.outerH / 2;
  const open = pl.open[i];
  const x = open === 'left' ? ox : open === 'right' ? ox + pl.outerW - w : c.x - w / 2;
  const y = open === 'top' ? oy : open === 'bottom' ? oy + pl.outerH - h : c.y - h / 2;
  return { x, y, w, h };
}
