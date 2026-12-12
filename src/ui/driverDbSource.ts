import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Project } from '../core/types';
import { findDriver, parseDriverDb, type DriverDbRow } from '../core/driverDb';
import { EXAMPLE_DRIVER_DB } from '../core/sample';
import { ventModelFor } from '../core/vxeFile';
import { canFollow, type VxeStatus } from './vxeSource';
import { loadHandle, saveHandle } from './handleStore';

/*
 * VituixCAD's driver database (VituixCAD_Drivers.txt), chosen once with the browser's file picker. With the linked
 * .vxe it gives the app's own vent model (src/core/ventModel.ts). Chrome and Edge keep a handle to the file and
 * re-read it whenever the .vxe is read again; other browsers read a chosen file once per session. With the example's
 * built-in .vxe, the built-in row for its driver (EXAMPLE_DRIVER_DB) is used unless the chosen database has the driver.
 */

const KEY = 'driverDb';

const EXAMPLE_DB: DriverDbStatus = { file: EXAMPLE_DRIVER_DB.file, rows: parseDriverDb(EXAMPLE_DRIVER_DB.text), builtIn: true };

/** The database as last read, or what is needed before it can be read. */
export type DriverDbStatus =
  /** `builtIn`: the app's own copy of the example's row. */
  | { file: string; rows: DriverDbRow[]; builtIn?: true }
  | { file: string; problems: string[] }
  /** The browser wants a click before it reads the file again (after a restart). */
  | { file: string; needsPermission: true }
  | null;

export interface VentModelControl {
  canFollow: boolean;
  status: DriverDbStatus;
  /** Why the linked file has no vent model (when it is a bass reflex file and the database is read). */
  why?: string;
  /** Opens the file picker for the driver database. */
  choose: () => void;
  /** Asks the browser for permission to read the database again. */
  reconnect: () => void;
}

/**
 * Reads the driver database and keeps the project's vent model (VentSpec.model) in step with the linked file: set
 * when the file can be simulated, removed when it can't. Unlinked, the model stays as it was (velocityState drops it
 * once the vent or volume changes).
 */
export function useVentModel(
  project: Project,
  update: (f: (p: Project) => Project) => void,
  vxe: VxeStatus,
): VentModelControl {
  const [handle, setHandle] = useState<FileSystemFileHandle | null>(null);
  const [status, setStatus] = useState<DriverDbStatus>(null);

  const read = useCallback(async (h: FileSystemFileHandle) => {
    try {
      const f = await h.getFile();
      setStatus({ file: h.name, rows: parseDriverDb(await f.text()) });
    } catch (e) {
      const missing = (e as DOMException).name === 'NotFoundError';
      setStatus({ file: h.name, problems: [missing ? `${h.name} was moved, renamed or deleted: choose it again` : (e as Error).message] });
    }
  }, []);

  /** Reads the database if the browser lets it without a click. */
  const readIfAllowed = useCallback(
    async (h: FileSystemFileHandle) => {
      const perm = (await h.queryPermission?.({ mode: 'read' })) ?? 'granted';
      if (perm === 'granted') await read(h);
      else setStatus({ file: h.name, needsPermission: true });
    },
    [read],
  );

  useEffect(() => {
    if (!canFollow) return;
    loadHandle(KEY)
      .then((h) => h && setHandle(h))
      .catch(() => {});
  }, []);

  // On start, on a new handle, and whenever the .vxe is read again (VituixCAD may have changed the database too).
  useEffect(() => {
    if (handle) readIfAllowed(handle);
  }, [handle, vxe, readIfAllowed]);

  const linked = !!project.basis?.linked;
  const file = vxe && 'ok' in vxe ? vxe.ok : null;
  const own = status && 'rows' in status ? status.rows : null;
  const builtIn = !!file && !!vxe && 'ok' in vxe && vxe.builtIn && !(own && findDriver(own, file.driver.manufacturer, file.driver.model));
  const shown: DriverDbStatus = builtIn ? EXAMPLE_DB : status;
  const rows = shown && 'rows' in shown ? shown.rows : null;
  const result = useMemo(() => (linked && file?.vent && rows ? ventModelFor(file, rows) : null), [linked, file, rows]);

  useEffect(() => {
    if (!linked || !file || !rows) return;
    const next = result && 'model' in result ? result.model : undefined;
    update((p) => (JSON.stringify(p.vent.model) === JSON.stringify(next) ? p : { ...p, vent: { ...p.vent, model: next } }));
  }, [linked, file, rows, result, update]);

  const choose = async () => {
    if (canFollow) {
      let h: FileSystemFileHandle;
      try {
        [h] = await window.showOpenFilePicker!({
          types: [{ description: 'VituixCAD driver database', accept: { 'text/plain': ['.txt'] } }],
        });
      } catch {
        return; // cancelled
      }
      setHandle(h);
      saveHandle(KEY, h).catch(() => {});
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.txt';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        setStatus({ file: f.name, rows: parseDriverDb(await f.text()) });
      } catch (e) {
        setStatus({ file: f.name, problems: [(e as Error).message] });
      }
    };
    input.click();
  };

  const reconnect = async () => {
    if (!handle?.requestPermission) return;
    if ((await handle.requestPermission({ mode: 'read' })) === 'granted') read(handle);
  };

  return { canFollow, status: shown, why: result && 'why' in result ? result.why : undefined, choose, reconnect };
}
