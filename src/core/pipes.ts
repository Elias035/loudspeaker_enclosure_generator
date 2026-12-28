import type { Pipe, Project } from './types';

/**
 * Standard drain pipes, which every round vent is made of, as text: one pipe per line, `outer Ø × wall` as sold, mm; `#` starts
 * a comment. The user can replace it in the Rules card (Project.pipeTable; empty = this).
 * - 32…160: PP "HT" soil and waste pipe, EN 1451-1 (Ostendorf HT datasheet: 32 × 1.8 … 160 × 3.9).
 * - 200: PVC-U "KG" sewer pipe, EN 1401-1 SN4 (Pipelife catalogue: 200 × 4.9).
 */
export const DEFAULT_PIPE_TABLE = `# PP "HT" soil and waste pipe, EN 1451-1
32 × 1.8
40 × 1.8
50 × 1.8
75 × 1.9
90 × 2.2
110 × 2.7
125 × 3.1
160 × 3.9
# PVC-U "KG" sewer pipe, EN 1401-1 SN4
200 × 4.9
`;

export interface PipeTable {
  /** The pipes, smallest first, one per outer Ø. */
  pipes: Pipe[];
  /** Lines that aren't a pipe, e.g. `line 3: wall must be less than half the outer Ø`. */
  problems: string[];
}

const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const LINE = new RegExp(String.raw`^Ø?\s*${NUM}\s*(?:[×xX*]|\s)\s*${NUM}$`);

/** Reads a pipe table (see DEFAULT_PIPE_TABLE). Lines that aren't a pipe are skipped and listed in `problems`. */
export function parsePipeTable(text: string): PipeTable {
  const pipes: Pipe[] = [];
  const problems: string[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) return;
    const m = LINE.exec(line);
    const bad = (why: string) => problems.push(`line ${i + 1}: ${why}`);
    if (!m) return bad(`“${line}” is not outer Ø × wall`);
    const [od, wall] = [m[1], m[2]].map((s) => Number(s.replace(',', '.')));
    if (!(od > 0) || !(wall > 0)) return bad('outer Ø and wall must be more than 0');
    if (2 * wall >= od) return bad('wall must be less than half the outer Ø');
    if (pipes.some((x) => x.od === od)) return bad(`Ø${od} is already listed`);
    pipes.push({ od, wall });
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

/** The pipe whose area is nearest `areaMm2` (by ratio), if there are any. */
export const nearestPipe = (pipes: Pipe[], areaMm2: number): Pipe | undefined => {
  const off = (x: Pipe) => Math.abs(Math.log(pipeArea(x) / areaMm2));
  return pipes.reduce<Pipe | undefined>((a, x) => (!a || off(x) < off(a) ? x : a), undefined);
};

/** How it is sold, e.g. `Ø110 pipe`. */
export const pipeLabel = (pipe: Pipe): string => `Ø${pipe.od} pipe`;
