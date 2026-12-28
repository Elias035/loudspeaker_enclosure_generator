import type { Driver, DriverShapeKind } from './types';

/**
 * Driver outline behind the baffle front face, as a solid of revolution made of straight segments
 * (z = depth from the baffle front face, r = radius). Everything that needs the driver's shape inside the box
 * (displacement estimate, vent clearance, drawings) goes through this, so new shape kinds only add a profile.
 * A box body is one segment with r = half its height: right for the side view, not for volumes or clearances
 * (filledVolumeBehind and bodyDepthNear handle it apart).
 */
export interface ProfileSeg {
  z0: number;
  z1: number;
  r0: number;
  r1: number;
  /** Part of the segment's volume the driver actually fills (open basket vs solid magnet). Rough. */
  fill: number;
}

/**
 * Part of each segment's envelope the driver fills. Calibrated against Scan-Speak's published "Cabinet Displacement
 * Volume" (measured from the flange underside), with the outlines taken from the same datasheets' drawings:
 * - basket + magnet: nine cone drivers, 10 to 32 cm (10F/8424G00 … 32W/4878T00), fit within ±10 %
 *   (the 10 cm one +20 %). An open basket fills about a quarter of its cone-shaped envelope; the motor is nearly solid.
 * - cylinder: for drivers with a sealed back (dome tweeters, compression drivers, AMTs, closed-back midranges). With no
 *   open space inside, the body counts as solid: 1.0 of its cylinder. (Two dome tweeters, D2608/913000 and
 *   R2904/700000, publish 1.05 and 0.65.) An open-back cone driver is a cone: its basket is mostly air.
 * - box: a sealed rectangular body (AMTs, ribbons), solid like a cylinder.
 * Data and fit: docs/DISPLACEMENT_CALIBRATION.md.
 */
export const FILL = { cylinder: 1, box: 1, basket: 0.25, magnet: 0.9 } as const;

export const shapeOf = (d: Driver): DriverShapeKind => d.shape ?? 'cylinder';
export const isBox = (d: Driver): boolean => shapeOf(d) === 'box';
export const isRectFlange = (d: Driver): boolean => d.flange === 'rect';
/** Round body (cone or cylinder): its largest Ø inside the box. */
export const basketDia = (d: Driver): number => d.basketDia ?? d.cutoutDia ?? 0;
/** Default magnet: 70 % of the basket Ø, 45 % of the mounting depth (medians of the calibration drivers). */
export const magnetDia = (d: Driver): number => Math.min(d.magnetDia ?? Math.round(basketDia(d) * 0.7), basketDia(d));
export const magnetDepth = (d: Driver): number => Math.min(d.magnetDepth ?? Math.round(d.mountDepth * 0.45), d.mountDepth);

/**
 * A footprint on the baffle plane, centred on the driver axis: a rectangle w × h (as mounted) with corners rounded
 * by r. A circle of Ø D is { w: D, h: D, r: D / 2 }, so round and rectangular parts share every calculation.
 */
export interface Outline {
  w: number;
  h: number;
  r: number;
}

const circle = (dia: number): Outline => ({ w: dia, h: dia, r: dia / 2 });

/** The front flange (on the baffle's front face). */
export function flangeOutline(d: Driver): Outline {
  if (!isRectFlange(d)) return circle(d.flangeDia ?? 0);
  const w = d.flangeW ?? 0;
  const h = d.flangeH ?? 0;
  return { w, h, r: Math.min(Math.max(0, d.flangeCornerR ?? 0), Math.min(w, h) / 2) };
}

/** The hole in the baffle: rectangular for a box body, else round. */
export const cutoutOutline = (d: Driver): Outline =>
  isBox(d) ? { w: d.cutoutW ?? 0, h: d.cutoutH ?? 0, r: 0 } : circle(d.cutoutDia ?? 0);

/** The largest section of the part inside the box (basket, or the whole body). */
export function bodyOutline(d: Driver): Outline {
  if (!isBox(d)) return circle(basketDia(d));
  const c = cutoutOutline(d);
  return { w: d.bodyW ?? c.w, h: d.bodyH ?? c.h, r: 0 };
}

/** The same driver turned a quarter turn on the baffle: widths and heights swapped (round parts are unchanged). */
export function rotated(d: Driver): Driver {
  return { ...d, flangeW: d.flangeH, flangeH: d.flangeW, cutoutW: d.cutoutH, cutoutH: d.cutoutW, bodyW: d.bodyH, bodyH: d.bodyW };
}

/** An axis-aligned rectangle on the baffle plane. */
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Distance from a point to a rectangle (0 inside). */
export function rectDist(r: Rect, x: number, y: number): number {
  return Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1));
}

/** Gap between two rectangles (0 when they touch or overlap). */
export function rectGap(a: Rect, b: Rect): number {
  return Math.hypot(Math.max(a.x0 - b.x1, 0, b.x0 - a.x1), Math.max(a.y0 - b.y1, 0, b.y0 - a.y1));
}

/**
 * Gap from an outline centred at (cx, cy) to a rectangle: the gap to its straight core (the outline shrunk by r) less
 * r. Negative when they overlap (by how deep), so a gap of 0 still means touching, never overlapping.
 */
export function outlineGap(o: Outline, cx: number, cy: number, rect: Rect): number {
  const hw = Math.max(0, o.w / 2 - o.r);
  const hh = Math.max(0, o.h / 2 - o.r);
  const core = { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh };
  const ox = Math.min(rect.x1 - core.x0, core.x1 - rect.x0);
  const oy = Math.min(rect.y1 - core.y0, core.y1 - rect.y0);
  if (ox > 0 && oy > 0) return -Math.min(ox, oy) - o.r;
  return rectGap(rect, core) - o.r;
}

/**
 * Deepest point (from the front face) where the driver body, centred at (cx, cy), comes within `c` of a rectangle;
 * 0 when it never does.
 */
export function bodyDepthNear(d: Driver, cx: number, cy: number, rect: Rect, c: number): number {
  if (isBox(d)) return outlineGap(bodyOutline(d), cx, cy, rect) < c ? Math.max(0, d.mountDepth) : 0;
  return depthAtRadius(d, rectDist(rect, cx, cy) - c);
}

export function driverProfile(d: Driver): ProfileSeg[] {
  const D = Math.max(0, d.mountDepth);
  if (isBox(d)) {
    const h = bodyOutline(d).h / 2;
    return [{ z0: 0, z1: D, r0: h, r1: h, fill: FILL.box }];
  }
  const R = basketDia(d) / 2;
  if (shapeOf(d) === 'cylinder') return [{ z0: 0, z1: D, r0: R, r1: R, fill: FILL.cylinder }];
  const rm = magnetDia(d) / 2;
  const zm = D - magnetDepth(d);
  const segs: ProfileSeg[] = [];
  if (zm > 0) segs.push({ z0: 0, z1: zm, r0: R, r1: rm, fill: FILL.basket });
  segs.push({ z0: Math.max(0, zm), z1: D, r0: rm, r1: rm, fill: FILL.magnet });
  return segs;
}

/** Outline points (z, r) from the front face to the rear, for drawing (a side view: r is half the height). */
export function profileOutline(d: Driver): [number, number][] {
  const pts: [number, number][] = [];
  for (const s of driverProfile(d)) pts.push([s.z0, s.r0], [s.z1, s.r1]);
  return pts;
}

/** Profiles worked out once per driver object (they are never changed in place): the vent search asks for them a lot. */
const profiles = new WeakMap<Driver, ProfileSeg[]>();

/** Round body: deepest point (from the front face) where the outline reaches out to radius `rho`; 0 when it never does. */
export function depthAtRadius(d: Driver, rho: number): number {
  let deepest = 0;
  let profile = profiles.get(d);
  if (!profile) profiles.set(d, (profile = driverProfile(d)));
  for (const s of profile) {
    if (Math.max(s.r0, s.r1) < rho) continue;
    if (s.r1 >= rho) deepest = Math.max(deepest, s.z1);
    else deepest = Math.max(deepest, s.z0 + ((s.z1 - s.z0) * (s.r0 - rho)) / (s.r0 - s.r1));
  }
  return deepest;
}

/** Volume (mm³) the driver fills behind depth `fromZ` (the baffle's back face), fill factors applied. */
export function filledVolumeBehind(d: Driver, fromZ: number): number {
  if (isBox(d)) {
    const b = bodyOutline(d);
    return b.w * b.h * Math.max(0, d.mountDepth - Math.max(0, fromZ)) * FILL.box;
  }
  let v = 0;
  for (const s of driverProfile(d)) {
    const a = Math.max(s.z0, fromZ);
    if (s.z1 <= a) continue;
    const at = (z: number) => (s.z1 === s.z0 ? s.r0 : s.r0 + ((s.r1 - s.r0) * (z - s.z0)) / (s.z1 - s.z0));
    const ra = at(a);
    const rb = s.r1;
    v += ((Math.PI * (s.z1 - a)) / 3) * (ra * ra + ra * rb + rb * rb) * s.fill;
  }
  return v;
}
