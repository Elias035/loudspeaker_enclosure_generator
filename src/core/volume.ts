import type { Driver, Project } from './types';
import { filledVolumeBehind } from './driver';
import { baffleOf } from './bounds';

export const MM3_PER_L = 1e6;

export interface DriverDisplacement {
  driverId: string;
  name: string;
  litres: number;
  estimated: boolean;
}

export function driverDisplacement(driver: Driver, baffleThickness: number): DriverDisplacement {
  if (driver.displacementL !== undefined) {
    return { driverId: driver.id, name: driver.name, litres: driver.displacementL, estimated: false };
  }
  // Rough estimate from the driver's outline; real figures come from the datasheet.
  const litres = filledVolumeBehind(driver, baffleThickness) / MM3_PER_L;
  return { driverId: driver.id, name: driver.name, litres, estimated: true };
}

export interface VolumeBreakdown {
  net: number;
  drivers: DriverDisplacement[];
  bracing: number;
  /** Volume the vent tubes take inside the box (bass reflex only). */
  vents: number;
  /** Internal volume the box must enclose. */
  gross: number;
}

/** Net + displacements. `ventL` is the chosen vent's displacement; it depends on the placement, so the caller passes it. */
export function volumeBreakdown(p: Project, ventL = 0): VolumeBreakdown {
  const drivers = p.drivers.map((d) => driverDisplacement(d, baffleOf(p.material)));
  const bracing = p.bracing.mode === 'percent' ? (p.netVolumeL * p.bracing.value) / 100 : p.bracing.value;
  const vents = p.enclosure === 'bassReflex' ? ventL : 0;
  const gross = p.netVolumeL + drivers.reduce((s, d) => s + d.litres, 0) + bracing + vents;
  return { net: p.netVolumeL, drivers, bracing, vents, gross };
}
