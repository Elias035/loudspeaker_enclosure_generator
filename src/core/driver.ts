import type { Driver, DriverShapeKind } from './types';

/**
 * Driver outline behind the baffle front face, as a solid of revolution made of straight segments
 * (z = depth from the baffle front face, r = radius). Everything that needs the driver's shape inside the box
 * (displacement estimate, vent clearance, drawings) goes through this, so new shape kinds only add a profile.
 */
export interface ProfileSeg {
  z0: number;
  z1: number;
  r0: number;
  r1: number;
  /** Part of the segment's volume the driver actually fills (open basket vs solid magnet). Rough. */
  fill: number;
}

/** Fill factors: a cylinder is only an outer envelope; a basket is mostly open; a magnet is nearly solid. */
export const FILL = { cylinder: 0.4, basket: 0.5, magnet: 0.9 } as const;

export const shapeOf = (d: Driver): DriverShapeKind => d.shape ?? 'cylinder';
export const basketDia = (d: Driver): number => d.basketDia ?? d.cutoutDia;
/** Default magnet: 60 % of the basket Ø, 45 % of the mounting depth. */
export const magnetDia = (d: Driver): number => Math.min(d.magnetDia ?? Math.round(basketDia(d) * 0.6), basketDia(d));
export const magnetDepth = (d: Driver): number => Math.min(d.magnetDepth ?? Math.round(d.mountDepth * 0.45), d.mountDepth);

export function driverProfile(d: Driver): ProfileSeg[] {
  const R = basketDia(d) / 2;
  const D = Math.max(0, d.mountDepth);
  if (shapeOf(d) === 'cylinder') return [{ z0: 0, z1: D, r0: R, r1: R, fill: FILL.cylinder }];
  const rm = magnetDia(d) / 2;
  const zm = D - magnetDepth(d);
  const segs: ProfileSeg[] = [];
  if (zm > 0) segs.push({ z0: 0, z1: zm, r0: R, r1: rm, fill: FILL.basket });
  segs.push({ z0: Math.max(0, zm), z1: D, r0: rm, r1: rm, fill: FILL.magnet });
  return segs;
}

/** Outline points (z, r) from the front face to the rear, for drawing. */
export function profileOutline(d: Driver): [number, number][] {
  const pts: [number, number][] = [];
  for (const s of driverProfile(d)) pts.push([s.z0, s.r0], [s.z1, s.r1]);
  return pts;
}

/** Deepest point (from the front face) where the outline reaches out to radius `rho`; 0 when it never does. */
export function depthAtRadius(d: Driver, rho: number): number {
  let deepest = 0;
  for (const s of driverProfile(d)) {
    if (Math.max(s.r0, s.r1) < rho) continue;
    if (s.r1 >= rho) deepest = Math.max(deepest, s.z1);
    else deepest = Math.max(deepest, s.z0 + ((s.z1 - s.z0) * (s.r0 - rho)) / (s.r0 - s.r1));
  }
  return deepest;
}

/** Volume (mm³) the driver fills behind depth `fromZ` (the baffle's back face), fill factors applied. */
export function filledVolumeBehind(d: Driver, fromZ: number): number {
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
