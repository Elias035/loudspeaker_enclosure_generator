import type { VentFold, VentPlacement, VentSpec } from '../core/types';
import { refCount } from '../core/ventTuning';
import { builtLength, pipeInner, pipeLabel } from '../core/pipes';
import { leg2Socket } from '../core/ventLegs';
import type { JetHint } from '../core/ventJet';

const r0 = (v: number) => Math.round(v).toString();
const mm = (v: number) => (Math.round(v * 10) / 10).toString();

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
  if (pl.slot) return `slot along ${pl.open[0]} panel`;
  const sides = [...new Set(pl.open.filter(Boolean))];
  if (sides.length === 0) return '';
  return sides.length === 2 ? 'against side panels' : `against ${sides[0]} panel`;
}

/** `90° up`, `U-turn left and right` (a pair turning apart). */
export const foldText = (f: VentFold): string => `${f.angle === 90 ? '90°' : 'U-turn'} ${[...new Set(f.dirs)].join(' and ')}`;

/** The pipe bend(s) of a fold, e.g. `long bend (R 220 mm)`, `2 short bends (R 57 mm)`. */
export const bendText = (f: VentFold): string => {
  if (!f.bend) return '';
  const one = `${f.bend.kind} bend`;
  return `${f.angle === 90 ? one : `2 ${one}s`} (R ${mm(f.bend.z)} mm)`;
};

/** A piece of pipe of a folded vent: its length to cut, mm, and what it is. */
export interface PipePiece {
  mm: number;
  name: string;
}

/**
 * What to cut for one vent folded through pipe bends. Leg 1's pipe goes from the panel's face to the bottom of the bend's
 * socket. Leg 2: a pipe in the bend's other socket (long); a short bend's own plain end, cut by `cut` mm, or with a pipe
 * pushed on by its own socket (`socketed`: its length without that socket). Two long bends are joined by a piece in both.
 */
export function pipePieces(v: VentPlacement): { pieces: PipePiece[]; cut?: number; socketed?: true } | null {
  const f = v.fold;
  if (!f?.bend) return null;
  const { z, plain } = f.bend;
  const leg1 = { mm: v.length - f.leg2 - (f.spacing ?? 0) - z, name: 'leg 1' };
  if (plain === undefined) {
    const joint = f.spacing === undefined ? [] : [{ mm: f.spacing - 2 * z, name: 'between the bends' }];
    return { pieces: [leg1, ...joint, { mm: f.leg2 - z, name: 'leg 2' }] };
  }
  if (!leg2Socket(f.bend, f.leg2)) return { pieces: [leg1], cut: plain - f.leg2 };
  return { pieces: [leg1, { mm: f.leg2 - plain, name: 'leg 2' }], socketed: true };
}

/**
 * Short description, e.g. `front, 2 stacked, Ø 50 × 160 mm`, `rear, 64 × 100 × 156 mm, against bottom panel` or
 * `rear, Ø110 pipe × 222 mm, inner Ø 104.6, 85.9 cm²` or `front, 236 × 21 × 150 mm, slot along bottom panel`. A folded
 * vent says so after its length (along the centre line): `front, Ø 50 × 320 mm, 90° up`.
 */
export const describeVent = (pl: VentPlacement): string =>
  [
    pl.location,
    ARR[pl.arrangement],
    `${pl.pipe ? pipeLabel(pl.pipe) : ventSize(pl)} × ${r0(builtLength(pl))} mm`,
    pl.fold ? foldText(pl.fold) : '',
    pipeText(pl),
    againstText(pl),
  ]
    .filter(Boolean)
    .join(', ');

/** Air velocity and resonance, e.g. `18.0 m/s, f₁ 555 Hz` (velocity only when VmaxR is known). */
export const ventPerformance = (pl: VentPlacement): string =>
  [pl.velocity !== undefined ? `${pl.velocity.toFixed(1)} m/s` : '', pl.resonanceHz ? `f₁ ${r0(pl.resonanceHz)} Hz` : '']
    .filter(Boolean)
    .join(', ');

/**
 * The placed vent as VituixCAD takes it (number of vents, area per vent, length in cm: the straight, sharp-ended tube
 * with the same effective length), when it differs from the vent as set (free size, or another count), else null.
 */
export function vituixcadVent(pl: VentPlacement, spec: VentSpec): { count: number; areaCm2: number; lengthCm: number } | null {
  const count = pl.centres.length;
  if (Math.abs(pl.areaCm2 - spec.areaCm2) < 0.05 && Math.abs(pl.sharpLength - spec.length) < 0.5 && count === refCount(spec)) return null;
  return { count, areaCm2: pl.areaCm2 / count, lengthCm: pl.sharpLength / 10 };
}

/** A voltage, two figures: `9.8 V`, `15 V`. */
const volts = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)} V`;

/** A jet threshold as an input level: `above 9.8 V`, or `at the set input` when the set input already passes it. */
export const jetAt = (j: JetHint, v: number): string => (v <= j.inputV * (1 + 1e-9) ? 'at the set input' : `above ${volts(v)}`);
