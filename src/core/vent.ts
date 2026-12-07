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
import { baffleRequirements, basketDia, stackPositions, type StackRow } from './layout';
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

/** v: the round vent's inner Ø, or the rectangular vent's shorter inner side. */
export const ventV = (section: VentSection): number =>
  section.kind === 'round' ? section.dia : Math.min(section.w, section.h);

/** Least free space at a tube's inner end: v (automatic hard limit). */
export const ventEndGap = (section: VentSection): number => ventV(section);

/** Tube length inside the box: the physical length minus the panel it is mounted in. */
export function ventInsideLength(p: Project, location: VentLocation): number {
  return Math.max(0, p.vent.length - (location === 'front' ? baffleOf(p.material) : p.material.panel));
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

/** Arrangements the requirements allow. Two front vents always sit side by side. */
export function ventArrangements(spec: VentSpec, location: VentLocation, count: 1 | 2): VentArrangement[] {
  if (count === 1) return ['single'];
  const possible: VentArrangement[] = location === 'front' ? ['side'] : ['side', 'stacked'];
  return spec.arrangement === 'auto' ? possible : possible.filter((a) => a === spec.arrangement);
}

/** Why the requirements leave nothing to try, or null when they don't. */
export function ventSpecIssue(spec: VentSpec): string | null {
  if (!(ventTotalArea(spec) > 0)) return 'Vent area must be positive.';
  const none = ventCounts(spec).every((n) => ventLocations(spec).every((loc) => ventArrangements(spec, loc, n).length === 0));
  if (none) return 'Two front vents can only sit side by side: choose side by side, or the rear.';
  return null;
}

/**
 * Panel a rectangular tube uses as one wall of its airway (it has no tube wall there): one panel, or 'sides' for a
 * side-by-side pair, each tube against its own side panel. null = a free-standing tube.
 */
export type Against = PanelSide | 'sides' | null;

/** Panels a tube may use as a wall, per location and arrangement. Front tubes sit below the drivers, never at the top. */
function againstOptions(location: VentLocation, arrangement: VentArrangement): Against[] {
  if (arrangement === 'single') return location === 'front' ? ['bottom', 'left', 'right'] : ['left', 'right', 'top', 'bottom'];
  if (arrangement === 'side') return location === 'front' ? ['bottom', 'sides'] : ['bottom', 'top', 'sides'];
  return ['left', 'right'];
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
        const insideLength = ventInsideLength(p, location);
        for (const arrangement of ventArrangements(p.vent, location, count)) {
          for (const base of group) {
            const variants: Against[] = base.section.kind === 'rect' ? [null, ...againstOptions(location, arrangement)] : [null];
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

function wallDistance(rects: Rect[], ext: Dims, t: number): number {
  let d = Infinity;
  for (const r of rects) d = Math.min(d, r.x0 - t, ext.w - t - r.x1, r.y0 - t, ext.h - t - r.y1);
  return d;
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

  const finish = (x0: number, y0: number, row: ReturnType<typeof rowOf>, obstacle: number): VentPlacement => {
    const rects = row.tubes.map(({ dx, dy }) => ({
      x0: x0 + dx,
      y0: y0 + dy,
      x1: x0 + dx + cfg.shape.outerW,
      y1: y0 + dy + cfg.shape.outerH,
    }));
    return {
      location: cfg.location,
      arrangement: cfg.arrangement,
      section: cfg.shape.section,
      aspect: cfg.shape.aspect,
      outerW: cfg.shape.outerW,
      outerH: cfg.shape.outerH,
      centres: rects.map((r) => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 })),
      open: tubeOpen(cfg.against, cfg.count),
      insideLength: cfg.insideLength,
      endClearance: int.d - cfg.insideLength - obstacle,
      wallDist: wallDistance(rects, ext, t),
      displacementL: cfg.displacementL,
    };
  };

  if (cfg.location === 'front') {
    const row = rowOf(cfg, gap);
    const stackRow = frontStackRow(p, cfg.arrangement, cfg.shape.outerW, cfg.shape.outerH);
    const req = baffleRequirements(p.drivers, p.layout, m, p.clearances, stackRow);
    if (ext.w < req.minExtW - EPS) return { issue: `${where}: width needs ≥ ${fmt(req.minExtW)}` };
    if (int.w < req.minIntW - EPS) return { issue: `${where}: width needs ≥ ${fmt(req.minIntW + 2 * t)}` };
    if (ext.h < req.minExtH - EPS) return { issue: `${where}: height needs ≥ ${fmt(req.minExtH)}` };
    const needD = cfg.insideLength + cfg.endGap;
    if (int.d < needD - EPS) return { issue: `${where}: depth needs ≥ ${extD(needD)}` };
    const sp = stackPositions(p.drivers, p.layout, m, p.clearances, ext.w, ext.h, stackRow);
    const ow = cfg.shape.outerW;
    // Against the bottom panel: pinned there. The stack leaves at least the flange gap above it.
    const y0 = cfg.against === 'bottom' ? ext.h - t - cfg.shape.outerH : sp.rowTop!;
    if (cfg.arrangement === 'side') {
      if (cfg.against === 'sides') {
        return { placement: finish(t, y0, { ...row, tubes: [{ dx: 0, dy: 0 }, { dx: int.w - ow, dy: 0 }] }, 0) };
      }
      // Spread the pair so the free air left, between and right is equal.
      const free = (int.w - 2 * ow) / 3;
      const spread = { ...row, tubes: [{ dx: 0, dy: 0 }, { dx: ow + free, dy: 0 }] };
      return { placement: finish(t + free, y0, spread, 0) };
    }
    const x0 = cfg.against === 'left' ? t : cfg.against === 'right' ? ext.w - t - ow : sp.x - row.w / 2;
    return { placement: finish(x0, y0, row, 0) };
  }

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
  if (bands.length) {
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
      const pl = finish(xc.x0, y0, r, obstacle);
      if (!best || pl.wallDist > best.wallDist + EPS) best = pl;
    }
  }
  if (best) return { placement: best };
  const hasDriverBehind = leastNeed > cfg.insideLength + cfg.endGap + EPS;
  return {
    issue: `${where}: depth needs ≥ ${extD(leastNeed)}${hasDriverBehind ? ' (driver in the way)' : ''}`,
  };
}

const ARR_ORDER: Record<VentArrangement, number> = { single: 0, side: 0, stacked: 1 };

/**
 * Pick the best fitting placement. `intFor` gives the box for a configuration (its volume depends on the
 * vent's displacement) or null when that box breaks a dimension limit.
 * Preference (until goals rank them): fewer vents → squarest shape → front → side by side → most free air.
 */
export function chooseVent(
  configs: VentConfig[],
  p: Project,
  intFor: (cfg: VentConfig) => Dims | null,
): { cfg: VentConfig; int: Dims; placement: VentPlacement } | null {
  let i = 0;
  while (i < configs.length) {
    const rank = configs[i].rank;
    let best: { cfg: VentConfig; int: Dims; placement: VentPlacement; key: number[] } | null = null;
    for (; i < configs.length && configs[i].rank === rank; i++) {
      const cfg = configs[i];
      const int = intFor(cfg);
      if (!int) continue;
      const { placement } = placeVent(p, int, cfg);
      if (!placement) continue;
      const key = [
        cfg.location === 'front' ? 0 : 1,
        ARR_ORDER[cfg.arrangement],
        -placement.wallDist,
      ];
      if (!best || lexLess(key, best.key)) best = { cfg, int, placement, key };
    }
    if (best) return best;
  }
  return null;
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
 * The front vent row as the driver stack sees it. The solver and the preview must both use this, or the
 * drivers end up in different places (alignment shifts depend on the row's clearances).
 */
export function frontStackRow(p: Project, arrangement: VentArrangement, outerW: number, outerH: number): StackRow {
  const row = rowOf({ arrangement, shape: { outerW, outerH } }, p.vent.flangeGap);
  // Tubes may touch the panels.
  const edge = p.material.panel;
  return {
    w: row.w, // a pair spreads across the width; this is only its minimum width
    h: row.h,
    sideMin: edge,
    bottomMin: edge,
    // Measured from the tube's outer profile; 0 = touching, never overlapping.
    flangeGap: Math.max(0, p.vent.flangeGap),
  };
}

/** Front placements: the row to lay out the driver stack with. Undefined for rear vents. */
export const ventStackRow = (p: Project, pl: VentPlacement): StackRow | undefined =>
  pl.location === 'front' ? frontStackRow(p, pl.arrangement, pl.outerW, pl.outerH) : undefined;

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
