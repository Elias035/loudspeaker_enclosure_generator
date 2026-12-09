import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '../core/types';
import { applyVxe, parseVxe, VxeFileError, vxeIssue, type VxeEnclosure } from '../core/vxeFile';

/*
 * The VituixCAD enclosure file (.vxe) the open enclosure is based on, chosen with the browser's file picker.
 * Chrome and Edge keep a handle to the file (in IndexedDB) and re-read it whenever VituixCAD saves it again;
 * other browsers can only read a chosen file once.
 */

/** Whether this browser can keep following a chosen file. */
export const canFollow = typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function';

const POLL_MS = 2000;

// --- IndexedDB: one stored file handle --------------------------------------------------------------------------

const DB = 'enclosure-generator';
const STORE = 'handles';
const KEY = 'basis';

function store<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = op(open.result.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    };
  });
}

const saveHandle = (h: FileSystemFileHandle) => store('readwrite', (s) => s.put(h, KEY));
const loadHandle = () => store<FileSystemFileHandle | undefined>('readonly', (s) => s.get(KEY));

// --- The hook ---------------------------------------------------------------------------------------------------

/** The linked file as last read, or what is needed before it can be read. */
export type VxeStatus =
  | { file: string; ok: VxeEnclosure; once: boolean }
  | { file: string; problems: string[] }
  /** The browser wants a click before it reads the file again (after a restart). */
  | { file: string; needsPermission: true }
  /** No handle to the file here (another browser, an imported project, or a browser that can't follow files). */
  | { file: string; needsFile: true }
  | null;

export interface VxeBasisControl {
  canFollow: boolean;
  status: VxeStatus;
  /** Opens the file picker and bases the enclosure on the chosen file. */
  choose: () => void;
  /** Asks the browser for permission to read the file again. */
  reconnect: () => void;
  /** Off: standalone. On: follows the file again (asks for it when there is no handle to it). */
  setLinked: (linked: boolean) => void;
}

/**
 * Keeps a linked project in step with its file: reads it when linked, on start, and whenever it changes on disk.
 * A file that can't be used leaves the last applied values and the link as they are.
 */
export function useVxeBasis(project: Project, update: (f: (p: Project) => Project) => void): VxeBasisControl {
  const [handle, setHandle] = useState<FileSystemFileHandle | null>(null);
  const [ready, setReady] = useState(!canFollow);
  const [status, setStatus] = useState<VxeStatus>(null);
  const [granted, setGranted] = useState(false);
  /** Last-modified time of the version applied, to notice saves. */
  const seen = useRef<number | null>(null);
  /** Without a handle: the file read once in this session. */
  const readOnce = useRef<string | null>(null);
  /** A newly chosen file, until it is first applied (the number of vents to build follows it then). */
  const firstImport = useRef<string | null>(null);

  const basis = project.basis;
  const linkedFile = basis?.linked ? basis.file : null;
  const followed = handle && linkedFile === handle.name ? handle : null;

  useEffect(() => {
    if (!canFollow) return;
    loadHandle()
      .then((h) => h && setHandle(h))
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const apply = useCallback(
    (text: string, file: string, once: boolean) => {
      try {
        const v = parseVxe(text);
        const issue = vxeIssue(v);
        if (issue) throw new VxeFileError([issue]);
        // Only if still linked to this file.
        const first = firstImport.current === file;
        firstImport.current = null;
        update((p) => (p.basis?.linked && p.basis.file === file ? applyVxe(p, v, first) : p));
        setStatus({ file, ok: v, once });
      } catch (e) {
        setStatus({ file, problems: e instanceof VxeFileError ? e.problems : [(e as Error).message] });
      }
    },
    [update],
  );

  /** Reads the followed file if it changed since it was last applied (always when `force`). */
  const read = useCallback(
    async (h: FileSystemFileHandle, force: boolean) => {
      try {
        const f = await h.getFile();
        if (!force && f.lastModified === seen.current) return;
        seen.current = f.lastModified;
        apply(await f.text(), h.name, false);
      } catch (e) {
        seen.current = null;
        const missing = (e as DOMException).name === 'NotFoundError';
        setStatus({ file: h.name, problems: [missing ? `${h.name} was moved, renamed or deleted: choose it again` : (e as Error).message] });
      }
    },
    [apply],
  );

  // On link, on start and on a new handle: check permission, then read.
  useEffect(() => {
    setGranted(false);
    if (!linkedFile) {
      setStatus(null);
      return;
    }
    if (!ready) return;
    if (!followed) {
      if (readOnce.current !== linkedFile) setStatus({ file: linkedFile, needsFile: true });
      return;
    }
    let live = true;
    (async () => {
      const perm = (await followed.queryPermission?.({ mode: 'read' })) ?? 'granted';
      if (!live) return;
      if (perm !== 'granted') {
        setStatus({ file: linkedFile, needsPermission: true });
        return;
      }
      setGranted(true);
      read(followed, true);
    })();
    return () => {
      live = false;
    };
  }, [linkedFile, followed, ready, read]);

  // Follow saves: poll while the page is visible, and check at once when it gets focus.
  useEffect(() => {
    if (!followed || !granted) return;
    const check = () => document.visibilityState === 'visible' && read(followed, false);
    const timer = setInterval(check, POLL_MS);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, [followed, granted, read]);

  const link = (file: string) => {
    // A different file than before: its vent count is taken over when it is first read. Re-opening the same file isn't.
    firstImport.current = basis?.file !== file ? file : null;
    update((p) => ({ ...p, basis: { file, linked: true } }));
  };

  const choose = async () => {
    if (canFollow) {
      let h: FileSystemFileHandle;
      try {
        [h] = await window.showOpenFilePicker!({
          types: [{ description: 'VituixCAD enclosure', accept: { 'application/xml': ['.vxe'] } }],
        });
      } catch {
        return; // cancelled
      }
      seen.current = null;
      setHandle(h);
      saveHandle(h).catch(() => {});
      link(h.name);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.vxe';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      readOnce.current = f.name;
      link(f.name);
      apply(await f.text(), f.name, true);
    };
    input.click();
  };

  const reconnect = async () => {
    if (!handle?.requestPermission) return;
    if ((await handle.requestPermission({ mode: 'read' })) !== 'granted') return;
    setGranted(true);
    read(handle, true);
  };

  const setLinked = (linked: boolean) => {
    if (!basis) return;
    if (!linked) update((p) => (p.basis ? { ...p, basis: { ...p.basis, linked: false } } : p));
    else if (handle?.name === basis.file) update((p) => (p.basis ? { ...p, basis: { ...p.basis, linked: true } } : p));
    else choose();
  };

  return { canFollow, status, choose, reconnect, setLinked };
}
