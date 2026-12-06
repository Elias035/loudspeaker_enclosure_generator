import type { Driver, Project } from './types';
import { basketDia } from './layout';

export const MM3_PER_L = 1e6;

/**
 * Fraction of the cylinder (basket diameter × depth behind the baffle) that a driver
 * actually fills. Rough, deliberately on the generous side; real figures come from
 * the datasheet.
 */
export const DISPLACEMENT_FILL_FACTOR = 0.4;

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
  const depthInside = Math.max(0, driver.mountDepth - baffleThickness);
  const r = basketDia(driver) / 2;
  const litres = (Math.PI * r * r * depthInside * DISPLACEMENT_FILL_FACTOR) / MM3_PER_L;
  return { driverId: driver.id, name: driver.name, litres, estimated: true };
}

export interface VolumeBreakdown {
  net: number;
  drivers: DriverDisplacement[];
  bracing: number;
  /** Internal volume the box must enclose. */
  gross: number;
}

export function volumeBreakdown(p: Project): VolumeBreakdown {
  const drivers = p.drivers.map((d) => driverDisplacement(d, p.material.baffle));
  const bracing = p.bracing.mode === 'percent' ? (p.netVolumeL * p.bracing.value) / 100 : p.bracing.value;
  const gross = p.netVolumeL + drivers.reduce((s, d) => s + d.litres, 0) + bracing;
  return { net: p.netVolumeL, drivers, bracing, gross };
}
