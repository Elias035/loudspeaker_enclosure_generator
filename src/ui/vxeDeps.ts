import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '../core/types';
import { applyVxe, parseVxe, VxeFileError, vxeIssue, type VxeEnclosure } from '../core/vxeFile';

/*
 * VituixCAD enclosure files in dependencies/, served by the dev server (vxeDepsPlugin.ts). A project linked to one
 * takes the file's acoustic values and follows it when VituixCAD saves it again.
 */

const DEV_ONLY = 'VituixCAD files in dependencies/ are available only with the dev server (npm run dev)';

async function fetchText(url: string): Promise<string> {
  const r = await fetch(url, { cache: 'no-store' });
  const text = await r.text();
  if (!r.ok) throw new Error(text || `${r.status} ${r.statusText}`);
  return text;
}

export async function listVxe(): Promise<string[]> {
  if (!import.meta.env.DEV) throw new Error(DEV_ONLY);
  return JSON.parse(await fetchText('/__vxe/list'));
}

export async function readVxe(name: string): Promise<string> {
  if (!import.meta.env.DEV) throw new Error(DEV_ONLY);
  return fetchText(`/__vxe/file?name=${encodeURIComponent(name)}`);
}

/** Calls `cb` with the file name whenever a .vxe in dependencies/ is added, changed or deleted. */
export function onVxeChanged(cb: (name: string) => void): () => void {
  const hot = import.meta.hot;
  if (!hot) return () => {};
  const handler = (data: { name: string }) => cb(data.name);
  hot.on('vxe-changed', handler);
  return () => hot.off('vxe-changed', handler);
}

/** The linked file as last read: its contents, or why it could not be used. */
export type VxeStatus = { file: string; ok: VxeEnclosure } | { file: string; problems: string[] } | null;

export interface VxeBasisControl {
  /** .vxe files in dependencies/. */
  files: string[];
  /** Why the list could not be read (e.g. not the dev server). */
  listError: string | null;
  status: VxeStatus;
  refreshList: () => void;
  /** Bases the project on `file` and links it (empty string: no file). */
  choose: (file: string) => void;
  setLinked: (linked: boolean) => void;
}

/**
 * Keeps a linked project in step with its file: reads it on link, on start and whenever it changes on disk.
 * A file that can't be used leaves the last applied values and the link as they are.
 */
export function useVxeBasis(project: Project, update: (f: (p: Project) => Project) => void): VxeBasisControl {
  const [files, setFiles] = useState<string[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [status, setStatus] = useState<VxeStatus>(null);
  const basis = project.basis;
  const linkedFile = basis?.linked ? basis.file : null;
  const linkedRef = useRef(linkedFile);
  linkedRef.current = linkedFile;

  const refreshList = useCallback(() => {
    listVxe().then(
      (names) => {
        setFiles(names);
        setListError(null);
      },
      (e: Error) => setListError(e.message),
    );
  }, []);

  const load = useCallback(
    async (file: string) => {
      try {
        const v = parseVxe(await readVxe(file));
        const issue = vxeIssue(v);
        if (issue) throw new VxeFileError([issue]);
        // Only if still linked to this file.
        update((p) => (p.basis?.linked && p.basis.file === file ? applyVxe(p, v) : p));
        setStatus({ file, ok: v });
      } catch (e) {
        setStatus({ file, problems: e instanceof VxeFileError ? e.problems : [(e as Error).message] });
      }
    },
    [update],
  );

  useEffect(refreshList, [refreshList]);

  useEffect(() => {
    if (linkedFile) load(linkedFile);
    else setStatus(null);
  }, [linkedFile, load]);

  useEffect(
    () =>
      onVxeChanged((name) => {
        refreshList();
        if (name === linkedRef.current) load(name);
      }),
    [refreshList, load],
  );

  const choose = (file: string) => update((p) => ({ ...p, basis: file ? { file, linked: true } : null }));
  const setLinked = (linked: boolean) => update((p) => (p.basis ? { ...p, basis: { ...p.basis, linked } } : p));

  return { files, listError, status, refreshList, choose, setLinked };
}
