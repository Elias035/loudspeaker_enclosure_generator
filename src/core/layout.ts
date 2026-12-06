import type { Driver, Layout, Material, Clearances } from './types';

export const basketDia = (d: Driver): number => d.basketDia ?? d.cutoutDia;

export interface BaffleRequirements {
  /** Minimum external width set by flanges + side margins. */
  minExtW: number;
  /** Minimum internal width set by baskets + clearance. */
  minIntW: number;
  /** Minimum external height set by the driver stack. */
  minExtH: number;
  /** Distance from the external top edge to the first driver centre, at minimum height. */
  firstCentreFromTop: number;
  /** Centre-to-centre distances, from the first driver. */
  centreOffsets: number[];
}

/**
 * What the vertical driver stack demands of the baffle.
 * The first/last driver centres also respect the basket fitting inside the box
 * (below the top panel, above the bottom panel), not just the flange margins.
 */
export function baffleRequirements(
  drivers: Driver[],
  layout: Layout,
  material: Material,
  clearances: Clearances,
): BaffleRequirements {
  if (drivers.length === 0) {
    return { minExtW: 0, minIntW: 0, minExtH: 0, firstCentreFromTop: 0, centreOffsets: [] };
  }
  const off = Math.abs(layout.offsetX);
  const t = material.panel;
  const c = clearances.basket;

  const minExtW = Math.max(...drivers.map((d) => d.flangeDia)) + 2 * layout.marginSide + 2 * off;
  const minIntW = Math.max(...drivers.map(basketDia)) + 2 * c + 2 * off;

  const centreOffsets = [0];
  for (let i = 1; i < drivers.length; i++) {
    const step = drivers[i - 1].flangeDia / 2 + layout.gap + drivers[i].flangeDia / 2;
    centreOffsets.push(centreOffsets[i - 1] + step);
  }

  const first = drivers[0];
  const last = drivers[drivers.length - 1];
  const top = Math.max(layout.marginTop + first.flangeDia / 2, t + c + basketDia(first) / 2);
  const bottom = Math.max(layout.marginBottom + last.flangeDia / 2, t + c + basketDia(last) / 2);
  const span = centreOffsets[centreOffsets.length - 1];

  return { minExtW, minIntW, minExtH: top + span + bottom, firstCentreFromTop: top, centreOffsets };
}

export interface DriverPosition {
  driver: Driver;
  /** Centre, measured from the baffle's top-left corner seen from the front. */
  x: number;
  y: number;
}

/** Driver centres on a baffle of the given external size. */
export function driverPositions(
  drivers: Driver[],
  layout: Layout,
  material: Material,
  clearances: Clearances,
  extW: number,
  extH: number,
): DriverPosition[] {
  const req = baffleRequirements(drivers, layout, material, clearances);
  const spare = Math.max(0, extH - req.minExtH);
  const shift = layout.align === 'top' ? 0 : layout.align === 'center' ? spare / 2 : spare;
  const x = extW / 2 + layout.offsetX;
  return drivers.map((driver, i) => ({
    driver,
    x,
    y: req.firstCentreFromTop + shift + req.centreOffsets[i],
  }));
}
