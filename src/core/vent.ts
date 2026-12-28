import type {
  BendKind,
  Dims,
  Driver,
  FoldAngle,
  FoldDir,
  Material,
  PanelSide,
  PipeBend,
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
import { slotReserve, stackPositions, type BaffleReserve } from './layout';
import { baffleOf, rectVentWall } from './bounds';
import { rule } from './rules';
import { ventCounts, ventSizing, type VentSize } from './ventTuning';
import { arcSaving, bendKinds, pipeInner, socketVolume } from './pipes';
import { flareRadius, roundedEndsLength } from './ventEnds';
import { foldedLength, type Bend } from './ventFold';
import { boxesOverlap, boxGap, foldLegs, solidParts, type Box3 } from './ventLegs';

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
 * Candidate shapes for one of `count` rectangular vents (each gets an equal share of the area), grouped by squareness:
 * index 0 is the squarest group. (A slot's stand-in too, see `atWidth`.)
 */
export function ventShapes(spec: VentSpec, m: Material, count: 1 | 2 = 1): VentShape[][] {
  const A = ventTotalArea(spec) / count;
  if (!(A > 0)) return [];
  const w2 = 2 * rectVentWall(m);
  const maxA = spec.shape === 'slot' ? 1 : Math.max(1, spec.maxAspect);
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
  /** Preference group: least bend first, then larger (slower) sizes, fewer vents, rounder shapes (0 = most preferred). */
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
  /** Least inside depth it takes, free space at the inner end included. */
  minDepth: number;
  /**
   * Folded once (see `foldConfig`): `shape` is still the opening's (leg 1's), `length` the centre line's,
   * `insideLength` the least depth the fold takes and `endGap` the free space in front of leg 2's opening.
   */
  fold?: FoldSpec;
  /** Folded: the same vent straight. */
  straight?: VentConfig;
}

/** How a configuration folds: what doesn't depend on the box. */
export interface FoldSpec {
  angle: 90 | 180;
  /** The turn is up / down (v) or sideways (h). */
  axis: 'v' | 'h';
  /** Centre line inside the box: from the mounting panel's inner face to the inner opening. */
  run: number;
  /** Least length of leg 2 past its corner point. */
  minLeg2: number;
  /** From the corner points' depth to the near (90°) and far outside of the fold's end. */
  before: number;
  after: number;
  /** Least depth of the corner point. */
  minCorner: number;
  /** Round: the pipe bend it turns through. */
  bend?: PipeBend & { kind: BendKind };
  /** 180°: centre-to-centre distance of the legs; rectangular: the turn gap and the divider. */
  spacing: number;
  gap?: number;
  divider?: number;
  /**
   * 90°, slot: leg 2 runs along the opposite panel, which is its outer wall ('panel'), or stands free with its own wall
   * at its least length ('own'). Either way the slot's volume doesn't depend on the depth.
   */
  end?: 'panel' | 'own';
  added: number;
  approximate?: true;
}

/** Shape groups for one size: a round vent is its standard pipe (inner Ø, its own wall). */
function sizeShapes(p: Project, size: VentSize): VentShape[][] {
  if (size.pipe) {
    const dia = pipeInner(size.pipe);
    return [[{ section: { kind: 'round', dia }, aspect: 1, outerW: size.pipe.od, outerH: size.pipe.od }]];
  }
  return ventShapes({ ...p.vent, areaCm2: size.areaCm2 }, p.material, size.count);
}

/**
 * Every bend × size × count × shape × location × arrangement the requirements allow, in preference order: the vents
 * that need the least bending first (straight, then one 90° bend, then a U-turn), each from the largest size down. A
 * folded pipe: its long bend before its short one at the same size (a size smaller would cost more than the bend saves).
 * `sizes`: the sizes to build (default: what `ventSizing` allows).
 */
export function ventConfigs(p: Project, sizes: VentSize[] = ventSizing(p).sizes): VentConfig[] {
  const straight = sizes.flatMap((size) => sizeShapes(p, size).map((group) => groupConfigs(p, size, group)));
  const folded = (angle: 90 | 180) =>
    straight.flatMap((group) => {
      const pipe = group[0]?.size.pipe;
      return (pipe ? bendKinds(pipe) : [undefined]).map((kind) => group.flatMap((c) => foldConfigs(p, c, angle, kind)));
    });
  return [...straight, ...folded(90), ...folded(180)]
    .filter((group) => group.length > 0)
    .flatMap((group, rank) => group.map((c) => ({ ...c, rank })));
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
    const wall = size.pipe ? size.pipe.wall : rectVentWall(p.material);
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
            minDepth: insideLength,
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
            minDepth: inside + ventEndGap(shape.section, p),
          });
        }
      });
    }
  }
  return out;
}

/** The ways a straight configuration can be folded once at this angle (round: with this kind of pipe bend). */
function foldConfigs(p: Project, cfg: VentConfig, angle: 90 | 180, kind?: BendKind): VentConfig[] {
  if (cfg.slot) {
    // A slot's fold depends on its box width (`atWidth`): until then, lower bounds.
    const ends = angle === 90 ? (['panel', 'own'] as const) : [undefined];
    return ends.map((end) => ({ ...foldConfig(p, cfg, angle, 'v', end, true)!, insideLength: 0, minDepth: 0, displacementL: 0 }));
  }
  return (['v', 'h'] as const).flatMap((axis) => (kind ? pipeFold(p, cfg, angle, axis, kind) : foldConfig(p, cfg, angle, axis)) ?? []);
}

/**
 * A rectangular vent or slot folded once, turning up / down or sideways (`axis`), or null when it can't be (round vents:
 * `pipeFold`). The turn counts for
 * less than its centre line, so the centre line is built longer by `foldedLength` (ventFold.ts): Fb stays the same.
 * Its shape: `VentFold` and ventLegs.ts. Where the corner goes depends on the box (`foldFitter`), but never the volume:
 * the legs of a tube have the same outside, and the centre line's length is fixed.
 * - 90°: a sharp corner. A tube uses a panel as its wall only when leg 2 runs along that panel too.
 * - U-turn: around a divider (leg 1's wall) at Turn gap (min), against an end wall as thick. Both legs are as deep.
 * Leg 2 is at least 0.75 w long past its corner (shorter, the opening would change the turn; see
 * docs/FOLDED_VENT_CALCULATIONS.md §4.3) and opens clear of leg 1. `anyLength` skips that check (a slot before its width
 * is known).
 */
function foldConfig(p: Project, cfg: VentConfig, angle: 90 | 180, axis: 'v' | 'h', end?: 'panel' | 'own', anyLength = false): VentConfig | null {
  const s = cfg.shape.section;
  if (s.kind !== 'rect') return null;
  const { outerW, outerH } = cfg.shape;
  const vertical = axis === 'v';
  // Symmetric: off the centre line only as a mirrored pair.
  if (!vertical && p.symmetric && cfg.arrangement !== 'side') return null;
  const alongAxis = cfg.against !== null && (cfg.against === 'top' || cfg.against === 'bottom') === vertical;
  if (angle === 90 && alongAxis && !cfg.slot) return null;
  const tp = panelAt(p, cfg.location);
  const wall = rectVentWall(p.material);
  // The airway's side in the plane of the turn, and the outside there.
  const w = vertical ? s.h : s.w;
  const outA = vertical ? outerH : outerW;
  const gap = rule(p, 'turnGapMin') * w;

  const turn = foldedLength([angle === 90 ? { kind: 'corner', width: w } : { kind: 'turn', width: w, gap, divider: wall }]);
  const length = cfg.length + turn.added;
  const run = length - tp;

  let spec: Omit<FoldSpec, 'angle' | 'axis' | 'run' | 'added'>;
  let insideLength: number;
  let displacementL: number;
  if (angle === 90) {
    const half = cfg.slot ? w / 2 + wall : outA / 2;
    const after = end === 'panel' ? w / 2 : half;
    const minLeg2 = Math.max(0.75 * w, half);
    // Leg 2 clear of the mounting panel, and the corner far enough from the outer opening.
    const minCorner = Math.max(half + (cfg.slot ? 0 : (p.clearances.ventSide ?? 0)), 0.75 * w - tp);
    if (!anyLength && run - minLeg2 < minCorner - EPS) return null;
    const corner = end === 'own' ? run - minLeg2 : minCorner;
    insideLength = corner + after;
    spec = { minLeg2, before: half, after, minCorner: corner, spacing: 0, ...(end ? { end } : {}) };
    if (!cfg.slot) displacementL = ventDisplacementL(cfg.shape, run, cfg.count);
    // Leg 1's shelf, then leg 2 above it: against the opposite panel, or with two walls of its own.
    else if (end === 'panel') displacementL = (outerW * outerH * (run - wall)) / MM3_PER_L;
    else displacementL = (outerW * (outerH * (corner + half) + 2 * half * (w / 2 + minLeg2 - outerH))) / MM3_PER_L;
  } else {
    const spacing = w + wall;
    const after = gap / 2 + wall;
    const minLeg2 = Math.max(0.75 * w, gap / 2);
    // Centre line: leg 1 to its corner, across, and leg 2 back to Vent back (min) from the panel: corner − open = leg 2.
    const corner = (run - spacing + cfg.endGap) / 2;
    if (!anyLength && corner - cfg.endGap < minLeg2 - EPS) return null;
    insideLength = corner + after;
    spec = { minLeg2, before: 0, after, minCorner: corner, spacing, gap, divider: wall };
    // Leg 1 takes the whole depth; leg 2 (its airway and far wall) only from its opening on.
    displacementL = ((vertical ? outerW : outerH) * (outA * insideLength + spacing * (insideLength - cfg.endGap)) * cfg.count) / MM3_PER_L;
  }
  return {
    ...cfg,
    length,
    insideLength,
    minDepth: insideLength,
    displacementL,
    straight: cfg,
    fold: { angle, axis, run, ...spec, added: turn.added, ...(turn.approximate ? { approximate: true as const } : {}) },
  };
}

/**
 * A round vent folded once through its pipe's 90° bend of this kind (a U-turn: two), or null when it can't be. Lengths,
 * corner points and depths as in `foldConfig`.
 * - Leg 1 is a pipe pushed into the bend's socket, which stays inside the box. Leg 2 is a pipe in the bend's other socket
 *   (long), or its plain end, cut or with a pipe on it (short); at least 0.75 Ø long past its corner and clear of leg 1.
 * - Two long bends meet with the mouths of their sockets, on a piece of pipe in both; of two short ones, the first's
 *   plain end is in the second's socket.
 * The volume counts a socket on leg 2 also when a short bend's plain end is enough (at most 0.2 L less on Ø110), so it
 * doesn't depend on where the corner is.
 */
function pipeFold(p: Project, cfg: VentConfig, angle: 90 | 180, axis: 'v' | 'h', kind: BendKind): VentConfig | null {
  const pipe = cfg.size.pipe!;
  const b = pipe[kind]!;
  if (axis === 'h' && p.symmetric && cfg.arrangement !== 'side') return null;
  const tp = panelAt(p, cfg.location);
  const dia = pipeInner(pipe);
  const half = pipe.od / 2;
  const lip = cfg.lipGrow;
  const n = angle === 90 ? 1 : 2;
  const elbow: Bend = { kind: 'elbow', dia, angle: 90, radius: b.z };
  const turn = foldedLength(Array<Bend>(n).fill(elbow));
  const length = cfg.length + turn.added;
  const run = length - tp;
  // From each corner point: leg 1's socket clears the mounting panel; leg 2 has at least the bend's end.
  const toSocket = b.z + b.socketDepth;
  const least2 = Math.max(b.plain === undefined ? toSocket : b.z, 0.75 * dia);
  // Beyond the corner points: the sockets across, or (90°) leg 2's flare, which `foldFitter` adds.
  const after = Math.max(b.socketDia / 2 - (angle === 90 ? lip : 0), half);

  let spec: Pick<FoldSpec, 'minLeg2' | 'minCorner' | 'spacing'>;
  let insideLength: number;
  if (angle === 90) {
    const minLeg2 = Math.max(least2, b.socketDia / 2 + lip);
    const minCorner = Math.max(toSocket, half + lip + (p.clearances.ventSide ?? 0));
    if (run - minLeg2 < minCorner - EPS) return null;
    insideLength = minCorner + after + lip;
    spec = { minLeg2, minCorner, spacing: 0 };
  } else {
    const spacing = Math.max(b.plain === undefined ? 2 * toSocket : b.z + b.plain, b.socketDia, lip > 0 ? half + b.socketDia / 2 + lip : 0);
    const corner = (run - spacing + cfg.endGap) / 2;
    if (corner < toSocket - EPS || corner - cfg.endGap < least2 - EPS) return null;
    insideLength = corner + after;
    spec = { minLeg2: least2, minCorner: corner, spacing };
  }
  const sockets = b.plain === undefined ? 2 * n : n + 1;
  const displacementL =
    ventDisplacementL(cfg.shape, run - n * arcSaving(b), cfg.count) + (sockets * socketVolume(pipe, b) * cfg.count) / MM3_PER_L;
  return {
    ...cfg,
    length,
    insideLength,
    minDepth: insideLength,
    displacementL,
    straight: cfg,
    fold: { angle, axis, run, before: half, after, ...spec, bend: { ...b, kind }, added: turn.added, ...(turn.approximate ? { approximate: true as const } : {}) },
  };
}

/**
 * The configuration in a box `intW` wide inside: a slot spans that width (folded: then folded); anything else stays as
 * it is. Null for a folded slot too short to fold at this width.
 */
export function atWidth(p: Project, cfg: VentConfig, intW: number): VentConfig | null {
  if (!cfg.slot) return cfg;
  if (cfg.straight) return foldConfig(p, atWidth(p, cfg.straight, intW)!, cfg.fold!.angle, 'v', cfg.fold!.end);
  const shape = slotShape(cfg.size.areaCm2 * 100, intW, rectVentWall(p.material));
  const endGap = ventEndGap(shape.section, p);
  return { ...cfg, shape, endGap, minDepth: cfg.insideLength + endGap, displacementL: ventDisplacementL(shape, cfg.insideLength, cfg.count) };
}

/**
 * Whether the configuration can't fit a box of these internal dimensions wherever it goes and however its corner lies:
 * plain arithmetic, no positions tried. (A slot: after `atWidth`.)
 */
export function tooLarge(cfg: VentConfig, int: Dims): boolean {
  const { outerW, outerH, section: s } = cfg.shape;
  if (outerW > int.w + EPS || outerH > int.h + EPS || int.d < cfg.minDepth - EPS) return true;
  const f = cfg.fold;
  if (!f) return false;
  const vertical = f.axis === 'v';
  const room = vertical ? int.h : int.w;
  const outA = vertical ? outerH : outerW;
  if (f.angle === 180) return outA + f.spacing > room + EPS;
  // 90°: the deeper the corner, the shorter leg 2. From leg 1's near side to the free space at leg 2's end.
  const leg2 = Math.max(f.minLeg2, f.run - (int.d - f.after));
  const toCentre = cfg.slot && s.kind === 'rect' ? s.h / 2 : outA / 2;
  return toCentre + leg2 + cfg.endGap > room + EPS;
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

/** How far a pipe bend's sockets reach beyond the pipe's outside. */
const socketGrow = (cfg: VentConfig): number => (cfg.fold?.bend ? (cfg.fold.bend.socketDia - cfg.shape.outerW) / 2 : 0);

/** Two tubes of a pair keep the gap between them, at the panel face, at the inner lip and at the bends' sockets alike. */
const pairGrow = (cfg: VentConfig): number => Math.max(cfg.faceGrow, cfg.lipGrow, socketGrow(cfg));

type Placed = { driver: Driver; x: number; y: number };

/** The ways the tubes of a folded configuration may turn, preferred first: one direction per tube. */
function foldDirs(p: Project, cfg: VentConfig): FoldDir[][] {
  const [a, b]: FoldDir[] = cfg.fold!.axis === 'v' ? ['up', 'down'] : ['left', 'right'];
  // Away from the panel the tube uses as its wall.
  const away: Partial<Record<Exclude<Against, null>, FoldDir[]>> =
    cfg.fold!.axis === 'v' ? { bottom: ['up'], top: ['down'] } : { left: ['right'], right: ['left'], sides: ['right', 'left'] };
  const forced = cfg.against ? away[cfg.against] : undefined;
  if (forced) return [cfg.count === 2 && forced.length === 1 ? [forced[0], forced[0]] : forced];
  if (cfg.count === 1) return [[a], [b]];
  const same = [[a, a], [b, b]];
  const mirrored = [[a, b], [b, a]];
  if (p.symmetric && cfg.arrangement === 'side') return cfg.fold!.axis === 'v' ? same : mirrored;
  return [...same, ...mirrored];
}

/** How far leg 2 and the free space at its end reach from the opening's centre along the fold's axis, at least. */
function leastReach(cfg: VentConfig, int: Dims, sc: number): number {
  const f = cfg.fold!;
  const vertical = f.axis === 'v';
  return f.angle === 90
    ? Math.max(f.minLeg2, f.run - (int.d - f.after - cfg.lipGrow - sc)) + cfg.endGap
    : (vertical ? cfg.shape.outerH : cfg.shape.outerW) / 2 + f.spacing + cfg.lipGrow + sc;
}

/** A front vent's 90° bend with its corner as deep as the box allows: the depth of leg 2's near side (not its lip's). */
const leg2Depth = ({ fold: f, lipGrow: lip }: VentConfig, int: Dims, sc: number): number =>
  Math.min(f!.run - f!.minLeg2, int.d - f!.after - lip - sc) - f!.before;

/** A tube at `c` turning in direction `d` turns towards the middle of the box (in the middle: up, or left). */
const towardsMiddle = (d: FoldDir, c: Pt, ext: Dims): boolean => {
  const [v, mid] = d === 'up' || d === 'down' ? [c.y, ext.h / 2] : [c.x, ext.w / 2];
  return (d === 'up' || d === 'left') === v >= mid - EPS;
};

/** A folded vent placed: its fold in this box, and the free space in front of its inner opening(s). */
interface FoldFit {
  fold: VentFold;
  /** Worked out only for the vent that is built. */
  space: () => { clearance: number; faces: 'panel' | 'driver' };
}

/**
 * Fits the folded configuration's legs in a box: `fit(rects, dirs)` for tubes whose openings are at `rects`, or null
 * when they don't fit. Each leg is checked as a box of its own (ventLegs.ts), so leg 2 may lie behind a driver, and only
 * the opening takes room on the mounting panel (that check is the caller's). Every leg keeps Vent side (min) from the
 * side, top and bottom panels (and a 90° bend's leg 2 from the panels it runs along) and the basket clearance from the
 * driver bodies; the space in front of the inner opening is free of both; a pair's tubes keep the vent gap.
 * The corner's depth: 90° as deep as the opposite panel and the drivers allow, which makes leg 2 shortest; U-turn the
 * least, with leg 2's opening Vent back (min) from the mounting panel or from a driver in front of it.
 */
function foldFitter(p: Project, int: Dims, ext: Dims, cfg: VentConfig, drivers: Placed[]) {
  const f = cfg.fold!;
  const front = cfg.location === 'front';
  const t = p.material.panel;
  const tb = baffleOf(p.material);
  const c = p.clearances.basket;
  const sc = cfg.slot ? 0 : (p.clearances.ventSide ?? 0);
  const lip = cfg.lipGrow;
  const open = tubeOpen(cfg.against, cfg.count);

  /** How far behind the baffle a driver body reaches into this outline. */
  const reach = (b: Rect): number => drivers.reduce((o, d) => Math.max(o, bodyDepthNear(d.driver, d.x, d.y, b, c - EPS) - tb), 0);
  /** Depths are from the mounting panel: a front vent's box must start behind the bodies, a rear one's end before them. */
  const clear = (b: Box3): boolean => {
    const o = reach(b);
    return o <= EPS || (front ? o <= b.z0 + EPS : o <= int.d - b.z1 + EPS);
  };
  const inside = (b: Box3, i: number, gap: number): boolean => {
    const least = (side: PanelSide) => (open[i] === side || (cfg.slot && (side === 'left' || side === 'right')) ? 0 : gap) - EPS;
    return (
      b.x0 - t >= least('left') && ext.w - t - b.x1 >= least('right') && b.y0 - t >= least('top') && ext.h - t - b.y1 >= least('bottom') &&
      b.z0 >= -EPS && b.z1 <= int.d + EPS
    );
  };
  const solid = solidParts;

  const least = leastReach(cfg, int, sc);
  /**
   * Quick: whether a tube at `c` can turn in direction `d`: leg 2 ends before the panel it runs towards, and a single
   * vent with a 90° bend turns towards the middle of the box. (Slots: `tooLarge` has seen to it.)
   */
  const room = (c: Pt, d: FoldDir): boolean => {
    if (cfg.slot) return true;
    const [v, size] = f.axis === 'v' ? [c.y, ext.h] : [c.x, ext.w];
    if ((d === 'up' || d === 'left' ? v - t : size - t - v) < least - EPS) return false;
    return f.angle !== 90 || cfg.count !== 1 || towardsMiddle(d, c, ext);
  };
  // A front vent's 90° corner is as deep as the box allows wherever the opening is: leg 2's near side is at `near`, and
  // quick to check against the bodies that reach that far.
  const near = front && f.angle === 90 && !f.end ? leg2Depth(cfg, int, sc) : null;
  const deep = near === null ? [] : drivers.filter((d) => d.driver.mountDepth - tb > near + EPS);
  const blocked = (r: Rect, d: FoldDir): boolean => {
    if (deep.length === 0) return false;
    const m = centreOf(r);
    const far = least;
    const b = { ...r };
    if (d === 'up') [b.y0, b.y1] = [m.y - far, m.y];
    else if (d === 'down') [b.y0, b.y1] = [m.y, m.y + far];
    else if (d === 'left') [b.x0, b.x1] = [m.x - far, m.x];
    else [b.x0, b.x1] = [m.x, m.x + far];
    return deep.some((o) => bodyDepthNear(o.driver, o.x, o.y, b, c - EPS) - tb > near! + EPS);
  };

  /** Quick: false when a tube at `r` surely can't turn in direction `d`. */
  const may = (r: Rect, d: FoldDir): boolean => room(centreOf(r), d) && !blocked(r, d);

  const fit = (rects: Rect[], dirs: FoldDir[], i0 = 0): FoldFit | null => {
    if (!rects.every((r, i) => may(r, dirs[i]))) return null;
    const at = (corner: number, leg2: number): VentFold => ({
      angle: f.angle,
      dirs,
      corner,
      leg2,
      before: f.before,
      after: f.after,
      ...(f.angle === 180 ? { spacing: f.spacing } : {}),
      ...(f.gap !== undefined ? { gap: f.gap, divider: f.divider } : {}),
      ...(f.bend ? { bend: f.bend } : {}),
      added: f.added,
      ...(f.approximate ? { approximate: true as const } : {}),
    });
    const legs = (v: VentFold, free = cfg.endGap) => rects.map((r, i) => foldLegs(r, open[i0 + i], cfg.shape.section, v, dirs[i], lip, free));

    let fold: VentFold;
    if (f.angle === 90) {
      const maxCorner = f.run - f.minLeg2;
      let corner = Math.min(maxCorner, int.d - f.after - (cfg.slot ? 0 : lip + sc));
      if (f.end === 'panel') {
        corner = int.d - f.after;
        if (corner > maxCorner + EPS) return null;
      } else if (f.end === 'own') corner = maxCorner;
      if (corner < f.minCorner - EPS) return null;
      // Rear vents run towards the drivers: draw the corner back until the legs clear them. That lengthens leg 2, which
      // can only meet more of them, so this ends at the deepest corner that is clear.
      if (!front && !f.end) {
        for (let k = 0; k < 20; k++) {
          const back = Math.max(...legs(at(corner, f.run - corner)).flatMap((l) => [...solid(l), l.free].map((b) => reach(b) + b.z1)));
          if (back <= int.d + EPS) break;
          corner -= back - int.d;
          if (corner < f.minCorner - EPS) return null;
        }
      }
      fold = at(corner, f.run - corner);
    } else {
      const uTurn = (opening: number) => {
        const corner = (f.run - f.spacing + opening) / 2;
        return at(corner, corner - opening);
      };
      fold = uTurn(cfg.endGap);
      if (front) {
        // A driver in front of leg 2: its opening keeps the free space from the driver instead.
        const o = Math.max(...legs(fold).map((l) => reach(l.free)));
        if (o > EPS) fold = uTurn(cfg.endGap + o);
      }
      if (fold.leg2 < f.minLeg2 - EPS) return null;
    }

    const ls = legs(fold);
    for (let i = 0; i < ls.length; i++) {
      if (!solid(ls[i]).every((b) => inside(b, i0 + i, sc)) || !inside(ls[i].free, i0 + i, 0)) return null;
      // (`near` set: `blocked` has checked leg 2, all but its lip and a pipe bend's arc and sockets, and the caller leg 1.)
      if ((near === null || lip > 0 || f.bend) && !(solid(ls[i]).every(clear) && clear(ls[i].free))) return null;
    }
    if (ls.length === 2) {
      const [a, b] = ls;
      if (solid(a).some((x) => solid(b).some((y) => boxGap(x, y) < p.vent.flangeGap - EPS || boxesOverlap(x, y)))) return null;
      if (solid(a).some((x) => boxesOverlap(x, b.free)) || solid(b).some((x) => boxesOverlap(x, a.free))) return null;
    }

    /** The free space there is: to the panel leg 2 faces, or to a driver before it. */
    const space = (): { clearance: number; faces: 'panel' | 'driver' } => {
      if (f.angle === 180) return { clearance: cfg.endGap, faces: fold.corner - fold.leg2 > cfg.endGap + EPS ? 'driver' : 'panel' };
      const toPanel = ls.map(({ free: b }, i) => {
        const d = dirs[i];
        return cfg.endGap + (d === 'up' ? b.y0 - t : d === 'down' ? ext.h - t - b.y1 : d === 'left' ? b.x0 - t : ext.w - t - b.x1);
      });
      const ok = (free: number) => legs(fold, free).every((l) => clear(l.free));
      let [lo, hi] = [cfg.endGap, Math.min(...toPanel)];
      if (ok(hi)) return { clearance: hi, faces: 'panel' };
      while (hi - lo > 0.01) {
        const mid = (lo + hi) / 2;
        if (ok(mid)) lo = mid;
        else hi = mid;
      }
      return { clearance: lo, faces: 'driver' };
    };
    return { fold, space };
  };
  return { fit, may, room };
}

/**
 * Extra positions for a folded vent's opening along the fold's axis (its centre), from how far leg 2 and its free space
 * reach from there: just fitting before the panels, and just clear of each driver.
 */
function foldSpots(p: Project, int: Dims, ext: Dims, cfg: VentConfig, drivers: Placed[]): number[] {
  const f = cfg.fold!;
  const t = p.material.panel;
  const c = p.clearances.basket;
  const vertical = f.axis === 'v';
  const size = vertical ? ext.h : ext.w;
  const outA = (vertical ? cfg.shape.outerH : cfg.shape.outerW) + 2 * Math.max(0, socketGrow(cfg) - cfg.lipGrow);
  const sc = p.clearances.ventSide ?? 0;
  const deepest = drivers.reduce((o, d) => Math.max(o, d.driver.mountDepth - baffleOf(p.material)), 0);
  const reaches =
    f.angle === 180
      ? [outA / 2 + f.spacing + cfg.lipGrow + sc]
      : [int.d, int.d - deepest].map((d) => Math.max(f.minLeg2, f.run - (d - f.after - cfg.lipGrow - sc)) + cfg.endGap);
  return reaches.flatMap((far) => [
    t + far,
    size - t - far,
    ...drivers.flatMap((d) => {
      const b = bodyOutline(d.driver);
      const [at, half] = vertical ? [d.y, b.h / 2 + c] : [d.x, b.w / 2 + c];
      return [at + half + far, at - half - far];
    }),
  ]);
}

/** A driver on the baffle (external mm), its flange and half its size. */
type DriverSpot = Placed & { flange: Outline; rx: number; ry: number };

/** The drivers on a baffle `w` × `h` (external). `reserve`: a front slot's band. */
const driverSpots = (p: Project, w: number, h: number, reserve?: BaffleReserve): DriverSpot[] =>
  stackPositions(p.drivers, p.layout, p.material, p.clearances, w, h, reserve).drivers.map((d) => {
    const flange = flangeOutline(d.driver);
    return { ...d, flange, rx: flange.w / 2, ry: flange.h / 2 };
  });

/** `driverSpots` without a band, the last baffle's kept: the search tries many vents on each. */
const lastSpots = (() => {
  let last: { p: Project; w: number; h: number; spots: DriverSpot[] } | null = null;
  return (p: Project, w: number, h: number): DriverSpot[] => {
    if (last?.p !== p || last.w !== w || last.h !== h) last = { p, w, h, spots: driverSpots(p, w, h) };
    return last.spots;
  };
})();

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
  finish: (rects: Rect[], obstacle: number, fit?: FoldFit) => VentPlacement,
  pos: VentPos,
  onlyFit: boolean,
): VentFit {
  const m = p.material;
  const t = m.panel;
  const tb = baffleOf(m);
  const c = p.clearances.basket;
  const gap = p.vent.flangeGap;
  const sc = p.clearances.ventSide ?? 0;
  const { outerW: ow, outerH: oh } = cfg.shape;
  const extD = (dInt: number) => fmt(dInt + tb + t);

  const needD = cfg.minDepth;
  // How far the tube reaches beyond its footprint behind the baffle: a folded one's flare is at leg 2's end instead.
  const lipGrow = cfg.fold ? 0 : cfg.lipGrow;
  const what = ventName(cfg);
  if (int.d < needD - EPS) return { issue: `front ${what}: depth needs ≥ ${extD(needD)}` };
  if (ow > int.w + EPS) return { issue: `front ${what}: width needs ≥ ${fmt(ow + 2 * t)}` };
  if (oh > int.h + EPS) return { issue: `front ${what}: height needs ≥ ${fmt(oh + 2 * t)}` };

  const reserve = slotReserve({ slot: cfg.slot, location: 'front', open: [cfg.against === 'top' ? 'top' : 'bottom'], section: cfg.shape.section }, m);
  const drivers = reserve ? driverSpots(p, ext.w, ext.h, reserve) : lastSpots(p, ext.w, ext.h);

  const open = tubeOpen(cfg.against, cfg.count);
  /** A footprint `r` for tube `i`: inside the panels, its opening clear of the flanges, its lip clear of the bodies. */
  const valid = (r: Rect, i: number): boolean => {
    if (r.x0 < t - EPS || r.x1 > ext.w - t + EPS || r.y0 < t - EPS || r.y1 > ext.h - t + EPS) return false;
    const face = grown(r, open[i], cfg.faceGrow);
    const lip = grown(r, open[i], lipGrow);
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
  // Rounded ends: the opening (flange gap) and the lip (side clearance; folded: leg 2's) reach beyond the footprint, and
  // so do a pipe bend's sockets.
  for (const e of [cfg.faceGrow, cfg.lipGrow, socketGrow(cfg)]) {
    if (!(e > 0)) continue;
    xs.add(t + sc + e + ow / 2).add(ext.w - t - sc - e - ow / 2);
    ys.add(t + sc + e + oh / 2).add(ext.h - t - sc - e - oh / 2);
    for (const d of drivers) {
      xs.add(d.x - d.rx - gap - e - ow / 2).add(d.x + d.rx + gap + e + ow / 2);
      ys.add(d.y - d.ry - gap - e - oh / 2).add(d.y + d.ry + gap + e + oh / 2);
    }
  }
  if (cfg.fold) for (const v of foldSpots(p, int, ext, cfg, drivers)) (cfg.fold.axis === 'v' ? ys : xs).add(v);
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
  const okFor = (i: number) => (r: Rect) => clearOfPanels([grown(r, open[i], lipGrow)], [open[i]], ext, t, sc, cfg.slot);
  // A pair keeps the gap between the tubes, their openings and their lips.
  const apart = (a: Rect, b: Rect) => {
    const g = pairGrow(cfg);
    const [ga, gb] = [grown(a, open[0], g), grown(b, open[1], g)];
    return !overlaps(ga, gb) && rectGap(ga, gb) >= gap - EPS;
  };

  const sameY = (a: Rect, b: Rect) => Math.abs(a.y0 - b.y0) < EPS;
  const sameX = (a: Rect, b: Rect) => Math.abs(a.x0 - b.x0) < EPS;
  /** Two spots of the configuration's arrangement: left tube first (side), upper tube first (stacked), else either way. */
  const inOrder = (a: Rect, b: Rect): boolean =>
    cfg.arrangement === 'side' ? sameY(a, b) && a.x0 < b.x0 : cfg.arrangement === 'stacked' ? sameX(a, b) && a.y0 < b.y0 : !sameX(a, b) && !sameY(a, b) && a.y0 <= b.y0;

  const folder = cfg.fold ? foldFitter(p, int, ext, cfg, drivers) : null;
  const ways: FoldDir[] = cfg.fold ? (cfg.fold.axis === 'v' ? ['up', 'down'] : ['left', 'right']) : [];
  /**
   * The candidate spots for tube i. It sits flush against the panel it uses as its wall and keeps the side clearance from
   * the others, so only positions in that range are tried; folded, only those where leg 2 may have room, one way or the
   * other.
   */
  const eachSpot = (i: number, use: (r: Rect) => void): void => {
    const o = open[i];
    const side = sc + lipGrow;
    const least = (panel: PanelSide) => (o === panel || (cfg.slot && (panel === 'left' || panel === 'right')) ? 0 : side) - EPS;
    const within = (vs: Set<number>, size: number, half: number, lo: PanelSide, hi: PanelSide): number[] => {
      const [a, b] = [t + half, size - t - half];
      if (o === lo) return [a];
      if (o === hi) return [b];
      return [...vs].filter((c) => c >= a + least(lo) && c <= b - least(hi));
    };
    let xOk = within(xs, ext.w, ow / 2, 'left', 'right');
    let yOk = within(ys, ext.h, oh / 2, 'top', 'bottom');
    const ax = cfg.fold?.axis;
    if (ax === 'v') yOk = yOk.filter((y) => ways.some((d) => folder!.room({ x: 0, y }, d)));
    if (ax === 'h') xOk = xOk.filter((x) => ways.some((d) => folder!.room({ x, y: 0 }, d)));
    for (const x of xOk) {
      for (const y of yOk) {
        const r = rectAt(x, y);
        if (!folder || ways.some((d) => folder.may(r, d))) use(r);
      }
    }
  };
  // Spots for tube i that fit, best first. They depend only on the panel the tube uses as its wall.
  const spotsBy = new Map<PanelSide | null, { r: Rect; key: number[] }[]>();
  const spotsFor = (i: number) => {
    const o = open[i];
    let v = spotsBy.get(o);
    if (!v) {
      v = [];
      eachSpot(i, (r) => {
        // Most spots don't fit: only those that do are given a key and sorted.
        if (valid(r, i)) v!.push({ r, key: rectsKey([r], ext, pos) });
      });
      v.sort((a, b) => (lexLess(a.key, b.key) ? -1 : lexLess(b.key, a.key) ? 1 : 0));
      spotsBy.set(o, v);
    }
    return v;
  };
  if (cfg.count === 1) {
    // One tube: only the best spot is needed, so a spot is checked only when it beats the best so far.
    let best: { r: Rect; ft?: FoldFit; key: number[] } | null = null;
    const dirs = cfg.fold ? foldDirs(p, cfg) : [];
    eachSpot(0, (r) => {
      if (best && pos.height === undefined) {
        const m = centreOf(r);
        if (Math.hypot(m.x - ext.w / 2, m.y - ext.h / 2) > best.key[0] + EPS) return;
      }
      const key = rectsKey([r], ext, pos);
      if ((best && !lexLess(key, best.key)) || !valid(r, 0)) return;
      if (!folder) best = { r, key };
      else {
        for (const d of dirs) {
          const ft = folder.fit([r], d);
          if (!ft) continue;
          best = { r, ft, key };
          break;
        }
      }
    });
    const found = best as { r: Rect; ft?: FoldFit } | null;
    if (found) return { placement: finish([found.r], 0, found.ft) };
  }
  if (onlyFit && (cfg.count === 1 || spotsFor(0).length === 0)) return TOO_LARGE;
  if (spotsFor(0).length === 0) {
    let any = false;
    for (const x of xs) for (const y of ys) any ||= valid(rectAt(x, y), 0);
    if (!any) return { issue: `front ${what}: no free spot on the baffle` };
  }

  if (cfg.count === 1) {
    if (cfg.fold) return { issue: `front ${what}: no room for leg 2` };
    return { issue: cfg.slot ? `front slot: no room along the ${cfg.against} panel` : `front vent: no free spot against the ${cfg.against} panel` };
  }

  if (folder) {
    // The openings' spots are as good as straight vents'; the legs behind them must fit too, first each tube's alone.
    const alone = new Map<string, { r: Rect; key: number[] }[]>();
    const spots = (i: number, d: FoldDir) => {
      const id = `${open[i]} ${d}`;
      let v = alone.get(id);
      if (!v) {
        v = [];
        for (const s of spotsFor(i)) {
          if (folder.fit([s.r], [d], i)) v.push(s);
          if (v.length >= MAX_SPOTS) break;
        }
        alone.set(id, v);
      }
      return v;
    };
    const mirrored = p.symmetric && cfg.arrangement === 'side';
    let best: { rects: Rect[]; ft: FoldFit; key: number[] } | null = null;
    /** Spots are sorted by their distance from the panel centre, and a pair's is the larger of its two. */
    const worse = (key: number[]) => best !== null && pos.height === undefined && key[0] > best.key[0] + EPS;
    for (const dirs of foldDirs(p, cfg)) {
      const as = spots(0, dirs[0]);
      const bs = mirrored || as.length === 0 ? [] : spots(1, dirs[1]);
      for (const { r: a, key: ka } of as) {
        if (worse(ka)) break;
        for (const { r: b, key: kb } of mirrored ? [{ r: { x0: ext.w - a.x1, x1: ext.w - a.x0, y0: a.y0, y1: a.y1 }, key: ka }] : bs) {
          if (worse(kb)) break;
          if (mirrored ? a.x1 > ext.w / 2 + EPS || !okFor(1)(b) || !valid(b, 1) : !inOrder(a, b)) continue;
          const key = rectsKey([a, b], ext, pos);
          if ((best && !lexLess(key, best.key)) || !apart(a, b)) continue;
          const ft = folder.fit([a, b], dirs);
          if (ft) best = { rects: [a, b], ft, key };
        }
      }
    }
    return best ? { placement: finish(best.rects, 0, best.ft) } : { issue: `front ${what}: no room for leg 2` };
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
  let best: Rect[] | null = null;
  let bestKey: number[] | null = null;
  for (let i = 0; i < as.length; i++) {
    for (let j = 0; j < bs.length; j++) {
      const a = as[i].r;
      const b = bs[j].r;
      if (!inOrder(a, b)) continue;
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

/** `vent`, `vent with a 90° bend` or `vent with a U-turn`, for messages. */
const ventName = (cfg: VentConfig): string => (!cfg.fold ? 'vent' : cfg.fold.angle === 90 ? 'vent with a 90° bend' : 'vent with a U-turn');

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
  if (onlyFit && tooLarge(cfg, int)) return TOO_LARGE;
  const m = p.material;
  const t = m.panel;
  const c = p.clearances.basket;
  // Least space between a tube and the side, top and bottom panels (none on a panel the tube uses as its wall).
  const sc = p.clearances.ventSide ?? 0;
  const gap = p.vent.flangeGap;
  const tb = baffleOf(m);
  const ext: Dims = { w: int.w + 2 * t, h: int.h + 2 * t, d: int.d + tb + t };
  const extD = (dInt: number) => fmt(dInt + tb + t);
  const where = `${cfg.location} ${ventName(cfg)}`;

  const open = tubeOpen(cfg.against, cfg.count);
  const finish = (rects: Rect[], obstacle: number, fit?: FoldFit): VentPlacement => {
    const space = fit?.space() ?? { clearance: int.d - cfg.insideLength - obstacle, faces: obstacle > EPS ? 'driver' : 'panel' };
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
      ...(fit ? { fold: fit.fold } : {}),
      ...(cfg.endsApprox ? { endsApprox: true as const } : {}),
      ...(cfg.flares ? { flares: cfg.flares } : {}),
      insideLength: fit ? fit.fold.corner + fit.fold.after : cfg.insideLength,
      endClearance: space.clearance,
      endFaces: space.faces,
      displacementL: cfg.displacementL,
      areaCm2: cfg.size.areaCm2,
      resonanceHz: cfg.size.resonanceHz,
      ...(cfg.size.velocity !== undefined ? { velocity: cfg.size.velocity } : {}),
      ...(cfg.size.pipe ? { pipe: cfg.size.pipe } : {}),
      ...(cfg.slot ? { slot: true as const } : {}),
    };
  };

  if (cfg.location === 'front') return placeFront(p, int, ext, cfg, finish, pos, onlyFit);

  // Rear panel: tubes run forward, towards the baffle and the drivers mounted in it. A pair's rounded ends (opening,
  // lip) keep the gap too.
  const g = pairGrow(cfg);
  const row = rowOf(cfg, gap + 2 * g);
  // Side clearance on the sides the tubes don't use as a wall (from the lip of a rounded inner end).
  const a = cfg.against;
  // (A folded tube's flare is at leg 2's end instead: see `foldFitter`.)
  const lg = cfg.fold ? 0 : cfg.lipGrow;
  const scW = (a === 'sides' || cfg.slot ? 0 : a === 'left' || a === 'right' ? 1 : 2) * (sc + lg);
  const scH = (a === 'top' || a === 'bottom' ? 1 : 2) * (sc + lg);
  if (row.w > int.w - scW + EPS) return { issue: `${where}: width needs ≥ ${fmt(row.w + scW + 2 * t)}` };
  if (row.h > int.h - scH + EPS) return { issue: `${where}: height needs ≥ ${fmt(row.h + scH + 2 * t)}` };
  // Too long even with no driver behind it: no position can fit.
  const bareNeed = cfg.minDepth;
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

  if (cfg.fold) {
    // Positions of the row (its first tube, and a stacked pair's second) from where leg 2 fits.
    const { outerW: ow, outerH: oh } = cfg.shape;
    for (const v of foldSpots(p, int, ext, cfg, sp.drivers)) {
      if (cfg.fold.axis === 'v') for (const { dy } of row.tubes) ys.add(clampY(v - oh / 2 - dy));
      else if (!p.symmetric) for (const { dx } of row.tubes) xs.push({ x0: clampX(v - ow / 2 - dx) });
    }
    // Beside a side panel: leg 2 may pass the edge of a basket, or a driver less deep than the box.
    // (Its flare, across the fold's axis, and its bends' sockets keep the side clearance too.)
    for (const e of new Set([0, cfg.lipGrow, socketGrow(cfg)])) {
      if (!p.symmetric) xs.push({ x0: clampX(xl + e) }, { x0: clampX(xr - e) });
      ys.add(clampY(yt + e)).add(clampY(yb - e));
    }
  }

  // A tube using a panel as its wall sits flush against that panel.
  let xsUse = xs;
  let ysUse: Iterable<number> = ys;
  if (cfg.against === 'left' || cfg.slot) xsUse = [{ x0: t }];
  if (cfg.against === 'right') xsUse = [{ x0: ext.w - t - row.w }];
  if (cfg.against === 'sides') xsUse = [{ x0: t, tubes: [{ dx: 0, dy: 0 }, { dx: int.w - cfg.shape.outerW, dy: 0 }] }];
  if (cfg.against === 'top') ysUse = [t];
  if (cfg.against === 'bottom') ysUse = [ext.h - t - row.h];

  const fit = cfg.fold ? foldFitter(p, int, ext, cfg, sp.drivers).fit : null;
  let best: { rects: Rect[]; obstacle: number; ft?: FoldFit; key: number[] } | null = null;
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
      if (fit) {
        const key = rectsKey(rects, ext, pos);
        if (best && !lexLess(key, best.key)) continue;
        for (const dirs of foldDirs(p, cfg)) {
          const ft = fit(rects, dirs);
          if (!ft) continue;
          best = { rects, obstacle: 0, ft, key };
          break;
        }
        continue;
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
      if (!best || lexLess(key, best.key)) best = { rects, obstacle, key };
    }
  }
  if (best) return { placement: finish(best.rects, best.obstacle, best.ft) };
  if (cfg.fold) return { issue: `${where}: no room for leg 2` };
  if (leastNeed === Infinity) return { issue: `${where}: no position keeps the vent side clearance` };
  const hasDriverBehind = leastNeed > bareNeed + EPS;
  return {
    issue: `${where}: depth needs ≥ ${extD(leastNeed)}${hasDriverBehind ? ' (driver in the way)' : ''}`,
  };
}

/**
 * Whether a flange leaves no room on the baffle for a front tube: not even the panel corner farthest from it is clear.
 * Moving a tube away from a driver, sideways or up and down, never brings it nearer, so then no spot is. Quick: rules
 * out most vents in a box little larger than its drivers before `placeFront` tries any spots.
 */
function flangeBlocks(p: Project, w: number, h: number, cfg: VentConfig, drivers: DriverSpot[]): boolean {
  const t = p.material.panel;
  const gap = p.vent.flangeGap;
  if (!(gap >= 0)) return false;
  const { outerW, outerH } = cfg.shape;
  return drivers.some(({ x, y, flange: o }) => {
    const dx = Math.max(0, Math.max(x, w - x) - t - outerW - Math.max(0, o.w / 2 - o.r));
    const dy = Math.max(0, Math.max(y, h - y) - t - outerH - Math.max(0, o.h / 2 - o.r));
    return Math.hypot(dx, dy) - o.r < gap - 2 * EPS;
  });
}

/**
 * Whether a driver body blocks leg 2 of a front vent's 90° bend wherever the opening is. Leg 2 always lies at the same
 * depth, and of all the places it can slide to, one of the farthest is the farthest from the driver (the distance to a
 * straight-sided box is convex): when all of those are blocked, so is everything between them.
 */
function leg2Blocked(p: Project, int: Dims, ext: { w: number; h: number }, cfg: VentConfig, drivers: DriverSpot[]): boolean {
  const t = p.material.panel;
  const tb = baffleOf(p.material);
  const c = p.clearances.basket;
  const sc = p.clearances.ventSide ?? 0;
  const vertical = cfg.fold!.axis === 'v';
  const near = leg2Depth(cfg, int, sc);
  const far = leastReach(cfg, int, sc);
  // Along the fold's axis and across it: the box's size, and the tube's outside.
  const [size, wide] = vertical ? [ext.h, ext.w] : [ext.w, ext.h];
  const { outerW, outerH } = cfg.shape;
  const [outA, outC] = vertical ? [outerH, outerW] : [outerW, outerH];
  // The opening's centre, for a leg 2 towards the start of the axis (up, left); the other way is its mirror image.
  const last = size - t - outA / 2;
  const first = Math.max(t + far, cfg.count === 1 ? size / 2 - EPS : 0);
  if (first > last + EPS) return true;
  const b: Rect = { x0: 0, y0: 0, x1: 0, y1: 0 };
  return drivers.some((d) => {
    if (d.driver.mountDepth - tb <= near + EPS) return false;
    for (const at of [first, last]) {
      for (const mirror of [false, true]) {
        const [a0, a1] = mirror ? [size - at, size - at + far] : [at - far, at];
        for (const c0 of [t, wide - t - outC]) {
          const [k0, k1] = [c0, c0 + outC];
          if (vertical) [b.x0, b.x1, b.y0, b.y1] = [k0, k1, a0, a1];
          else [b.x0, b.x1, b.y0, b.y1] = [a0, a1, k0, k1];
          if (bodyDepthNear(d.driver, d.x, d.y, b, c - EPS) - tb <= near + 2 * EPS) return false;
        }
      }
    }
    return true;
  });
}

/**
 * How near the panel centre a single tube can get at best: flush with the panel it uses as its wall, and for a 90° bend
 * far enough from the panel leg 2 runs towards. (A pair: 0, not worked out.)
 */
function leastOffset(p: Project, cfg: VentConfig, int: Dims, ext: { w: number; h: number }): number {
  if (cfg.count !== 1 || cfg.slot) return 0;
  const { outerW, outerH } = cfg.shape;
  let dx = cfg.against === 'left' || cfg.against === 'right' ? (int.w - outerW) / 2 : 0;
  let dy = cfg.against === 'top' || cfg.against === 'bottom' ? (int.h - outerH) / 2 : 0;
  if (cfg.fold) {
    const far = p.material.panel + leastReach(cfg, int, p.clearances.ventSide ?? 0);
    if (cfg.fold.axis === 'v') dy = Math.max(dy, far - ext.h / 2);
    else dx = Math.max(dx, far - ext.w / 2);
  }
  return Math.hypot(dx, dy);
}

const ARR_ORDER: Record<VentArrangement, number> = { single: 0, side: 0, stacked: 1, apart: 2 };

/** Identifies a configuration: size, count, location, arrangement, panel wall, cross-section and bend. */
export function ventKey(cfg: VentConfig): string {
  const s = cfg.shape.section;
  const sec = cfg.slot
    ? 'slot'
    : s.kind === 'round'
      ? `pipe ${cfg.size.pipe!.od}`
      : `rect ${cfg.shape.aspect} ${s.w >= s.h ? 'wide' : 'tall'}`;
  return [cfg.size.areaCm2.toFixed(3), cfg.count, cfg.location, cfg.arrangement, cfg.against ?? '-', sec, ...(cfg.fold ? [`${cfg.fold.angle}° ${cfg.fold.axis}${cfg.fold.bend ? ` ${cfg.fold.bend.kind}` : ''}`] : [])].join('|');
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
      // Nor can one that can't come as near the panel centre as the best so far.
      if (best && pos.height === undefined && best.key[2] <= leastOffset(p, cfg, int, ext) + EPS) continue;
      if (cfg.location === 'front' && !cfg.slot) {
        const drivers = lastSpots(p, ext.w, ext.h);
        if (flangeBlocks(p, ext.w, ext.h, cfg, drivers) || (cfg.fold?.angle === 90 && leg2Blocked(p, int, ext, cfg, drivers))) continue;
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
 * Preference: least bend → larger size → fewer vents → roundest shape → (within a group) see `groupBests`.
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

/** How far a configuration is bent. */
export const bendOf = (cfg: VentConfig): FoldAngle => cfg.fold?.angle ?? 0;

/** Why no vent fits: the closest miss per bend and location, for the most preferred size and shape (and a pipe's short bend). */
export function ventIssues(configs: VentConfig[], p: Project, intFor: (cfg: VentConfig) => Dims | null): string[] {
  const out: string[] = [];
  for (const bend of [0, 90, 180] as FoldAngle[]) {
    const bent = configs.filter((c) => bendOf(c) === bend && c.fold?.bend?.kind !== 'long');
    for (const location of ['front', 'rear'] as VentLocation[]) {
      for (const cfg of bent) {
        if (cfg.rank !== bent[0].rank || cfg.location !== location) continue;
        const int = intFor(cfg);
        if (!int) continue;
        const { issue } = placeVent(p, int, cfg);
        if (issue) {
          out.push(issue);
          break;
        }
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
