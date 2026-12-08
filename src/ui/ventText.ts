import type { VentPlacement } from '../core/types';

const r0 = (v: number) => Math.round(v).toString();

/** Inner size of one vent: `Ø 50` or `64 × 100`. */
export const ventSize = (pl: VentPlacement): string =>
  pl.section.kind === 'round' ? `Ø ${r0(pl.section.dia)}` : `${r0(pl.section.w)} × ${r0(pl.section.h)}`;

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

/** Short description, e.g. `front, 2 stacked, Ø 50 × 160 mm` or `rear, 64 × 100 × 156 mm, against bottom panel`. */
export const describeVent = (pl: VentPlacement): string =>
  [pl.location, ARR[pl.arrangement], `${ventSize(pl)} × ${r0(pl.length)} mm`, againstText(pl)].filter(Boolean).join(', ');
