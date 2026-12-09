import type { Box, Project, VentPlacement } from '../core/types';
import { exampleFile } from '../core/sample';

export interface SavedDesign {
  id: string;
  name: string;
  savedAt: string;
  /** Snapshot of the inputs the design was solved for. */
  project: Project;
  box: Box;
  /** Bass reflex designs: where the vent went. */
  vent?: VentPlacement;
}

export interface AppState {
  version: 11;
  project: Project;
  saved: SavedDesign[];
  /** Id of the saved design shown read-only, or null: the open enclosure is editable. */
  viewing: string | null;
}

/** Bump with the version whenever the format changes: older data is then ignored, not converted. */
const KEY = 'enclosure-generator/v11';

/** First visit: the example project, with its saved designs. */
export const initialState = (): AppState => {
  const { project, saved } = exampleFile();
  return { version: 11, project, saved: saved as SavedDesign[], viewing: null };
};

export function parseState(json: string): AppState {
  const s = JSON.parse(json);
  if (s?.version !== 11 || !s.project || !Array.isArray(s.saved)) throw new Error('Not an enclosure-generator file of this version');
  return { ...s, viewing: s.viewing ?? null } as AppState;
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
