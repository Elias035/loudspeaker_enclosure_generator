import type { VentPlacement } from '../core/types';

const r0 = (v: number) => Math.round(v).toString();

/** Inner size of one vent: `Ø 50` or `64 × 100`. */
export const ventSize = (pl: VentPlacement): string =>
  pl.section.kind === 'round' ? `Ø ${r0(pl.section.dia)}` : `${r0(pl.section.w)} × ${r0(pl.section.h)}`;

const ARR: Record<VentPlacement['arrangement'], string> = { single: '', side: '2 side by side', stacked: '2 stacked' };

/** Short description, e.g. `front, 2 stacked, Ø 50 mm`. */
export const describeVent = (pl: VentPlacement): string =>
  [pl.location, ARR[pl.arrangement], `${ventSize(pl)} mm`].filter(Boolean).join(', ');
