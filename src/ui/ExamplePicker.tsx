import { useRef } from 'react';
import type { Project } from '../core/types';
import { EXAMPLES } from '../core/sample';

/** The example projects with their net volume (L, at most 2 decimals), read once. */
const ITEMS = EXAMPLES.map((e) => ({ ...e, litres: Number(e.project().netVolumeL.toFixed(2)) }));

/** Open example…: a dialog listing the example projects; clicking one opens it. */
export function ExamplePicker({ onOpen }: { onOpen: (p: Project) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();
  return (
    <>
      <button className="quiet" title="Replace the current inputs with an example project. Saved designs are kept." onClick={() => ref.current?.showModal()}>
        Open example…
      </button>
      {/* The dialog has no padding of its own, so a click on the dialog itself is one on the backdrop. */}
      <dialog ref={ref} className="examples" aria-labelledby="examples-title" onClick={(e) => e.target === e.currentTarget && close()}>
        <div className="body">
          <div className="head">
            <h2 id="examples-title">Open example</h2>
            <button className="quiet" title="Close" aria-label="Close" onClick={close}>
              ✕
            </button>
          </div>
          <p className="muted small">Replaces the current inputs. Saved designs are kept.</p>
          <ul>
            {ITEMS.map((e) => (
              <li key={e.id}>
                <button
                  className="example"
                  onClick={() => {
                    close();
                    onOpen(e.project());
                  }}
                >
                  <span>{e.title}</span>
                  <span className="muted">{e.litres} L</span>
                  <span className="muted small">{e.shows}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
