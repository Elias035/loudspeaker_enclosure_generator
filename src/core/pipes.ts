import type { BendKind, Pipe, PipeBend, Project, VentPlacement } from './types';

/**
 * Standard drain pipes, which every round vent is made of, as text: one pipe per line, `outer Ø × wall` as sold, mm; `#` starts
 * a comment. The user can replace it in the Rules card (Project.pipeTable; empty = this). After the pipe, its 90° bends
 * (`PipeBend`), each after a `|`:
 * - `short z, socket Ø × depth, plain end`: corner point to the bottom of the socket, the socket's outer Ø and depth, and
 *   corner point to the end of the plain end. Left out: in proportion to the Ø (`ownShort`).
 * - `long z, socket Ø × depth`: a socket at both ends. Left out: the pipe has none.
 * Sources of the default:
 * - 32…160: PP "HT" soil and waste pipe, EN 1451-1 (Ostendorf HT datasheet: 32 × 1.8 … 160 × 3.9).
 * - 200: PVC-U "KG" sewer pipe, EN 1401-1 SN4 (Pipelife catalogue: 200 × 4.9).
 * - Short bends: Ostendorf HT catalogue, HTB 87° (z = z1, plain end = z2 + l1; sockets from its pipe table: D, t); 200:
 *   Ostendorf KG catalogue, KGB 87° (z1, l1).
 * - Long bends: FIP PVC-U catalogue, SIV 90° long radius bend, R = 2d (Z, E, L); 160: Georg Fischer datasheet 21 00 01.
 *   Neither lists one for 125 or 200.
 * Drain bends turn 87°, not 90°. See docs/VENT_REQUIREMENTS.md §8.
 */
export const DEFAULT_PIPE_TABLE = `# PP "HT" soil and waste pipe, EN 1451-1
32 × 1.8 | short 19, 44 × 40, 65 | long 65.5, 41 × 22
40 × 1.8 | short 23, 53 × 55, 68 | long 80.5, 50 × 26
50 × 1.8 | short 28, 63 × 56, 77 | long 100.5, 61 × 31
75 × 1.9 | short 40, 88 × 61, 94 | long 150, 94 × 44
90 × 2.2 | short 46, 105 × 58, 103 | long 180, 113 × 51
110 × 2.7 | short 57, 125 × 76, 119 | long 220, 137 × 61
125 × 3.1 | short 65, 143 × 82, 135
160 × 3.9 | short 83, 181 × 90, 169 | long 320, 192 × 86
# PVC-U "KG" sewer pipe, EN 1401-1 SN4
200 × 4.9 | short 105, 225 × 106, 204
`;

export interface PipeTable {
  /** The pipes, smallest first, one per outer Ø. */
  pipes: Pipe[];
  /** Lines that aren't a pipe, e.g. `line 3: wall must be less than half the outer Ø`. */
  problems: string[];
}

const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const LINE = new RegExp(String.raw`^Ø?\s*${NUM}\s*(?:[×xX*]|\s)\s*${NUM}$`);
const SOCKET = String.raw`${NUM}\s*,\s*Ø?\s*${NUM}\s*[×xX*]\s*${NUM}`;
const SHORT = new RegExp(String.raw`^short\s+${SOCKET}\s*,\s*${NUM}$`, 'i');
const LONG = new RegExp(String.raw`^long\s+${SOCKET}$`, 'i');
const num = (s: string) => Number(s.replace(',', '.'));

/** The short bend of a pipe whose line gives none: the default table's proportions. */
const ownShort = (od: number): PipeBend => ({ z: 0.52 * od, socketDia: 1.15 * od, socketDepth: 0.65 * od, plain: 1.08 * od });

/** One bend of a pipe line, or why it isn't one. */
function parseBend(part: string, od: number): { kind: BendKind; bend: PipeBend } | string {
  const [s, l] = [SHORT.exec(part), LONG.exec(part)];
  const m = s ?? l;
  if (!m) return `“${part}” is not short z, socket Ø × depth, plain end or long z, socket Ø × depth`;
  const [z, socketDia, socketDepth, plain] = m.slice(1).map(num);
  const kind = s ? 'short' : 'long';
  if (z < od / 2) return `${kind} bend: z must be at least half the outer Ø`;
  if (socketDia < od) return `${kind} bend: the socket must be wider than the pipe`;
  if (s && plain < z) return 'short bend: the plain end must reach at least as far as z';
  return { kind, bend: { z, socketDia, socketDepth, ...(s ? { plain } : {}) } };
}

/** Reads a pipe table (see DEFAULT_PIPE_TABLE). Lines that aren't a pipe are skipped and listed in `problems`. */
export function parsePipeTable(text: string): PipeTable {
  const pipes: Pipe[] = [];
  const problems: string[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) return;
    const [size, ...parts] = line.split('|').map((x) => x.trim());
    const m = LINE.exec(size);
    const bad = (why: string) => problems.push(`line ${i + 1}: ${why}`);
    if (!m) return bad(`“${size}” is not outer Ø × wall`);
    const [od, wall] = [m[1], m[2]].map(num);
    if (!(od > 0) || !(wall > 0)) return bad('outer Ø and wall must be more than 0');
    if (2 * wall >= od) return bad('wall must be less than half the outer Ø');
    if (pipes.some((x) => x.od === od)) return bad(`Ø${od} is already listed`);
    const pipe: Pipe = { od, wall, short: ownShort(od) };
    for (const part of parts) {
      const b = parseBend(part, od);
      if (typeof b === 'string') return bad(b);
      pipe[b.kind] = b.bend;
    }
    pipes.push(pipe);
  });
  pipes.sort((a, b) => a.od - b.od);
  return { pipes, problems };
}

let cache: { text: string; table: PipeTable } | undefined;

/** The project's pipe table (its own, else the default), read once per text. */
export function pipeTableOf(p: Pick<Project, 'pipeTable'>): PipeTable {
  const text = p.pipeTable ?? DEFAULT_PIPE_TABLE;
  if (cache?.text !== text) cache = { text, table: parsePipeTable(text) };
  return cache.table;
}

/** The project's standard pipes, smallest first. */
export const pipesOf = (p: Pick<Project, 'pipeTable'>): Pipe[] => pipeTableOf(p).pipes;

/** Inner Ø of a pipe, mm. */
export const pipeInner = (pipe: Pipe): number => pipe.od - 2 * pipe.wall;

/** Inner area of one pipe, mm². */
export const pipeArea = (pipe: Pipe): number => (Math.PI * pipeInner(pipe) ** 2) / 4;

/** The project's pipe with this outer Ø, if it is in its table. */
export const pipeByOd = (p: Pick<Project, 'pipeTable'>, od: number): Pipe | undefined => pipesOf(p).find((x) => x.od === od);

/** The kinds of bend a pipe has, preferred (least flow loss) first. */
export const bendKinds = (pipe: Pipe): BendKind[] => (pipe.long ? ['long', 'short'] : ['short']);

/** How much shorter the way through a bend's arc is than through its corner point, mm. */
export const arcSaving = (b: PipeBend): number => (2 - Math.PI / 2) * b.z;

/**
 * Length to build along the real centre line, mm: from the panel face to the inner opening, through a pipe bend's arc
 * (`length` runs through its corner point).
 */
export const builtLength = (v: Pick<VentPlacement, 'length' | 'fold'>): number =>
  v.length - (v.fold?.bend ? (v.fold.angle / 90) * arcSaving(v.fold.bend) : 0);

/** Volume of a bend's socket beyond the pipe's own outside, mm³. */
export const socketVolume = (pipe: Pipe, b: PipeBend): number => (Math.PI / 4) * (b.socketDia ** 2 - pipe.od ** 2) * b.socketDepth;

/** The pipe whose area is nearest `areaMm2` (by ratio), if there are any. */
export const nearestPipe = (pipes: Pipe[], areaMm2: number): Pipe | undefined => {
  const off = (x: Pipe) => Math.abs(Math.log(pipeArea(x) / areaMm2));
  return pipes.reduce<Pipe | undefined>((a, x) => (!a || off(x) < off(a) ? x : a), undefined);
};

/** How it is sold, e.g. `Ø110 pipe`. */
export const pipeLabel = (pipe: Pipe): string => `Ø${pipe.od} pipe`;
