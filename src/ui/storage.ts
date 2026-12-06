import type { Box, Project } from '../core/types';
import { sampleProject } from '../core/sample';

export interface SavedDesign {
  id: string;
  name: string;
  savedAt: string;
  /** Snapshot of the inputs the design was solved for. */
  project: Project;
  box: Box;
}

export interface AppState {
  version: 1;
  project: Project;
  saved: SavedDesign[];
}

const KEY = 'enclosure-generator/v1';

export const initialState = (): AppState => ({ version: 1, project: sampleProject(), saved: [] });

export function parseState(json: string): AppState {
  const s = JSON.parse(json);
  if (s?.version !== 1 || !s.project || !Array.isArray(s.saved)) throw new Error('Not an enclosure-generator file');
  return s as AppState;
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
