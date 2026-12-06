// All lengths in millimetres, all volumes in litres unless the name says otherwise.

export interface Driver {
  id: string;
  name: string;
  /** Hole cut in the baffle. */
  cutoutDia: number;
  /** Outer diameter of the front flange (sits on the baffle's front face). */
  flangeDia: number;
  /** Depth from the baffle's front face to the rearmost point of the driver. */
  mountDepth: number;
  /** Largest diameter of the part inside the box (basket/magnet). Defaults to cutoutDia. */
  basketDia?: number;
  /** Volume the driver displaces inside the box, litres. Estimated when omitted. */
  displacementL?: number;
}

export interface Material {
  /** Thickness of sides, top, bottom and back. */
  panel: number;
  /** Thickness of the front baffle. */
  baffle: number;
}

export type VerticalAlign = 'top' | 'center' | 'bottom';

export interface Layout {
  /** Gap between neighbouring flanges. */
  gap: number;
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

export interface Project {
  name: string;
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

export interface FeasiblePoint extends Box {
  /** Smallest distance (mm) from any range limit, per dimension. */
  slack: Dims;
  /** The dimension closest to one of its limits. */
  tightest: DimKey;
  /** Reason for the limit that dimension is closest to. */
  tightestReason: string;
}
