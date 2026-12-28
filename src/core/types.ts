import type { VentModel } from './ventModel';
import type { Rules } from './rules';

// All lengths in millimetres, all volumes in litres unless the name says otherwise.

/**
 * Outline of the part behind the baffle front face. More kinds can follow (e.g. a measured profile).
 * - cylinder: one diameter all the way back (tweeters, or when only the outer size is known).
 * - cone: basket tapering from the basket Ø to the magnet, then the magnet as a cylinder.
 * - box: one rectangle all the way back (AMTs, ribbons); its cutout is rectangular too.
 */
export type DriverShapeKind = 'cylinder' | 'cone' | 'box';

/** Front flange outline: round (flangeDia) or rectangular (flangeW × flangeH, corners rounded by flangeCornerR). */
export type FlangeKind = 'round' | 'rect';

/**
 * Sizes of rectangular parts are width × height as mounted on the baffle (width horizontal). Read them through the
 * accessors in driver.ts (flangeOutline, cutoutOutline, bodyOutline), not the fields.
 */
export interface Driver {
  id: string;
  name: string;
  /** Outline used for clearances to vents and the displacement estimate. Empty = cylinder. */
  shape?: DriverShapeKind;
  /** Empty = round. */
  flange?: FlangeKind;
  /** Round flange: outer diameter of the front flange (sits on the baffle's front face). */
  flangeDia?: number;
  /** Rectangular flange: width and height. */
  flangeW?: number;
  flangeH?: number;
  /** Rectangular flange: corner radius. Empty = 0 (sharp corners). */
  flangeCornerR?: number;
  /** Cone or cylinder: hole cut in the baffle. */
  cutoutDia?: number;
  /** Box: rectangular hole cut in the baffle. */
  cutoutW?: number;
  cutoutH?: number;
  /** Box: body width and height inside the box. Empty = the cutout. */
  bodyW?: number;
  bodyH?: number;
  /** Depth from the baffle's front face to the rearmost point of the driver. */
  mountDepth: number;
  /** Cone or cylinder: largest diameter of the part inside the box (basket, or the whole body of a cylinder). Defaults to cutoutDia. */
  basketDia?: number;
  /** Cone shape: magnet (motor) outer diameter. Estimated when omitted. */
  magnetDia?: number;
  /** Cone shape: magnet length along the axis, ending at the rearmost point. Estimated when omitted. */
  magnetDepth?: number;
  /** Volume the driver displaces inside the box, litres. Estimated when omitted. */
  displacementL?: number;
}

export interface Material {
  /** Thickness of sides, top, bottom and back. */
  panel: number;
  /** Thickness of the front baffle. Empty = same as the panels. */
  baffle?: number;
  /** Wall of a rectangular vent tube (a round one is a standard pipe, with its own). Empty = same as the panels. */
  ventWallRect?: number;
}

/**
 * top: the top margin is exact, spare height goes below. center: both margins are minimums, spare height split.
 * auto: both margins are minimums and the drivers may sit anywhere between them (`Layout.shift`, per design).
 */
export type VerticalAlign = 'top' | 'center' | 'auto';

export interface Layout {
  /** Gap between neighbouring flanges, for pairs without their own value in `pairGaps`. */
  gap: number;
  /** Exact gap between two neighbouring flanges, keyed by `pairKey` of the two drivers. */
  pairGaps?: Record<string, number>;
  /** Baffle top edge to the top driver's flange. */
  marginTop: number;
  /** Bottom driver's flange to the baffle bottom edge. */
  marginBottom: number;
  /** Flange to the baffle side edge (minimum, on each side). */
  marginSide: number;
  /** Horizontal offset of the driver column from the baffle centre (+ = right, seen from the front). */
  offsetX: number;
  /** Where the driver stack sits when the baffle is taller than the minimum. */
  align: VerticalAlign;
  /**
   * Driver position auto: how far the drivers sit below their top position, mm (clamped to the spare height). Set per
   * design by the solver or Free parameters; empty = top.
   */
  shift?: number;
}

export interface Clearances {
  /** Free space around each basket inside the box, per side. */
  basket: number;
  /**
   * Least distance from a vent tube's outer profile to a side, top or bottom panel (a tube using that panel as its wall
   * is exempt on that side). Empty = 0: tubes may touch the panels.
   */
  ventSide?: number;
}

export type BracingAllowance = { mode: 'percent'; value: number } | { mode: 'litres'; value: number };

export type DimKey = 'w' | 'h' | 'd';
export type DimRef = 'ext' | 'int';

/**
 * The constraint on one external dimension: off (free), exactly a value (fixes it in the search), or as small / large
 * as the designs that fit allow (applied in W, H, D order, before the constraint rows).
 */
export interface DimConstraint {
  on: boolean;
  mode: ConstraintMode;
  /** 'value' only, external mm. */
  value?: number;
}

export type DimConstraints = Record<DimKey, DimConstraint>;

/** Enclosure type, named as in VituixCAD. */
export type Enclosure = 'closed' | 'bassReflex';
/** The enclosure types as VituixCAD names them. */
export const ENCLOSURE_NAMES: Record<Enclosure, string> = { closed: 'Closed', bassReflex: 'Bass reflex' };

/**
 * Straight vent(s). Settings: shape, total area, length, gap. Count, location and arrangement may be 'auto': the
 * solver chooses. Clearances to the walls and at the inner end are automatic (see vent.ts).
 */
export interface VentSpec {
  /**
   * Round, rectangular, or a slot: one rectangular airway across the whole inside width, against the bottom (else top)
   * panel, which with the side panels forms three of its walls; a shelf is the fourth. A slot is always one vent.
   */
  shape: 'round' | 'rect' | 'slot';
  /** Total inner cross-section area of all vents, cm². Two vents each get half. */
  areaCm2: number;
  /** Physical tube length, including the panel it is mounted in. */
  length: number;
  /**
   * Minimum distance from a tube's outer profile to the nearest driver flange, and between two tubes.
   * 0 = they may touch but never overlap (a manufacturing requirement).
   */
  flangeGap: number;
  /** Vents the solver may build. Each count gets its own length on the tuning curve, so Fb stays the same. */
  count: 1 | 2 | 'auto';
  /**
   * Number of vents the area and length are for (the vent as set): the linked file's count. Empty (manual): the count
   * when it is 1 or 2, else one vent.
   */
  refCount?: 1 | 2;
  location: VentLocation | 'auto';
  /** Two vents: side by side or stacked. Two front vents always sit side by side. */
  arrangement: 'side' | 'stacked' | 'auto';
  /** Rectangular vents: largest allowed long side / short side. Square when possible. */
  maxAspect: number;
  /**
   * VituixCAD's end correction: both ends together, in units of one vent's Ø (equal-area Ø for rectangles).
   * VituixCAD's default is 0.732 (flanged + free end). From the file when linked.
   */
  endCorrection: number;
  /** Input voltage the VituixCAD file is set to (Eg), V. From the file when linked. */
  inputV?: number;
  /** The linked file's acoustic content (everything but the input level), to tell when VmaxR goes out of date. */
  fileSig?: string;
  /**
   * 'fixed': build the vent as set (area, length). 'free': any vent size with the same tuning (VituixCAD's model):
   * from the max air velocity to the ideal one (rules), picked by the Vent size slider. See docs/VENT_REQUIREMENTS.md.
   */
  sizing: 'fixed' | 'free';
  /** VituixCAD's VmaxR at max input for the vent as set, with what it was read for (typed in). */
  velocityRef?: VelocityRef;
  /**
   * The app's own model of the vent as set (linked file + VituixCAD's driver database): its velocity over frequency.
   * Takes the place of velocityRef while it matches the vent as set. See docs/VENT_REQUIREMENTS.md §2.
   */
  model?: VentModel;
  /**
   * Flare radius, mm, both ends: a quarter-round on the edge of the opening at the face of the panel the vent is mounted
   * in (a router roundover or a flared port flange), and a quarter-round flare at the tube's inner end, turning
   * outward. Empty or 0: sharp. Not for slots. The app makes the vent longer so that Fb stays as VituixCAD predicts
   * (see ventEnds.ts).
   */
  endRadius?: number;
  /** Fb from the linked file, Hz. Used only while linked (the jet hint with a typed VmaxR). */
  fb?: number;
}

/** A standard pipe: outer Ø and wall as sold, and its 90° bends (see pipes.ts), mm. */
export interface Pipe {
  od: number;
  wall: number;
  short: PipeBend;
  /** Not every pipe has a long bend. */
  long?: PipeBend;
}

/** Short: a push-fit drain bend. Long: a PVC-U pressure pipe bend, centre line radius 2 × outer Ø. */
export type BendKind = 'short' | 'long';

/** A 90° pipe bend. Distances are from the corner point, where the axes of its two ends cross. */
export interface PipeBend {
  /** To the bottom of its socket, where the pipe pushed into it ends. Its centre line radius too: a full quarter turn. */
  z: number;
  /** The socket's outer Ø and depth. */
  socketDia: number;
  socketDepth: number;
  /** To the end of its plain end (short bends: one socket, one plain end). Missing: a socket at both ends. */
  plain?: number;
}

/**
 * The vent the user picked for the selected design (Free parameters, or a row of the results). Each part is a
 * preference: the solver keeps as many as fit, dropping the least important first (see `exactSolve`).
 */
export interface VentPick {
  /** Total inner area, cm² (any size on the tuning curve). */
  areaCm2?: number;
  /** Round vents: the standard pipe, by its outer Ø; takes the place of the area. */
  pipeOd?: number;
  count?: 1 | 2;
  location?: VentLocation;
  arrangement?: VentArrangement;
  /** Rectangular: long side / short side. */
  aspect?: number;
  /** The bend, only when the user chose it (unset: the least that fits). */
  fold?: FoldAngle;
  /** Folded round vents: the kind of pipe bend, only when the user chose it (unset: long where it fits, else short). */
  bend?: BendKind;
  /** The part the user changed last: kept before all others. */
  lead?: 'size' | 'count' | 'location' | 'arrangement' | 'aspect' | 'fold' | 'bend';
  /**
   * Where the vent goes (placement preferences, never part of fitting: they choose among the spots that fit).
   * Vent height: box bottom (external) to the vent centre (a pair: the mean of its centres), mm; the vent goes as near
   * it as it can, on the centre line first. Unset: nearest the panel centre.
   */
  height?: number;
  /** Off the centre line with a mirror-image spot just as good: the side it takes (unset: left). */
  side?: 'left' | 'right';
}

/**
 * Peak vent air velocity VituixCAD reports (info panel, STATISTICS → VmaxR) at the intended maximum input, and the
 * vent, volume and input it was read for. It only applies while these still match (a voltage change scales it).
 */
export interface VelocityRef {
  /** VmaxR, m/s. */
  vmax: number;
  /** Total inner area of the vent(s), cm². */
  areaCm2: number;
  /** Physical length, mm. */
  length: number;
  count: 1 | 2;
  netVolumeL: number;
  /** Input voltage it was read at (from the linked file), V. */
  inputV?: number;
  /** The linked file's acoustic content when it was read (see VentSpec.fileSig). */
  fileSig?: string;
}

export interface Project {
  name: string;
  enclosure: Enclosure;
  vent: VentSpec;
  /** Required net internal volume, litres. */
  netVolumeL: number;
  /** Drivers from top to bottom. */
  drivers: Driver[];
  material: Material;
  layout: Layout;
  clearances: Clearances;
  bracing: BracingAllowance;
  /** The constraint on each of W, H and D (always there; off = free). */
  dimConstraints: DimConstraints;
  /** Design decisions on the dimensions (see constraints.ts). */
  constraints: Constraint[];
  /** Every element on the vertical centre line or in a mirrored pair. */
  symmetric: boolean;
  /**
   * VituixCAD enclosure file the acoustic values come from, chosen with the browser's file picker
   * (ui/vxeSource.ts). Linked: the file sets the enclosure type, net volume and vent area, length and count, which
   * are stored here too, so the project stays complete on its own. Not linked: standalone; the file is remembered
   * for linking again.
   */
  basis: VxeBasis | null;
  /** The user's own values for rules (see rules.ts); a missing one uses its default. */
  rules: Rules;
  /** The user's own standard pipe table for round vents (text, see pipes.ts); missing = the default table. */
  pipeTable?: string;
}

export interface VxeBasis {
  /** Name of the chosen file, for display. The file itself is reached through the handle vxeSource.ts keeps. */
  file: string;
  linked: boolean;
}

/**
 * What a dimension constraint is on (external): the bottom area W × D or the baffle area W × H (cm²), the inner
 * dimension ratio, or the tweeter's height, distance to the top or to the nearest side. W, H and D themselves have
 * their own fixed rows (`DimConstraint`).
 */
export type ConstraintQuantity = 'bottom' | 'baffle' | 'ratio' | 'twHeight' | 'twTop' | 'twSide';
/** Inner dimension ratio to aim at: 1 : ∛2 : ∛4, or golden. */
export type RatioPreset = 'cuberoot2' | 'golden';
/** value: exactly this. smallest / largest: as small / large as the designs that fit allow. */
export type ConstraintMode = 'value' | 'smallest' | 'largest';

export interface Constraint {
  id: string;
  on: boolean;
  quantity: ConstraintQuantity;
  /** Inner ratio: always "closest to" its preset; the mode is ignored. */
  mode: ConstraintMode;
  /** 'value' only. */
  value?: number;
  /** Inner ratio only: the ratio to aim at (default 1 : 1.26 : 1.59). */
  preset?: RatioPreset;
}

export interface Dims {
  w: number;
  h: number;
  d: number;
}

/** A box: external and internal dimensions. */
export interface Box {
  ext: Dims;
  int: Dims;
}

export interface Violation {
  dim: DimKey;
  kind: 'min' | 'max';
  /** Value (internal mm) that violates the limit. */
  value: number;
  limit: number;
  /** Short source of the limit. */
  label: string;
  reason: string;
}

export type VentLocation = 'front' | 'rear';
/** apart: a front pair in different rows and columns. */
export type VentArrangement = 'single' | 'side' | 'stacked' | 'apart';

/** Inner cross-section of one vent. */
export type VentSection = { kind: 'round'; dia: number } | { kind: 'rect'; w: number; h: number };

/** A side, top or bottom panel, seen from the front. */
export type PanelSide = 'left' | 'right' | 'top' | 'bottom';

/** How far a vent is bent: straight, one 90° bend or a U-turn. */
export type FoldAngle = 0 | 90 | 180;

/** Which way a folded vent's leg 2 lies from leg 1, seen from the front. */
export type FoldDir = 'up' | 'down' | 'left' | 'right';

/**
 * A vent folded once, at one 90° bend or as a U-turn (180°). Leg 1 runs from the opening in the mounting panel into the
 * box; leg 2 runs from there to the inner opening: across the box (90°), or beside leg 1 back towards the mounting panel
 * (180°). Rectangular vents and slots turn at a sharp corner, or around a divider (leg 1's wall) against an end wall of
 * their own; round vents turn through one or two 90° pipe bends. The legs meet at the corner points on the vent's
 * centre line. Depths are from the inner face of the mounting panel. See ventFold.ts (lengths), ventLegs.ts (shape).
 */
export interface VentFold {
  angle: 90 | 180;
  /** Per tube: which way it turns. */
  dirs: FoldDir[];
  /** Depth of the corner point(s). */
  corner: number;
  /** Along the centre line, from the (last) corner point to the inner opening. */
  leg2: number;
  /** From the corner point's depth on to the outside of the fold's end; 90°: `before`, back to leg 2's near side. */
  after: number;
  before: number;
  /** Round: the pipe bend it turns through (180°: two of them). */
  bend?: PipeBend & { kind: BendKind };
  /** 180°: centre-to-centre distance of the legs (rectangular: airway + divider). */
  spacing?: number;
  /** 180°, rectangular and slot: the turn gap (divider tip to end wall) and the divider's thickness. */
  gap?: number;
  divider?: number;
  /** Length the turn adds to the centre line (≥ 0), included in `VentPlacement.length`. */
  added: number;
  /** The turn is beyond the computed range: the added length is approximate. */
  approximate?: true;
}

/** Where and how the solver placed the vent(s) in a given box. */
export interface VentPlacement {
  location: VentLocation;
  arrangement: VentArrangement;
  section: VentSection;
  /** Long side / short side (1 for round). */
  aspect: number;
  /** Outer footprint of one tube: inner + wall on each side that has one. */
  outerW: number;
  outerH: number;
  /** Tube centres (of the outer footprint) on the panel, external mm from the top-left corner seen from the front. */
  centres: { x: number; y: number }[];
  /** Per tube: the panel that forms one wall of its airway (no tube wall there), or null. */
  open: (PanelSide | null)[];
  /**
   * Physical tube length to build (incl. panel), from the panel face to the inner lip. Folded: along the centre
   * line, through the corner points.
   */
  length: number;
  /**
   * Length of the straight, sharp-ended tube with the same effective length: the length on the tuning curve, what
   * VituixCAD takes. Equal to `length` unless an end is rounded or the vent is folded.
   */
  sharpLength: number;
  /** Folded once. The footprint and centres are still the opening's (leg 1's); for the legs see ventLegs.ts. */
  fold?: VentFold;
  /** A rounded end is beyond the computed range: the length added for it is approximate. */
  endsApprox?: true;
  /** Rounded ends: the flare radius at the panel face and at the inner end, mm (each is that much of `length`). */
  flares?: { outer: number; inner: number };
  /** Tube length inside the box. Folded: the depth the fold takes, to the outside of its end. */
  insideLength: number;
  /**
   * Free space at the inner end, from the lip (to the opposite panel or a driver behind/in front of it). Folded: in front
   * of leg 2's opening.
   */
  endClearance: number;
  /**
   * What the inner end faces at `endClearance`: a panel (straight: the opposite one; U-turn: the mounting panel; 90°: the
   * one leg 2 runs towards), or a driver.
   */
  endFaces: 'panel' | 'driver';
  /** Volume the tubes take inside the box, litres (all vents). */
  displacementL: number;
  /** Total inner area of the vent(s), cm². */
  areaCm2: number;
  /** First pipe resonance, Hz: c / (2 · (length + end correction × Ø)). */
  resonanceHz: number;
  /** Peak air velocity at max input, m/s, when VmaxR is known. */
  velocity?: number;
  /** Round vents: the standard pipe it is made of. */
  pipe?: Pipe;
  /** A slot across the inside width: the side panels are walls too (`open` names the bottom or top panel). */
  slot?: true;
}

export interface FeasiblePoint extends Box {
  /** Bass reflex boxes: the chosen vent placement. */
  vent?: VentPlacement;
  /** Smallest distance (mm) from any range limit, per dimension. */
  slack: Dims;
  /** The dimension closest to one of its limits. */
  tightest: DimKey;
  /** Reason for the limit that dimension is closest to. */
  tightestReason: string;
  /** Bass reflex: preference group of the vent configuration (0 = fewest vents, squarest). */
  rank?: number;
  /** Bass reflex: identifies the vent configuration, so the same vent can be solved again (see `ventKey`). */
  ventKey?: string;
  /** Driver position auto: the drivers' shift below the top position (see `Layout.shift`). */
  shift?: number;
}
