import type { Pipe } from './types';

/**
 * Standard drain pipes for round vents (Snap Ø): outer Ø and wall as sold, mm. Smallest first.
 * - 32…160: PP "HT" soil and waste pipe, EN 1451-1 (Ostendorf HT datasheet: 32 × 1.8 … 160 × 3.9).
 * - 200: PVC-U "KG" sewer pipe, EN 1401-1 SN4 (Pipelife catalogue: 200 × 4.9).
 * Not editable yet (see docs/plans/WISHLIST.md).
 */
export const PIPES: Pipe[] = [
  { od: 32, wall: 1.8 },
  { od: 40, wall: 1.8 },
  { od: 50, wall: 1.8 },
  { od: 75, wall: 1.9 },
  { od: 90, wall: 2.2 },
  { od: 110, wall: 2.7 },
  { od: 125, wall: 3.1 },
  { od: 160, wall: 3.9 },
  { od: 200, wall: 4.9 },
];

/** Inner Ø of a pipe, mm. */
export const pipeInner = (pipe: Pipe): number => pipe.od - 2 * pipe.wall;

/** Inner area of one pipe, mm². */
export const pipeArea = (pipe: Pipe): number => (Math.PI * pipeInner(pipe) ** 2) / 4;

/** The pipe with this outer Ø, if it is in the table. */
export const pipeByOd = (od: number): Pipe | undefined => PIPES.find((x) => x.od === od);

/** How it is sold, e.g. `Ø110 pipe`. */
export const pipeLabel = (pipe: Pipe): string => `Ø${pipe.od} pipe`;
