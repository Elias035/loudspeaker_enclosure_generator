import type {
  Dims,
  Material,
  PanelSide,
  Project,
  VentArrangement,
  VentFold,
  VentLocation,
  VentPick,
  VentPlacement,
  VentSection,
  VentSpec,
} from './types';
import { bodyDepthNear, bodyOutline, flangeOutline, outlineGap, rectGap, type Outline, type Rect } from './driver';
import { slotReserve, stackPositions } from './layout';
import { baffleOf, rectVentWall, roundVentWall } from './bounds';
import { rule } from './rules';
import { ventCounts, ventSizing, type VentSize } from './ventTuning';
import { pipeInner } from './pipes';
import { flareRadius, roundedEndsLength } from './ventEnds';
import { foldedLength, type Bend } from './ventFold';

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

export { ventCounts };

/**
 * Candidate shapes for one of `count` vents (each gets an equal share of the area), grouped by squareness:
 * index 0 is the squarest group.
 */
export function ventShapes(spec: VentSpec, m: Material, count: 1 | 2 = 1): VentShape[][] {
  const A = ventTotalArea(spec) / count;
  if (!(A > 0)) return [];
  const r2 = 2 * roundVentWall(m);
  const w2 = 2 * rectVentWall(m);
  const dia = 2 * Math.sqrt(A / Math.PI);
  const round: VentShape = { section: { kind: 'round', dia }, aspect: 1, outerW: dia + r2, outerH: dia + r2 };
  if (spec.shape !== 'rect') return [[round]];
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
  return rect;
}

/** Hydraulic diameter of the airway, 4 · area / perimeter (round: Ø). */
export const hydraulicDia = (section: VentSection): number =>
  section.kind === 'round' ? section.dia : (2 * section.w * section.h) / (section.w + section.h);

/** Ø of a round airway with the same area. The same for every shape of one vent. */
export const equalAreaDia = (section: VentSection): number =>
  section.kind === 'round' ? section.dia : Math.sqrt((4 * section.w * section.h) / Math.PI);

/**
 * How well the section carries air for its area: hydraulic Ø ÷ equal-area Ø (round 1, square 0.89, flatter lower).
 * A flatter airway has more wall per area, so more friction and an earlier onset of noise.
 */
export const sectionRatio = (section: VentSection): number => hydraulicDia(section) / equalAreaDia(section);

/**
 * Least free space in front of a tube's inner end, to a panel or a driver (hard limit): rule ventBackMin × the Ø of a
 * round vent with the same area. Measured from the lip when the inner end is rounded.
 */
export const ventEndGap = (section: VentSection, p: Pick<Project, 'rules'>): number => rule(p, 'ventBackMin') * equalAreaDia(section);

/** Thickness of the panel a vent at `location` is mounted in. */
const panelAt = (p: Project, location: VentLocation): number => (location === 'front' ? baffleOf(p.material) : p.material.panel);

/** Tube length inside the box: the physical length minus the panel it is mounted in. */
export function ventInsideLength(p: Project, location: VentLocation, length = p.vent.length): number {
  return Math.max(0, length - panelAt(p, location));
}

/**
 * A slot's cross-section in a box `intW` wide inside: the airway spans the whole width (the side panels are two of its
 * walls, the bottom or top panel a third), with a shelf of the rectangular vent wall as the fourth.
 */
export function slotShape(areaMm2: number, intW: number, wall: number): VentShape {
  const h = areaMm2 / intW;
  return { section: { kind: 'rect', w: intW, h }, aspect: Math.max(intW / h, h / intW), outerW: intW, outerH: h + wall };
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
export function ventSpecIssue(p: Project): string | null {
  return ventSizing(p).issues[0] ?? null;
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
  /** Panel used as one airway wall (rectangular only). A slot: its bottom or top panel (the side panels too). */
  against: Against;
  /**
   * A slot: its shape, end gap and displacement depend on the box width. Until `atWidth` sets them for a box, they are
   * lower bounds (no end gap, the airway without the shelf), so limits drawn from them never rule a box out.
   */
  slot?: true;
  count: 1 | 2;
  /** Preference group: larger (slower) vent sizes first, then fewer vents, then rounder shapes (0 = most preferred). */
  rank: number;
  /** The size on the tuning curve (or as set): total area, length, resonance, velocity. */
  size: VentSize;
  location: VentLocation;
  arrangement: VentArrangement;
  /** Physical tube length to build (incl. panel): the length on the curve (`size.length`) plus any for rounded ends. */
  length: number;
  /** A rounded end is beyond the computed range: the added length is approximate. */
  endsApprox?: true;
  /** Rounded ends: the flare radius at the panel face and at the inner end, mm. */
  flares?: { outer: number; inner: number };
  insideLength: number;
  /** Least free space at the inner end (automatic hard limit). */
  endGap: number;
  /**
   * Rounded ends: how far the opening at the mounting panel's face (`faceGrow`) and the inner lip (`lipGrow`) reach
   * beyond the tube's footprint, on each side that has a tube wall (none on a panel the tube uses as its wall). A
   * rectangular tube's inner end is rounded into its wall: no lip beyond the footprint.
   */
  faceGrow: number;
  lipGrow: number;
  displacementL: number;
  /**
   * Folded once (see `foldConfig`): `shape` is then the whole footprint (both legs), `length` the centreline,
   * `insideLength` the depth the fold takes and `endGap` 0 (its far end is closed; leg 2's opening keeps Vent back (min)
   * from the mounting panel).
   */
  fold?: VentFold;
  /** Folded: the same vent straight. */
  straight?: VentConfig;
}

/** Shape groups for one size: a pipe is that pipe (inner Ø, its own wall). */
function sizeShapes(p: Project, size: VentSize): VentShape[][] {
  if (size.pipe) {
    const dia = pipeInner(size.pipe);
    return [[{ section: { kind: 'round', dia }, aspect: 1, outerW: size.pipe.od, outerH: size.pipe.od }]];
  }
  return ventShapes({ ...p.vent, areaCm2: size.areaCm2 }, p.material, size.count);
}

/**
 * Every size × count × shape × location × arrangement the requirements allow, in preference order. `sizes`: the
 * sizes to build (default: what `ventSizing` allows). Each size is tried straight first, then folded once (its own
 * preference groups, after the straight ones): a vent is folded only when no straight vent of its size fits.
 */
export function ventConfigs(p: Project, sizes: VentSize[] = ventSizing(p).sizes): VentConfig[] {
  const out: VentConfig[] = [];
  let rank = 0;
  for (const size of sizes) {
    const straight = sizeShapes(p, size).map((group) => groupConfigs(p, size, group));
    const folded = straight.map((group) =>
      group.flatMap((c) => {
        if (!c.slot) return foldConfig(p, c) ?? [];
        // A slot's fold depends on its box width (`atWidth`): until then, lower bounds.
        return [{ ...foldConfig(p, c, true)!, insideLength: 0, displacementL: 0 }];
      }),
    );
    for (const group of [...straight, ...folded]) {
      if (group.length === 0) continue;
      for (const c of group) out.push({ ...c, rank });
      rank++;
    }
  }
  return out;
}

/** The straight configurations of one shape group of one size (rank to be set). */
function groupConfigs(p: Project, size: VentSize, group: VentShape[]): VentConfig[] {
  const out: VentConfig[] = [];
  const { count, length } = size;
  // Flared ends: the vent is built longer by as much as they take off its effective length (same per location).
  // A round tube flares outward at its inner end; a rectangular one has the edge of its wall rounded over, which
  // can't take more than the wall's thickness.
  const flare = flareRadius(p.vent);
  const ends = group.map((base) => {
    const wall = size.pipe ? size.pipe.wall : base.section.kind === 'round' ? roundVentWall(p.material) : rectVentWall(p.material);
    const cut = base.section.kind === 'rect';
    const inner = cut ? Math.min(flare, wall) : flare;
    return { wall, cut, inner, ...roundedEndsLength(base.section, flare, inner) };
  });
  for (const location of ventLocations(p.vent)) {
    const insideLength = ventInsideLength(p, location, length);
    for (const arrangement of ventArrangements(p.vent, location, count, p.symmetric)) {
      if (p.vent.shape === 'slot') {
        // A tube can't be shorter than the panel it goes through.
        if (length < panelAt(p, location) - EPS) continue;
        for (const against of ['bottom', 'top'] as const) {
          const shape = slotShape(size.areaCm2 * 100, Math.sqrt(size.areaCm2 * 100), 0);
          out.push({
            shape,
            against,
            slot: true,
            count,
            rank: 0,
            size,
            location,
            arrangement,
            length,
            insideLength,
            endGap: 0,
            faceGrow: 0,
            lipGrow: 0,
            displacementL: ventDisplacementL(shape, insideLength, count),
          });
        }
        continue;
      }
      group.forEach((base, gi) => {
        const built = length + ends[gi].added;
        // A tube can't be shorter than the panel it goes through.
        if (built < panelAt(p, location) - EPS) return;
        const inside = ventInsideLength(p, location, built);
        const { wall, cut } = ends[gi];
        // Against a panel the opening's rounded edge runs onto that panel's edge: it must fit in its thickness.
        const againstOk = flare <= p.material.panel + EPS;
        const variants: Against[] =
          base.section.kind === 'rect' && againstOk ? [null, ...againstOptions(arrangement, p.symmetric)] : [null];
        for (const against of variants) {
          const shape = againstShape(base, against, rectVentWall(p.material));
          out.push({
            shape,
            against,
            count,
            rank: 0,
            size,
            location,
            arrangement,
            length: built,
            ...(ends[gi].approximate ? { endsApprox: true as const } : {}),
            ...(flare > 0 ? { flares: { outer: flare, inner: ends[gi].inner } } : {}),
            insideLength: inside,
            endGap: ventEndGap(shape.section, p),
            faceGrow: Math.max(0, flare - wall),
            lipGrow: cut ? 0 : flare,
            displacementL: ventDisplacementL(shape, inside, count),
          });
        }
      });
    }
  }
  return out;
}

/** A 90° mitred bend of a round vent of inner Ø `dia`. */
const mitre = (dia: number): Bend => ({ kind: 'elbow', dia, angle: 90, radius: 0 });

/**
 * The configuration folded once: a U-turn back towards the panel it is mounted in (see `VentFold`). Leg 2 lies above
 * leg 1 (below, when leg 1 is against the top panel) and opens Vent back (min) from the mounting panel; both legs are
 * as deep, so the fold takes the least depth. A rectangular vent or slot turns around a divider (leg 1's wall) at
 * Turn gap (min), against an end wall as thick; a round one through two 90° mitred bends, leg 2 far enough from leg 1
 * for its flare. The turn counts for less than its centreline, so the centreline is built longer by `foldedLength`
 * (ventFold.ts): Fb stays the same. Null when leg 2 would be shorter than 0.75 w past its corner (then the opening
 * would change the turn; see docs/plans/FOLDED_VENT_PLAN.md §3.5), unless `keepShort` (a slot before its width is
 * known).
 */
function foldConfig(p: Project, cfg: VentConfig, keepShort = false): VentConfig | null {
  const s = cfg.shape.section;
  const { outerW, outerH } = cfg.shape;
  const open = cfg.endGap;
  const tp = panelAt(p, cfg.location);
  let bends: Bend[];
  // Centre-to-centre distance of the legs (the footprint grows by as much), corner points to the outside of the
  // fold's end, and the least length of leg 2 past its corner.
  let spacing: number;
  let beyond: number;
  let minLeg2: number;
  let rect: { gap: number; divider: number } | undefined;
  if (s.kind === 'round') {
    spacing = outerW + cfg.lipGrow;
    bends = [mitre(s.dia), mitre(s.dia)];
    beyond = outerW / 2;
    minLeg2 = Math.max(0.75 * s.dia, outerW / 2);
  } else {
    // The legs are stacked: the turn is in the vertical plane, so its width is the airway's height.
    const divider = rectVentWall(p.material);
    const w = s.h;
    const gap = rule(p, 'turnGapMin') * w;
    spacing = w + divider;
    bends = [{ kind: 'turn', width: w, gap, divider }];
    beyond = gap / 2 + divider;
    minLeg2 = Math.max(0.75 * w, gap / 2);
    rect = { gap, divider };
  }
  const turn = foldedLength(bends);
  const length = cfg.length + turn.added;
  // Centreline: the mounting panel, leg 1 to its corner, across, and leg 2 back to its opening.
  const corner = (length - tp - spacing + open) / 2;
  if (!keepShort && corner - open < minLeg2 - EPS) return null;
  const depth = corner + beyond;
  // Leg 1 takes the whole depth; leg 2 (its airway and far wall) only from its opening on. Round: the pipes' lengths.
  const displacementL =
    s.kind === 'round'
      ? ((Math.PI * outerW ** 2) / 4) * (2 * corner - open + spacing) * cfg.count / MM3_PER_L
      : (outerW * (outerH * depth + spacing * (depth - open)) * cfg.count) / MM3_PER_L;
  return {
    ...cfg,
    shape: { ...cfg.shape, outerH: outerH + spacing },
    length,
    insideLength: depth,
    endGap: 0,
    displacementL,
    straight: cfg,
    fold: {
      dir: cfg.against === 'top' ? 'down' : 'up',
      leg1H: outerH,
      spacing,
      corner,
      open,
      ...rect,
      added: turn.added,
      ...(turn.approximate ? { approximate: true as const } : {}),
    },
  };
}

/**
 * The configuration in a box `intW` wide inside: a slot spans that width (folded: then folded); anything else stays as
 * it is. Null for a folded slot too short to fold at this width.
 */
export function atWidth(p: Project, cfg: VentConfig, intW: number): VentConfig | null {
  if (!cfg.slot) return cfg;
  if (cfg.straight) return foldConfig(p, atWidth(p, cfg.straight, intW)!);
  const shape = slotShape(cfg.size.areaCm2 * 100, intW, rectVentWall(p.material));
  return { ...cfg, shape, endGap: ventEndGap(shape.section, p), displacementL: ventDisplacementL(shape, cfg.insideLength, cfg.count) };
}

/** Volume the configuration's tubes take in a box `intW` wide inside, litres. */
export const ventDisplacementAt = (p: Project, cfg: VentConfig, intW: number): number =>
  atWidth(p, cfg, intW)?.displacementL ?? cfg.displacementL;

/**
 * The box for a configuration whose volume depends on the vent: `solve(litres)` gives the box for a gross volume plus
 * the vent's displacement. A slot's displacement depends on the width, which may be the dimension solved: a few
 * rounds settle it (the shelf is a small part of the volume).
 */
export function boxWithVent(p: Project, cfg: VentConfig, grossL: number, solve: (litres: number) => Dims): Dims {
  let box = solve(grossL + cfg.displacementL);
  if (!cfg.slot) return box;
  for (let i = 0; i < 4; i++) box = solve(grossL + ventDisplacementAt(p, cfg, box.w));
  return box;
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

/** Where the vent goes among the spots that fit: Vent height and side (see `VentPick`). */
export type VentPos = Pick<VentPick, 'height' | 'side'>;

type Pt = { x: number; y: number };
const mean = (vs: number[]) => vs.reduce((a, b) => a + b, 0) / vs.length;

/** Vent height of tubes with these centres: box bottom (external) to their mean centre. */
export const ventHeight = (centres: Pt[], extH: number): number => extH - mean(centres.map((c) => c.y));

/**
 * Placement order of tubes with these centres, lower first (compare with `lexLess`). Vent height set: nearest it, then
 * nearest the centre line. Unset: the largest distance from a tube centre to the panel centre (centred looks tidiest).
 * Last the side: off the centre line, the preferred side (left unless `side` is right) before its mirror image.
 */
export function posKey(centres: Pt[], ext: { w: number; h: number }, pos: VentPos = {}): number[] {
  const off = mean(centres.map((c) => c.x)) - ext.w / 2;
  const side = Math.abs(off) < 1e-3 || (off < 0) === (pos.side !== 'right') ? 0 : 1;
  if (pos.height === undefined) return [Math.max(...centres.map((c) => Math.hypot(c.x - ext.w / 2, c.y - ext.h / 2))), side];
  const dx = Math.max(...centres.map((c) => Math.abs(c.x - ext.w / 2)));
  return [Math.abs(ventHeight(centres, ext.h) - pos.height), dx, side];
}

const centreOf = (r: Rect): Pt => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 });
const rectsKey = (rects: Rect[], ext: Dims, pos: VentPos) => posKey(rects.map(centreOf), ext, pos);

/**
 * The Vent heights a placed vent could take with its tubes anywhere between the bottom and top panels (where they
 * fit is the placement's business: it goes as near as it can).
 */
export function ventHeightRange(pl: VentPlacement, extH: number, t: number): { lo: number; hi: number } {
  const my = mean(pl.centres.map((c) => c.y));
  const top = Math.min(...pl.centres.map((c) => c.y - pl.outerH / 2));
  const bottom = Math.max(...pl.centres.map((c) => c.y + pl.outerH / 2));
  return { lo: t + bottom - my, hi: extH - t - my + top };
}

/**
 * Whether the tubes keep `sc` from the side, top and bottom panels. A tube using a panel as its wall sits flush against
 * that panel instead.
 */
function clearOfPanels(rects: Rect[], open: (PanelSide | null)[], ext: Dims, t: number, sc: number, slot = false): boolean {
  return rects.every((r, i) => {
    const gaps: Record<PanelSide, number> = { left: r.x0 - t, right: ext.w - t - r.x1, top: r.y0 - t, bottom: ext.h - t - r.y1 };
    return (Object.keys(gaps) as PanelSide[]).every((side) =>
      open[i] === side || (slot && (side === 'left' || side === 'right')) ? Math.abs(gaps[side]) < EPS : gaps[side] >= sc - EPS,
    );
  });
}

const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.y0 < b.y1 - EPS && b.y0 < a.y1 - EPS;

/**
 * A tube's footprint grown by `g` on every side except the panel it uses as its wall: the opening at the mounting
 * panel's face, or the lip at the inner end, of a rounded end (a flare can't turn into the panel).
 */
function grown(r: Rect, open: PanelSide | null, g: number): Rect {
  if (!(g > 0)) return r;
  return {
    x0: r.x0 - (open === 'left' ? 0 : g),
    y0: r.y0 - (open === 'top' ? 0 : g),
    x1: r.x1 + (open === 'right' ? 0 : g),
    y1: r.y1 + (open === 'bottom' ? 0 : g),
  };
}

/** The opening on the mounting panel stays on the panel: within its outer edges. */
const onPanel = (face: Rect, ext: Dims): boolean => face.x0 >= -EPS && face.y0 >= -EPS && face.x1 <= ext.w + EPS && face.y1 <= ext.h + EPS;

/** Two tubes of a pair keep the gap between them, at the panel face and at the inner lip alike. */
const pairGrow = (cfg: VentConfig): number => Math.max(cfg.faceGrow, cfg.lipGrow);

/** Most candidate spots kept per box before pairing them up (bounds the pair search). */
const MAX_SPOTS = 30;

/**
 * Front vents: anywhere on the baffle. Candidate spots are combinations of horizontal and vertical positions: the
 * centre line, beside each flange, between flanges, midway to the panels, and at the side clearance from (or flush
 * with) the panels. A spot is valid when the tube keeps the vent side clearance from the panels (or sits flush against
 * the panel it uses as a wall), keeps `vent.flangeGap` from every flange, and clears every driver body (grown by the
 * basket clearance) inside the box. Rounded ends: the opening on the baffle keeps the flange gap and stays on the
 * baffle, the inner lip keeps the side clearance and clears the driver bodies. Pairs: two valid spots of the
 * configuration's arrangement that keep the gap between them. Spots nearest the baffle centre first.
 */
function placeFront(
  p: Project,
  int: Dims,
  ext: Dims,
  cfg: VentConfig,
  finish: (rects: Rect[], obstacle: number) => VentPlacement,
  pos: VentPos,
): VentFit {
  const m = p.material;
  const t = m.panel;
  const tb = baffleOf(m);
  const c = p.clearances.basket;
  const gap = p.vent.flangeGap;
  const sc = p.clearances.ventSide ?? 0;
  const { outerW: ow, outerH: oh } = cfg.shape;
  const extD = (dInt: number) => fmt(dInt + tb + t);

  const needD = cfg.insideLength + cfg.endGap;
  if (int.d < needD - EPS) return { issue: `front vent: depth needs ≥ ${extD(needD)}` };
  if (ow > int.w + EPS) return { issue: `front vent: width needs ≥ ${fmt(ow + 2 * t)}` };
  if (oh > int.h + EPS) return { issue: `front vent: height needs ≥ ${fmt(oh + 2 * t)}` };

  const reserve = slotReserve({ slot: cfg.slot, location: 'front', open: [cfg.against === 'top' ? 'top' : 'bottom'], section: cfg.shape.section }, m);
  const drivers = stackPositions(p.drivers, p.layout, m, p.clearances, ext.w, ext.h, reserve).drivers.map((d) => {
    const flange = flangeOutline(d.driver);
    return { ...d, flange, rx: flange.w / 2, ry: flange.h / 2 };
  });

  const open = tubeOpen(cfg.against, cfg.count);
  /** A footprint `r` for tube `i`: inside the panels, its opening clear of the flanges, its lip clear of the bodies. */
  const valid = (r: Rect, i: number): boolean => {
    if (r.x0 < t - EPS || r.x1 > ext.w - t + EPS || r.y0 < t - EPS || r.y1 > ext.h - t + EPS) return false;
    const face = grown(r, open[i], cfg.faceGrow);
    const lip = grown(r, open[i], cfg.lipGrow);
    if (!onPanel(face, ext)) return false;
    for (const d of drivers) {
      if (outlineGap(d.flange, d.x, d.y, face) < gap - EPS) return false;
      if (bodyDepthNear(d.driver, d.x, d.y, lip, c - EPS) - tb > EPS) return false;
    }
    return true;
  };

  // Candidate centres. Symmetric: single tubes and stacked pairs on the centre line; side-by-side pairs mirrored.
  const centreOnly = p.symmetric && cfg.arrangement !== 'side';
  const xs = new Set<number>([ext.w / 2, t + ow / 2, ext.w - t - ow / 2, t + sc + ow / 2, ext.w - t - sc - ow / 2]);
  const ys = new Set<number>([ext.h / 2, t + oh / 2, ext.h - t - oh / 2, t + sc + oh / 2, ext.h - t - sc - oh / 2]);
  for (const d of drivers) {
    const xl = d.x - d.rx - gap - ow / 2;
    const xr = d.x + d.rx + gap + ow / 2;
    xs.add(xl).add(xr).add((t + d.x - d.rx) / 2).add((d.x + d.rx + ext.w - t) / 2);
    ys.add(d.y).add(d.y - d.ry - gap - oh / 2).add(d.y + d.ry + gap + oh / 2);
  }
  // Rounded ends: the opening (flange gap) and the lip (side clearance) reach beyond the footprint.
  for (const e of [cfg.faceGrow, cfg.lipGrow]) {
    if (!(e > 0)) continue;
    xs.add(t + sc + e + ow / 2).add(ext.w - t - sc - e - ow / 2);
    ys.add(t + sc + e + oh / 2).add(ext.h - t - sc - e - oh / 2);
    for (const d of drivers) {
      xs.add(d.x - d.rx - gap - e - ow / 2).add(d.x + d.rx + gap + e + ow / 2);
      ys.add(d.y - d.ry - gap - e - oh / 2).add(d.y + d.ry + gap + e + oh / 2);
    }
  }
  const byY = [...drivers].sort((a, b) => a.y - b.y);
  if (byY.length) {
    ys.add((t + byY[0].y - byY[0].ry) / 2);
    const last = byY[byY.length - 1];
    ys.add((last.y + last.ry + ext.h - t) / 2);
    for (let i = 1; i < byY.length; i++) ys.add((byY[i - 1].y + byY[i - 1].ry + byY[i].y - byY[i].ry) / 2);
  }

  // Vent height: the tube (a pair: both, its centre) at it, when nothing is in the way.
  if (pos.height !== undefined) {
    const yT = ext.h - pos.height;
    ys.add(yT);
    if (cfg.count === 2 && cfg.arrangement !== 'side') {
      const half = (oh + gap + 2 * pairGrow(cfg)) / 2;
      ys.add(yT - half).add(yT + half);
    }
  }

  if (centreOnly) {
    xs.clear();
    xs.add(ext.w / 2);
  }
  const rectAt = (x: number, y: number): Rect => ({ x0: x - ow / 2, y0: y - oh / 2, x1: x + ow / 2, y1: y + oh / 2 });
  // Tube i keeps the side clearance (its lip too), or sits flush against the panel it uses as a wall.
  const okFor = (i: number) => (r: Rect) => clearOfPanels([grown(r, open[i], cfg.lipGrow)], [open[i]], ext, t, sc, cfg.slot);
  // A pair keeps the gap between the tubes, their openings and their lips.
  const apart = (a: Rect, b: Rect) => {
    const g = pairGrow(cfg);
    const [ga, gb] = [grown(a, open[0], g), grown(b, open[1], g)];
    return !overlaps(ga, gb) && rectGap(ga, gb) >= gap - EPS;
  };

  const cands: Rect[] = [];
  for (const x of xs) for (const y of ys) cands.push(rectAt(x, y));
  // Spots for tube i, best first (a tube against a panel only takes spots flush with it). They depend only on the
  // panel the tube uses as its wall.
  const spotsBy = new Map<PanelSide | null, { r: Rect; key: number[] }[]>();
  const spotsFor = (i: number) => {
    let v = spotsBy.get(open[i]);
    if (!v) {
      // Most spots don't fit: only those that do are given a key and sorted.
      const ok = okFor(i);
      v = cands.filter((r) => valid(r, i) && ok(r)).map((r) => ({ r, key: rectsKey([r], ext, pos) }));
      v.sort((a, b) => (lexLess(a.key, b.key) ? -1 : lexLess(b.key, a.key) ? 1 : 0));
      spotsBy.set(open[i], v);
    }
    return v;
  };
  if (!cands.some((r) => valid(r, 0))) return { issue: 'front vent: no free spot on the baffle' };

  if (cfg.count === 1) {
    const s = spotsFor(0)[0];
    const what = cfg.slot ? `front slot: no room along the ${cfg.against} panel` : `front vent: no free spot against the ${cfg.against} panel`;
    return s ? { placement: finish([s.r], 0) } : { issue: what };
  }

  if (p.symmetric && cfg.arrangement === 'side') {
    // Mirrored pair: a left tube and its mirror image, which is valid too (the drivers are centred).
    let pair: Rect[] | null = null;
    for (const s of spotsFor(0)) {
      const a = s.r;
      if (a.x1 > ext.w / 2 + EPS) continue;
      const b = { x0: ext.w - a.x1, x1: ext.w - a.x0, y0: a.y0, y1: a.y1 };
      if (!okFor(1)(b) || !apart(a, b) || !valid(b, 1)) continue;
      pair = [a, b];
      break; // spots are sorted best first
    }
    return pair ? { placement: finish(pair, 0) } : { issue: 'front vents: no room for a mirrored pair on the baffle' };
  }

  // Best spots per tube.
  const as = spotsFor(0).slice(0, MAX_SPOTS);
  const bs = spotsFor(1).slice(0, MAX_SPOTS);
  const sameY = (a: Rect, b: Rect) => Math.abs(a.y0 - b.y0) < EPS;
  const sameX = (a: Rect, b: Rect) => Math.abs(a.x0 - b.x0) < EPS;
  let best: Rect[] | null = null;
  let bestKey: number[] | null = null;
  for (let i = 0; i < as.length; i++) {
    for (let j = 0; j < bs.length; j++) {
      const a = as[i].r;
      const b = bs[j].r;
      // Order: left tube first (side), upper tube first (stacked), else either way.
      if (cfg.arrangement === 'side' && !(sameY(a, b) && a.x0 < b.x0)) continue;
      if (cfg.arrangement === 'stacked' && !(sameX(a, b) && a.y0 < b.y0)) continue;
      if (cfg.arrangement === 'apart' && (sameX(a, b) || sameY(a, b) || a.y0 > b.y0)) continue;
      if (!apart(a, b)) continue;
      const key = rectsKey([a, b], ext, pos);
      if (!bestKey || lexLess(key, bestKey)) {
        best = [a, b];
        bestKey = key;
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

const TOO_LARGE: VentFit = { issue: 'vent larger than the box' };

/**
 * Try to place one configuration in a box with the given internal dimensions. `onlyFit`: the caller only needs to know
 * whether it fits (the search), so a vent larger than the box gives up before trying positions; its issue then doesn't
 * say what is needed.
 */
export function placeVent(p: Project, int: Dims, cfg0: VentConfig, onlyFit = false, pos: VentPos = {}): VentFit {
  const cfg = atWidth(p, cfg0, int.w);
  if (!cfg) return { issue: `${cfg0.location} slot: too short to fold` };
  // The search tries thousands of vents too large for the box: skip them before anything else is worked out.
  if (onlyFit && (cfg.shape.outerW > int.w + EPS || cfg.shape.outerH > int.h + EPS || int.d < cfg.insideLength + cfg.endGap - EPS)) {
    return TOO_LARGE;
  }
  const m = p.material;
  const t = m.panel;
  const c = p.clearances.basket;
  // Least space between a tube and the side, top and bottom panels (none on a panel the tube uses as its wall).
  const sc = p.clearances.ventSide ?? 0;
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
      sharpLength: cfg.size.length,
      ...(cfg.fold ? { fold: cfg.fold } : {}),
      ...(cfg.endsApprox ? { endsApprox: true as const } : {}),
      ...(cfg.flares ? { flares: cfg.flares } : {}),
      insideLength: cfg.insideLength,
      // Folded: leg 2 opens towards the mounting panel, clear of drivers (the footprint is).
      endClearance: cfg.fold ? cfg.fold.open : int.d - cfg.insideLength - obstacle,
      endFaces: obstacle > EPS && !cfg.fold ? 'driver' : 'panel',
      displacementL: cfg.displacementL,
      areaCm2: cfg.size.areaCm2,
      resonanceHz: cfg.size.resonanceHz,
      ...(cfg.size.velocity !== undefined ? { velocity: cfg.size.velocity } : {}),
      ...(cfg.size.pipe ? { pipe: cfg.size.pipe } : {}),
      ...(cfg.slot ? { slot: true as const } : {}),
    };
  };

  if (cfg.location === 'front') return placeFront(p, int, ext, cfg, finish, pos);

  // Rear panel: tubes run forward, towards the baffle and the drivers mounted in it. A pair's rounded ends (opening,
  // lip) keep the gap too.
  const g = pairGrow(cfg);
  const row = rowOf(cfg, gap + 2 * g);
  // Side clearance on the sides the tubes don't use as a wall (from the lip of a rounded inner end).
  const a = cfg.against;
  const lg = cfg.lipGrow;
  const scW = (a === 'sides' || cfg.slot ? 0 : a === 'left' || a === 'right' ? 1 : 2) * (sc + lg);
  const scH = (a === 'top' || a === 'bottom' ? 1 : 2) * (sc + lg);
  if (row.w > int.w - scW + EPS) return { issue: `${where}: width needs ≥ ${fmt(row.w + scW + 2 * t)}` };
  if (row.h > int.h - scH + EPS) return { issue: `${where}: height needs ≥ ${fmt(row.h + scH + 2 * t)}` };
  // Too long even with no driver behind it: no position can fit.
  const bareNeed = cfg.insideLength + cfg.endGap;
  if (onlyFit && int.d < bareNeed - EPS) return { issue: `${where}: depth needs ≥ ${extD(bareNeed)}` };

  const sp = stackPositions(p.drivers, p.layout, m, p.clearances, ext.w, ext.h);
  const bands = sp.drivers.map(({ driver, x, y }) => {
    const b = bodyOutline(driver);
    const rx = b.w / 2 + c;
    const ry = b.h / 2 + c;
    return { driver, x, y, rect: { x0: x - rx, y0: y - ry, x1: x + rx, y1: y + ry } };
  });

  const xl = t + sc + lg;
  const xr = ext.w - t - sc - lg - row.w;
  const yt = t + sc + lg;
  const yb = ext.h - t - sc - lg - row.h;
  const clampX = (x: number) => Math.min(xr, Math.max(xl, x));
  const clampY = (y: number) => Math.min(yb, Math.max(yt, y));

  // Horizontal candidates: centred; side-by-side pair spread with equal free air; beside the driver column.
  const xs: { x0: number; tubes?: { dx: number; dy: number }[] }[] = [{ x0: clampX(ext.w / 2 - row.w / 2) }];
  if (cfg.arrangement === 'side') {
    const free = (int.w - 2 * cfg.shape.outerW) / 3;
    if (free >= gap + 2 * g - EPS) {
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
    // Just clear of a basket (with a rounded inner end: its lip), so the tube passes only the drivers it must.
    ...bands.flatMap((b) => [clampY(b.rect.y1), clampY(b.rect.y0 - row.h)]),
    ...(lg > 0 ? bands.flatMap((b) => [clampY(b.rect.y1 + lg), clampY(b.rect.y0 - row.h - lg)]) : []),
  ]);
  const sorted = bands.map((b) => b.rect).sort((a, b) => a.y0 - b.y0);
  let cursor = t + sc;
  for (const r of sorted) {
    if (r.y0 - cursor >= row.h) ys.add(clampY((cursor + r.y0) / 2 - row.h / 2));
    cursor = Math.max(cursor, r.y1);
  }
  if (ext.h - t - sc - cursor >= row.h) ys.add(clampY((cursor + ext.h - t - sc) / 2 - row.h / 2));
  // Vent height: the row centred on it, when nothing is in the way.
  if (pos.height !== undefined) ys.add(clampY(ext.h - pos.height - row.h / 2));

  // A tube using a panel as its wall sits flush against that panel.
  let xsUse = xs;
  let ysUse: Iterable<number> = ys;
  if (cfg.against === 'left' || cfg.slot) xsUse = [{ x0: t }];
  if (cfg.against === 'right') xsUse = [{ x0: ext.w - t - row.w }];
  if (cfg.against === 'sides') xsUse = [{ x0: t, tubes: [{ dx: 0, dy: 0 }, { dx: int.w - cfg.shape.outerW, dy: 0 }] }];
  if (cfg.against === 'top') ysUse = [t];
  if (cfg.against === 'bottom') ysUse = [ext.h - t - row.h];

  let best: { pl: VentPlacement; key: number[] } | null = null;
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
      // A rounded inner end: its lip is what reaches the panels and the drivers; the opening stays on the back panel.
      const lips = rects.map((rc, i) => grown(rc, open[i], lg));
      if (!clearOfPanels(lips, open, ext, t, sc, cfg.slot)) continue;
      if (!rects.every((rc, i) => onPanel(grown(rc, open[i], cfg.faceGrow), ext))) continue;
      if (rects.length === 2) {
        const [ga, gb] = rects.map((rc, i) => grown(rc, open[i], g));
        if (overlaps(ga, gb) || rectGap(ga, gb) < gap - EPS) continue;
      }
      let obstacle = 0;
      // A tube must clear the driver's outline (grown by the basket clearance) where it reaches the tube.
      for (const b of bands) {
        for (const rc of lips) {
          obstacle = Math.max(obstacle, bodyDepthNear(b.driver, b.x, b.y, rc, c - EPS) - tb);
        }
      }
      const need = bareNeed + obstacle;
      leastNeed = Math.min(leastNeed, need);
      if (int.d < need - EPS) continue;
      // Every position that keeps Vent back (min) is as good for the free space: the placement order decides.
      const key = rectsKey(rects, ext, pos);
      if (!best || lexLess(key, best.key)) best = { pl: finish(rects, obstacle), key };
    }
  }
  if (best) return { placement: best.pl };
  if (leastNeed === Infinity) return { issue: `${where}: no position keeps the vent side clearance` };
  const hasDriverBehind = leastNeed > bareNeed + EPS;
  return {
    issue: `${where}: depth needs ≥ ${extD(leastNeed)}${hasDriverBehind ? ' (driver in the way)' : ''}`,
  };
}

/** A driver's flange on the baffle (external mm). */
type FlangeSpot = Pt & { o: Outline };

/** The flanges on a baffle `w` × `h` (external), without a slot's band (see `slotReserve`). */
const flangeSpots = (p: Project, w: number, h: number): FlangeSpot[] =>
  stackPositions(p.drivers, p.layout, p.material, p.clearances, w, h).drivers.map((d) => ({ x: d.x, y: d.y, o: flangeOutline(d.driver) }));

/**
 * Whether a flange leaves no room on the baffle for a front tube: not even the panel corner farthest from it is clear.
 * Moving a tube away from a driver, sideways or up and down, never brings it nearer, so then no spot is. Quick: rules
 * out most vents in a box little larger than its drivers before `placeFront` tries any spots.
 */
function flangeBlocks(p: Project, w: number, h: number, cfg: VentConfig, flanges: FlangeSpot[]): boolean {
  const t = p.material.panel;
  const gap = p.vent.flangeGap;
  if (!(gap >= 0)) return false;
  const { outerW, outerH } = cfg.shape;
  return flanges.some(({ x, y, o }) => {
    const dx = Math.max(0, Math.max(x, w - x) - t - outerW - Math.max(0, o.w / 2 - o.r));
    const dy = Math.max(0, Math.max(y, h - y) - t - outerH - Math.max(0, o.h / 2 - o.r));
    return Math.hypot(dx, dy) - o.r < gap - 2 * EPS;
  });
}

const ARR_ORDER: Record<VentArrangement, number> = { single: 0, side: 0, stacked: 1, apart: 2 };

/** Identifies a configuration: size, count, location, arrangement, panel wall and cross-section. */
export function ventKey(cfg: VentConfig): string {
  const s = cfg.shape.section;
  const sec = cfg.slot
    ? 'slot'
    : s.kind === 'round'
      ? cfg.size.pipe
        ? `pipe ${cfg.size.pipe.od}`
        : 'round'
      : `rect ${cfg.shape.aspect} ${s.w >= s.h ? 'wide' : 'tall'}`;
  return [cfg.size.areaCm2.toFixed(3), cfg.count, cfg.location, cfg.arrangement, cfg.against ?? '-', sec, ...(cfg.fold ? ['folded'] : [])].join('|');
}

export interface VentChoice {
  cfg: VentConfig;
  int: Dims;
  placement: VentPlacement;
}

/**
 * The best fitting placement of each preference group, most preferred group first. Within a group:
 * front → side by side → stacked → apart → placement order (`posKey`).
 */
function* groupBests(
  configs: VentConfig[],
  p: Project,
  intFor: (cfg: VentConfig) => Dims | null,
  pos: VentPos,
): Generator<VentChoice> {
  const t = p.material.panel;
  // The flanges for the last box size: most configurations share it.
  let flanges: FlangeSpot[] = [];
  let fw = NaN;
  let fh = NaN;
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
      if (!int) continue;
      const ext = { w: int.w + 2 * t, h: int.h + 2 * t };
      if (cfg.location === 'front' && !cfg.slot) {
        if (ext.w !== fw || ext.h !== fh) {
          flanges = flangeSpots(p, ext.w, ext.h);
          fw = ext.w;
          fh = ext.h;
        }
        if (flangeBlocks(p, ext.w, ext.h, cfg, flanges)) continue;
      }
      const { placement } = placeVent(p, int, cfg, true, pos);
      if (!placement) continue;
      const key = [...head, ...posKey(placement.centres, ext, pos)];
      if (!best || lexLess(key, best.key)) best = { cfg, int, placement, key };
    }
    if (best) yield best;
  }
}

/**
 * Pick the best fitting placement. `intFor` gives the box for a configuration (its volume depends on the
 * vent's displacement) or null when that box breaks a dimension limit. `pos`: where the vent goes among the spots
 * that fit (it never changes what fits).
 * Preference: larger size → fewer vents → roundest shape → (within a group) see `groupBests`.
 */
export function chooseVent(
  configs: VentConfig[],
  p: Project,
  intFor: (cfg: VentConfig) => Dims | null,
  pos: VentPos = {},
): VentChoice | null {
  for (const b of groupBests(configs, p, intFor, pos)) return b;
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
 * A folded vent's leg 1 as a straight placement (its tube and the opening, at its own centres), and how far leg 2's
 * airway is from leg 1's, in y (external mm, + = down). Leg 2 takes the rest of the footprint: `fold.spacing` high.
 */
export function foldedLeg1(pl: VentPlacement): { leg1: VentPlacement; dy: number } {
  const f = pl.fold!;
  const s = f.dir === 'up' ? -1 : 1;
  const shift = (-s * (pl.outerH - f.leg1H)) / 2;
  const { fold: _fold, ...rest } = pl;
  return { leg1: { ...rest, outerH: f.leg1H, centres: pl.centres.map((c) => ({ x: c.x, y: c.y + shift })) }, dy: s * f.spacing };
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
