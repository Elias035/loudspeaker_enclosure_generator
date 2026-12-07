import type { Driver, Layout, Material, Clearances } from './types';

/** Key of a driver pair; the same whichever of the two is on top. */
export const pairKey = (a: Driver, b: Driver): string => [a.id, b.id].sort().join('|');

/** Exact gap between the flanges of two neighbouring drivers. */
export const flangeGap = (layout: Layout, a: Driver, b: Driver): number =>
  layout.pairGaps?.[pairKey(a, b)] ?? layout.gap;

export { basketDia } from './driver';
import { basketDia } from './driver';

/** A row of vents on the front baffle, placed below the driver stack (outer footprint). */
export interface StackRow {
  w: number;
  h: number;
  /** Least distance from the row to each side edge, external mm (panel + vent clearance). */
  sideMin?: number;
  /** Least distance from the row to the bottom edge, external mm. */
  bottomMin?: number;
  /** Gap between the bottom driver's flange and the row. Defaults to `layout.gap`. */
  flangeGap?: number;
}

export interface BaffleRequirements {
  /** Minimum external width set by flanges (and a front vent row) + side margins. */
  minExtW: number;
  /** Minimum internal width set by baskets (and a front vent row) + clearance. */
  minIntW: number;
  /** Minimum external height set by the driver stack (and a front vent row). */
  minExtH: number;
  /** Distance from the external top edge to the first driver centre, at minimum height. */
  firstCentreFromTop: number;
  /** Centre-to-centre distances, from the first driver. */
  centreOffsets: number[];
  /** Front vent row: distance from the external top edge to the row's top, at minimum height. */
  rowTop?: number;
}

/**
 * What the vertical driver stack demands of the baffle.
 * The first/last driver centres also respect the basket fitting inside the box
 * (below the top panel, above the bottom panel), not just the flange margins.
 * An optional front vent row sits `row.flangeGap` (default `layout.gap`) below the bottom flange and stays clear
 * of the bottom panel.
 */
export function baffleRequirements(
  drivers: Driver[],
  layout: Layout,
  material: Material,
  clearances: Clearances,
  row?: StackRow,
): BaffleRequirements {
  const off = Math.abs(layout.offsetX);
  const t = material.panel;
  const c = clearances.basket;
  const rowBottom = row?.bottomMin ?? Math.max(layout.marginBottom, t + c);
  const rowExtW = row ? row.w + 2 * (row.sideMin ?? layout.marginSide) + 2 * off : 0;
  const rowIntW = row && row.sideMin === undefined ? row.w + 2 * c + 2 * off : 0;

  if (drivers.length === 0) {
    if (!row) return { minExtW: 0, minIntW: 0, minExtH: 0, firstCentreFromTop: 0, centreOffsets: [] };
    const rowTop = Math.max(layout.marginTop, t + c);
    return {
      minExtW: rowExtW,
      minIntW: rowIntW,
      minExtH: rowTop + row.h + rowBottom,
      firstCentreFromTop: 0,
      centreOffsets: [],
      rowTop,
    };
  }

  const minExtW = Math.max(rowExtW, Math.max(...drivers.map((d) => d.flangeDia)) + 2 * layout.marginSide + 2 * off);
  const minIntW = Math.max(rowIntW, Math.max(...drivers.map(basketDia)) + 2 * c + 2 * off);

  const centreOffsets = [0];
  for (let i = 1; i < drivers.length; i++) {
    const step = drivers[i - 1].flangeDia / 2 + flangeGap(layout, drivers[i - 1], drivers[i]) + drivers[i].flangeDia / 2;
    centreOffsets.push(centreOffsets[i - 1] + step);
  }

  const first = drivers[0];
  const last = drivers[drivers.length - 1];
  const top = Math.max(layout.marginTop + first.flangeDia / 2, t + c + basketDia(first) / 2);
  const span = centreOffsets[centreOffsets.length - 1];

  if (row) {
    const rowTop = top + span + last.flangeDia / 2 + (row.flangeGap ?? layout.gap);
    return { minExtW, minIntW, minExtH: rowTop + row.h + rowBottom, firstCentreFromTop: top, centreOffsets, rowTop };
  }
  const bottom = Math.max(layout.marginBottom + last.flangeDia / 2, t + c + basketDia(last) / 2);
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
  /** Top of the front vent row, when one was given. */
  rowTop?: number;
}

/** Driver centres (and the front vent row) on a baffle of the given external size. */
export function stackPositions(
  drivers: Driver[],
  layout: Layout,
  material: Material,
  clearances: Clearances,
  extW: number,
  extH: number,
  row?: StackRow,
): StackPositions {
  const req = baffleRequirements(drivers, layout, material, clearances, row);
  const spare = Math.max(0, extH - req.minExtH);
  const shift = layout.align === 'center' ? spare / 2 : 0;
  const x = extW / 2 + layout.offsetX;
  return {
    x,
    drivers: drivers.map((driver, i) => ({ driver, x, y: req.firstCentreFromTop + shift + req.centreOffsets[i] })),
    rowTop: req.rowTop !== undefined ? req.rowTop + shift : undefined,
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
  row?: StackRow,
): DriverPosition[] {
  return stackPositions(drivers, layout, material, clearances, extW, extH, row).drivers;
}
