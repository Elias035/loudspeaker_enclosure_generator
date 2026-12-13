import type { Driver, Layout, Material, Clearances, VentPlacement } from './types';

/** Key of a driver pair; the same whichever of the two is on top. */
export const pairKey = (a: Driver, b: Driver): string => [a.id, b.id].sort().join('|');

/** Exact gap between the flanges of two neighbouring drivers. */
export const flangeGap = (layout: Layout, a: Driver, b: Driver): number =>
  layout.pairGaps?.[pairKey(a, b)] ?? layout.gap;

export { basketDia } from './driver';
import { bodyOutline, flangeOutline } from './driver';

export interface BaffleRequirements {
  /** Minimum external width set by flanges + side margins. */
  minExtW: number;
  /** Minimum internal width set by baskets (bodies) + clearance. */
  minIntW: number;
  /** Minimum external height set by the driver stack. */
  minExtH: number;
  /** Distance from the external top edge to the first driver centre, at minimum height. */
  firstCentreFromTop: number;
  /** Centre-to-centre distances, from the first driver. */
  centreOffsets: number[];
}

/**
 * What the vertical driver stack demands of the baffle. Vents don't take part: they go wherever there is room.
 * The first/last driver centres also respect the basket fitting inside the box
 * (below the top panel, above the bottom panel), not just the flange margins.
 */
export function baffleRequirements(
  drivers: Driver[],
  layout: Layout,
  material: Material,
  clearances: Clearances,
): BaffleRequirements {
  if (drivers.length === 0) return { minExtW: 0, minIntW: 0, minExtH: 0, firstCentreFromTop: 0, centreOffsets: [] };
  const off = Math.abs(layout.offsetX);
  const t = material.panel;
  const c = clearances.basket;
  const flanges = drivers.map(flangeOutline);
  const bodies = drivers.map(bodyOutline);
  const minExtW = Math.max(...flanges.map((f) => f.w)) + 2 * layout.marginSide + 2 * off;
  const minIntW = Math.max(...bodies.map((b) => b.w)) + 2 * c + 2 * off;

  const centreOffsets = [0];
  for (let i = 1; i < drivers.length; i++) {
    const step = flanges[i - 1].h / 2 + flangeGap(layout, drivers[i - 1], drivers[i]) + flanges[i].h / 2;
    centreOffsets.push(centreOffsets[i - 1] + step);
  }

  const n = drivers.length - 1;
  const top = Math.max(layout.marginTop + flanges[0].h / 2, t + c + bodies[0].h / 2);
  const span = centreOffsets[centreOffsets.length - 1];
  const bottom = Math.max(layout.marginBottom + flanges[n].h / 2, t + c + bodies[n].h / 2);
  return { minExtW, minIntW, minExtH: top + span + bottom, firstCentreFromTop: top, centreOffsets };
}

export interface DriverPosition {
  driver: Driver;
  /** Centre, measured from the baffle's top-left corner seen from the front. */
  x: number;
  y: number;
}

export interface StackPositions {
  drivers: DriverPosition[];
  /** Horizontal centre of the driver column. */
  x: number;
}

/** Baffle height taken from the top and bottom edge, external mm: a front slot's band (see `slotReserve`). */
export interface BaffleReserve {
  top: number;
  bottom: number;
}

/**
 * The band a front slot takes on the baffle: its opening and the panel edge beyond it. Driver position centre centres
 * the drivers on the rest of the baffle. Undefined for any other vent.
 */
export function slotReserve(
  v: Pick<VentPlacement, 'slot' | 'location' | 'open' | 'section'> | undefined,
  m: Material,
): BaffleReserve | undefined {
  if (!v?.slot || v.location !== 'front' || v.section.kind !== 'rect') return undefined;
  const band = m.panel + v.section.h;
  return v.open[0] === 'top' ? { top: band, bottom: 0 } : { top: 0, bottom: band };
}

/**
 * Driver centres on a baffle of the given external size. `reserve`: a front slot's band; Driver position centre
 * centres the drivers on the rest of the baffle (still no higher than the top position).
 */
export function stackPositions(
  drivers: Driver[],
  layout: Layout,
  material: Material,
  clearances: Clearances,
  extW: number,
  extH: number,
  reserve?: BaffleReserve,
): StackPositions {
  const req = baffleRequirements(drivers, layout, material, clearances);
  const spare = Math.max(0, extH - req.minExtH);
  const centre = reserve
    ? Math.min(spare, reserve.top + Math.max(0, extH - reserve.top - reserve.bottom - req.minExtH) / 2)
    : spare / 2;
  const shift = layout.align === 'center' ? centre : layout.align === 'auto' ? Math.min(spare, Math.max(0, layout.shift ?? 0)) : 0;
  const x = extW / 2 + layout.offsetX;
  return {
    x,
    drivers: drivers.map((driver, i) => ({ driver, x, y: req.firstCentreFromTop + shift + req.centreOffsets[i] })),
  };
}

/** Driver centres on a baffle of the given external size. */
export function driverPositions(
  drivers: Driver[],
  layout: Layout,
  material: Material,
  clearances: Clearances,
  extW: number,
  extH: number,
  reserve?: BaffleReserve,
): DriverPosition[] {
  return stackPositions(drivers, layout, material, clearances, extW, extH, reserve).drivers;
}

/** The project with the drivers shifted (Driver position auto; other positions ignore it). */
export const withShift = <P extends { layout: Layout }>(p: P, shift: number | undefined): P =>
  shift === undefined ? p : { ...p, layout: { ...p.layout, shift } };
