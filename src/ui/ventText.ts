import type { VentPlacement, VentSpec } from '../core/types';
import { refCount } from '../core/ventTuning';
import { pipeInner, pipeLabel } from '../core/pipes';

const r0 = (v: number) => Math.round(v).toString();

/** Inner size of one vent: `Ø 50` or `64 × 100`. */
export const ventSize = (pl: VentPlacement): string =>
  pl.section.kind === 'round' ? `Ø ${r0(pl.section.dia)}` : `${r0(pl.section.w)} × ${r0(pl.section.h)}`;

/** A standard pipe's inner Ø and area, e.g. `inner Ø 104.6, 85.9 cm²`; else ''. */
export const pipeText = (pl: VentPlacement): string =>
  pl.pipe ? `inner Ø ${(Math.round(pipeInner(pl.pipe) * 10) / 10).toString()}, ${(pl.areaCm2 / pl.centres.length).toFixed(1)} cm²` : '';

const ARR: Record<VentPlacement['arrangement'], string> = {
  single: '',
  side: '2 side by side',
  stacked: '2 stacked',
  apart: '2 apart',
};

/** Which panel(s) form one wall of the airway, e.g. `against bottom panel`. */
function againstText(pl: VentPlacement): string {
  const sides = [...new Set(pl.open.filter(Boolean))];
  if (sides.length === 0) return '';
  return sides.length === 2 ? 'against side panels' : `against ${sides[0]} panel`;
}

/**
 * Short description, e.g. `front, 2 stacked, Ø 50 × 160 mm`, `rear, 64 × 100 × 156 mm, against bottom panel` or
 * `rear, Ø110 pipe × 222 mm, inner Ø 104.6, 85.9 cm²`.
 */
export const describeVent = (pl: VentPlacement): string =>
  [pl.location, ARR[pl.arrangement], `${pl.pipe ? pipeLabel(pl.pipe) : ventSize(pl)} × ${r0(pl.length)} mm`, pipeText(pl), againstText(pl)]
    .filter(Boolean)
    .join(', ');

/** Air velocity and resonance, e.g. `18.0 m/s, f₁ 555 Hz` (velocity only when VmaxR is known). */
export const ventPerformance = (pl: VentPlacement): string =>
  [pl.velocity !== undefined ? `${pl.velocity.toFixed(1)} m/s` : '', pl.resonanceHz ? `f₁ ${r0(pl.resonanceHz)} Hz` : '']
    .filter(Boolean)
    .join(', ');

/**
 * The placed vent as VituixCAD takes it (area per vent, length in cm), e.g. `1 vent, 89.1 cm², 23.1 cm`, when it
 * differs from the vent as set (auto size, or another count), else null.
 */
export function vituixcadVent(pl: VentPlacement, spec: VentSpec): string | null {
  const count = pl.centres.length;
  if (Math.abs(pl.areaCm2 - spec.areaCm2) < 0.05 && Math.abs(pl.length - spec.length) < 0.5 && count === refCount(spec)) return null;
  return `${count} vent${count > 1 ? 's' : ''}, ${(pl.areaCm2 / count).toFixed(1)} cm², ${(pl.length / 10).toFixed(1)} cm`;
}
