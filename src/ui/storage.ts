import type { Box, DimKey, Project, VentPlacement } from '../core/types';
import { extOffset } from '../core/bounds';
import { defaultVent, sampleProject } from '../core/sample';

export interface SavedDesign {
  id: string;
  name: string;
  savedAt: string;
  /** Snapshot of the inputs the design was solved for. */
  project: Project;
  box: Box;
  /** Vented designs: where the vent went. */
  vent?: VentPlacement;
}

export interface AppState {
  version: 1;
  project: Project;
  saved: SavedDesign[];
}

const KEY = 'enclosure-generator/v1';

export const initialState = (): AppState => ({ version: 1, project: sampleProject(), saved: [] });

/**
 * Bring a project in line with what the UI exposes: external constraints only, no fixed values, no offset.
 * Files from before vent support load as closed boxes with the default vent.
 */
export function normalizeProject(p: Project): Project {
  const constraints = { ...p.constraints };
  for (const dim of ['w', 'h', 'd'] as DimKey[]) {
    const c = p.constraints[dim];
    const toExt = (v: number | undefined) => (v === undefined || c.ref === 'ext' ? v : v + extOffset(dim, p.material));
    const fixed = toExt(c.fixed);
    constraints[dim] =
      fixed !== undefined ? { ref: 'ext', min: fixed, max: fixed } : { ref: 'ext', min: toExt(c.min), max: toExt(c.max) };
  }
  const enclosure = p.enclosure === 'vented' ? 'vented' : 'closed';
  // 'bottom' was removed: its margins acted as minimums on one side, closest to 'center'.
  const align = p.layout.align === 'top' ? 'top' : 'center';
  return { ...p, enclosure, vent: { ...defaultVent(), ...p.vent }, layout: { ...p.layout, offsetX: 0, align }, constraints };
}

export function parseState(json: string): AppState {
  const s = JSON.parse(json);
  if (s?.version !== 1 || !s.project || !Array.isArray(s.saved)) throw new Error('Not an enclosure-generator file');
  return { ...s, project: normalizeProject(s.project) } as AppState;
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseState(raw) : initialState();
  } catch {
    return initialState();
  }
}

export function saveState(s: AppState): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export const newId = (): string => Math.random().toString(36).slice(2, 10);
