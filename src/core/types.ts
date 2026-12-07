// All lengths in millimetres, all volumes in litres unless the name says otherwise.

/**
 * Outline of the part behind the baffle front face. More kinds can follow (e.g. a measured profile).
 * - cylinder: one diameter all the way back (tweeters, or when only the outer size is known).
 * - cone: basket tapering from the basket Ø to the magnet, then the magnet as a cylinder.
 */
export type DriverShapeKind = 'cylinder' | 'cone';

export interface Driver {
  id: string;
  name: string;
  /** Outline used for clearances to vents and the displacement estimate. Empty = cylinder. */
  shape?: DriverShapeKind;
  /** Hole cut in the baffle. */
  cutoutDia: number;
  /** Outer diameter of the front flange (sits on the baffle's front face). */
  flangeDia: number;
  /** Depth from the baffle's front face to the rearmost point of the driver. */
  mountDepth: number;
  /** Largest diameter of the part inside the box (basket, or the whole body of a cylinder). Defaults to cutoutDia. */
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
}

/** top: the top margin is exact, spare height goes below. center: both margins are minimums. */
export type VerticalAlign = 'top' | 'center';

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
}

export interface Clearances {
  /** Free space around each basket inside the box, per side. */
  basket: number;
  /** Free space between the deepest driver and the back panel. */
  rear: number;
}

export type BracingAllowance = { mode: 'percent'; value: number } | { mode: 'litres'; value: number };

export type DimKey = 'w' | 'h' | 'd';
export type DimRef = 'ext' | 'int';

export interface DimConstraint {
  min?: number;
  max?: number;
  fixed?: number;
  /** Whether min/max/fixed are external or internal measurements. */
  ref: DimRef;
}

export type Constraints = Record<DimKey, DimConstraint>;

/** Enclosure type, named as in VituixCAD. */
export type Enclosure = 'closed' | 'vented';

/** A straight vent. Sizes are per vent; the solver chooses location and arrangement. */
export interface VentSpec {
  shape: 'round' | 'rect';
  /** Round vents: whether `diameter` or `areaCm2` is the input. Rectangular vents always use area. */
  sizeBy: 'diameter' | 'area';
  /** Inner diameter (round, sizeBy 'diameter'). */
  diameter: number;
  /** Inner cross-section area per vent, cm². */
  areaCm2: number;
  /** Physical tube length, including the panel it is mounted in. */
  length: number;
  /** Tube wall thickness. */
  wall: number;
  /** Minimum clearance between the inner end of the tube and whatever is opposite it. */
  endGap: number;
  /** Minimum distance from a tube's outer edge to the inner face of a side, top or bottom panel. */
  sideClearance: number;
  /**
   * Front vents: minimum distance from the tube's outer profile to the nearest driver flange, and between two
   * front tubes. 0 = they may touch but never overlap (a manufacturing requirement).
   */
  flangeGap: number;
  count: 1 | 2;
  /** Rectangular vents: largest allowed long side / short side. Square when possible. */
  maxAspect: number;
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
  constraints: Constraints;
  /** Grid step for the feasible-set search. */
  step: number;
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
export type VentArrangement = 'single' | 'side' | 'stacked';

/** Inner cross-section of one vent. */
export type VentSection = { kind: 'round'; dia: number } | { kind: 'rect'; w: number; h: number };

/** Where and how the solver placed the vent(s) in a given box. */
export interface VentPlacement {
  location: VentLocation;
  arrangement: VentArrangement;
  section: VentSection;
  /** Long side / short side (1 for round). */
  aspect: number;
  /** Outer footprint of one tube (inner + 2 × wall). */
  outerW: number;
  outerH: number;
  /** Tube centres on the panel, external mm from the top-left corner seen from the front. */
  centres: { x: number; y: number }[];
  /** Tube length inside the box. */
  insideLength: number;
  /** Free space at the inner end (to the opposite panel or a driver behind/in front of it). */
  endClearance: number;
  /** Smallest distance from a tube's outer edge to a side, top or bottom wall (inside). */
  wallDist: number;
  /** Volume the tubes take inside the box, litres (all vents). */
  displacementL: number;
}

export interface FeasiblePoint extends Box {
  /** Vented boxes: the chosen vent placement. */
  vent?: VentPlacement;
  /** Smallest distance (mm) from any range limit, per dimension. */
  slack: Dims;
  /** The dimension closest to one of its limits. */
  tightest: DimKey;
  /** Reason for the limit that dimension is closest to. */
  tightestReason: string;
}
