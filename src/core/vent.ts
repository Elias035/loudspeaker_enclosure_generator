import type {
  Dims,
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

/** Inner cross-section area of one vent, mm². */
export function ventInnerArea(spec: VentSpec): number {
  if (spec.shape === 'round' && spec.sizeBy === 'diameter') return (Math.PI * spec.diameter ** 2) / 4;
  return spec.areaCm2 * 100;
}

/** Candidate shapes grouped by squareness: index 0 is the squarest group. */
export function ventShapes(spec: VentSpec): VentShape[][] {
  const A = ventInnerArea(spec);
  if (!(A > 0)) return [];
  const w2 = 2 * spec.wall;
  if (spec.shape === 'round') {
    const dia = spec.sizeBy === 'diameter' ? spec.diameter : 2 * Math.sqrt(A / Math.PI);
    return [[{ section: { kind: 'round', dia }, aspect: 1, outerW: dia + w2, outerH: dia + w2 }]];
  }
  const maxA = Math.max(1, spec.maxAspect);
  const aspects = ASPECT_LADDER.filter((a) => a < maxA - EPS);
  aspects.push(maxA);
  return aspects.map((a) => {
    const long = Math.sqrt(A * a);
    const short = Math.sqrt(A / a);
    const wide: VentShape = { section: { kind: 'rect', w: long, h: short }, aspect: a, outerW: long + w2, outerH: short + w2 };
    if (a <= 1 + EPS) return [wide];
    const tall: VentShape = { section: { kind: 'rect', w: short, h: long }, aspect: a, outerW: short + w2, outerH: long + w2 };
    return [wide, tall];
  });
}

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

export interface VentConfig {
  shape: VentShape;
  /** Squareness group (0 = squarest). */
  rank: number;
  location: VentLocation;
  arrangement: VentArrangement;
  insideLength: number;
  displacementL: number;
}

/** Every shape × location × arrangement to try, in preference order. */
export function ventConfigs(p: Project): VentConfig[] {
  const out: VentConfig[] = [];
  ventShapes(p.vent).forEach((group, rank) => {
    for (const location of ['front', 'rear'] as VentLocation[]) {
      const insideLength = ventInsideLength(p, location);
      // Two front vents always sit side by side; at the rear they may also be stacked.
      const arrangements: VentArrangement[] =
        p.vent.count === 1 ? ['single'] : location === 'front' ? ['side'] : ['side', 'stacked'];
      for (const arrangement of arrangements) {
        for (const shape of group) {
          out.push({
            shape,
            rank,
            location,
            arrangement,
            insideLength,
            displacementL: ventDisplacementL(shape, insideLength, p.vent.count),
          });
        }
      }
    }
  });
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
  const sc = p.vent.sideClearance;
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
      insideLength: cfg.insideLength,
      endClearance: int.d - cfg.insideLength - obstacle,
      wallDist: wallDistance(rects, ext, t),
      displacementL: cfg.displacementL,
    };
  };

  if (cfg.location === 'front') {
    const row = rowOf(cfg, p.layout.gap);
    const stackRow = frontStackRow(p, cfg.arrangement, cfg.shape.outerW, cfg.shape.outerH);
    const req = baffleRequirements(p.drivers, p.layout, m, p.clearances, stackRow);
    if (ext.w < req.minExtW - EPS) return { issue: `${where}: width needs ≥ ${fmt(req.minExtW)}` };
    if (int.w < req.minIntW - EPS) return { issue: `${where}: width needs ≥ ${fmt(req.minIntW + 2 * t)}` };
    if (ext.h < req.minExtH - EPS) return { issue: `${where}: height needs ≥ ${fmt(req.minExtH)}` };
    const needD = cfg.insideLength + p.vent.endGap;
    if (int.d < needD - EPS) return { issue: `${where}: depth needs ≥ ${extD(needD)}` };
    const sp = stackPositions(p.drivers, p.layout, m, p.clearances, ext.w, ext.h, stackRow);
    if (cfg.arrangement === 'side') {
      const x0 = t + sc;
      const spread = { ...row, tubes: [{ dx: 0, dy: 0 }, { dx: ext.w - 2 * (t + sc) - cfg.shape.outerW, dy: 0 }] };
      return { placement: finish(x0, sp.rowTop!, spread, 0) };
    }
    return { placement: finish(sp.x - row.w / 2, sp.rowTop!, row, 0) };
  }

  // Rear panel: tubes run forward, towards the baffle and the drivers mounted in it.
  const row = rowOf(cfg, c);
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
    if (free >= Math.max(sc, c) - EPS) {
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

  let best: VentPlacement | null = null;
  let leastNeed = Infinity;
  for (const xc of xs) {
    const r = xc.tubes ? { ...row, tubes: xc.tubes } : row;
    for (const y0 of ys) {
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
      const need = cfg.insideLength + p.vent.endGap + obstacle;
      leastNeed = Math.min(leastNeed, need);
      if (int.d < need - EPS) continue;
      const pl = finish(xc.x0, y0, r, obstacle);
      if (!best || pl.wallDist > best.wallDist + EPS) best = pl;
    }
  }
  if (best) return { placement: best };
  const hasDriverBehind = leastNeed > cfg.insideLength + p.vent.endGap + EPS;
  return {
    issue: `${where}: depth needs ≥ ${extD(leastNeed)}${hasDriverBehind ? ' (driver in the way)' : ''}`,
  };
}

const ARR_ORDER: Record<VentArrangement, number> = { single: 0, side: 0, stacked: 1 };

/**
 * Pick the best fitting placement. `intFor` gives the box for a configuration (its volume depends on the
 * vent's displacement) or null when that box breaks a dimension limit.
 * Preference: squarest shape → front → side by side → most free air to the walls.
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

/** Why no vent fits: the closest miss per location, for the squarest shape. */
export function ventIssues(configs: VentConfig[], p: Project, intFor: (cfg: VentConfig) => Dims | null): string[] {
  const out: string[] = [];
  for (const location of ['front', 'rear'] as VentLocation[]) {
    const cfgs = configs.filter((c) => c.rank === 0 && c.location === location);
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
  const row = rowOf({ arrangement, shape: { outerW, outerH } }, p.layout.gap);
  const edge = p.material.panel + p.vent.sideClearance;
  return {
    w: row.w, // a pair spreads to the side clearances; this is only its minimum width
    h: row.h,
    sideMin: edge,
    bottomMin: edge,
    // The gap is to the opening (inner edge); the row is laid out by its outer edge, so take the wall off.
    flangeGap: Math.max(0, p.vent.flangeGap - p.vent.wall),
  };
}

/** Front placements: the row to lay out the driver stack with. Undefined for rear vents. */
export const ventStackRow = (p: Project, pl: VentPlacement): StackRow | undefined =>
  pl.location === 'front' ? frontStackRow(p, pl.arrangement, pl.outerW, pl.outerH) : undefined;
