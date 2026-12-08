import { useRef, useState } from 'react';
import type { Driver } from '../core/types';
import { DriverFileError, parseDriverFile, type ImportedDriver } from '../core/driverFile';
import { newId } from './storage';
import instructions from '../../docs/DRIVER_FILE_INSTRUCTIONS.md?raw';

type Status = { ok: ImportedDriver[] } | { problems: string[]; from: string } | { copied: true } | null;

/** Adds drivers from a driver dimension file (see docs/DRIVER_FILE_INSTRUCTIONS.md), opened or pasted. */
export function DriverImport({ onAdd }: { onAdd: (d: Driver[]) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>(null);

  /** All or nothing: one bad file adds no drivers. Returns whether they were added. */
  const importTexts = (texts: { json: string; from: string }[]): boolean => {
    const got: ImportedDriver[] = [];
    for (const { json, from } of texts) {
      try {
        got.push(...parseDriverFile(json, newId));
      } catch (e) {
        setStatus({ problems: e instanceof DriverFileError ? e.problems : [(e as Error).message], from });
        return false;
      }
    }
    onAdd(got.map((g) => g.driver));
    setStatus({ ok: got });
    return true;
  };

  const openFiles = async (files: FileList) =>
    importTexts(await Promise.all(Array.from(files).map(async (f) => ({ json: await f.text(), from: f.name }))));

  const copy = async () => {
    await navigator.clipboard.writeText(instructions);
    setStatus({ copied: true });
  };

  return (
    <details className="collapsible">
      <summary>Import from datasheet</summary>
      <p className="muted small">
        Give an AI the datasheet (PDF or image) and the instructions, then open or paste the driver file it writes.
      </p>
      <div className="row">
        <button onClick={copy} title="Copy the driver file instructions (docs/DRIVER_FILE_INSTRUCTIONS.md) to paste into an AI chat">
          Copy AI instructions
        </button>
        <button onClick={() => fileRef.current?.click()} title="Add the drivers in one or more driver files">
          Open driver file…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) openFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      <textarea
        className="paste"
        rows={4}
        placeholder="or paste a driver file here"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="row">
        <button disabled={!text.trim()} onClick={() => importTexts([{ json: text, from: 'pasted text' }]) && setText('')}>
          Add pasted drivers
        </button>
      </div>
      {status && 'copied' in status && <p className="muted small">instructions copied</p>}
      {status && 'ok' in status && (
        <>
          <p className="ok small">✓ added {status.ok.map((g) => g.driver.name).join(', ')}</p>
          <ul className="autonotes">
            {status.ok
              .filter((g) => g.notes)
              .map((g) => (
                <li key={g.driver.id}>
                  {g.driver.name}: {g.notes}
                </li>
              ))}
          </ul>
        </>
      )}
      {status && 'problems' in status && (
        <div className="diagnosis small">
          could not import {status.from}:
          <ul>
            {status.problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}
