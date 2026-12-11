import { useState } from 'react';
import type { Driver, DriverShapeKind } from '../core/types';
import { basketDia, magnetDepth, magnetDia, shapeOf } from '../core/driver';
import { driverDisplacement } from '../core/volume';
import { NumField } from './NumField';
import { TextField } from './TextField';
import { Diagram, Row } from './FormRow';
import { DriverDiagram, type HotProps } from './Diagrams';
import { newId } from './storage';
import { DriverImport } from './DriverImport';

interface Props {
  drivers: Driver[];
  /** Baffle thickness, for the displacement estimate shown as a placeholder. */
  baffle: number;
  onChange: (d: Driver[]) => void;
}

const SHAPES: { kind: DriverShapeKind; label: string }[] = [
  { kind: 'cone', label: 'cone' },
  { kind: 'cylinder', label: 'cylinder' },
];

const r = (v: number) => String(Math.round(v * 10) / 10);

/** One line under the name: what the solver works with. */
const summary = (d: Driver) =>
  `${shapeOf(d) === 'cone' ? 'cone' : 'cylinder'} · Ø ${r(d.flangeDia)} · ${r(d.mountDepth)} deep`;

/** Definition of one driver: outline fields with a linked diagram. */
export function DriverEditor({ d, baffle, onChange }: { d: Driver; baffle: number; onChange: (d: Driver) => void }) {
  const [hotId, setHot] = useState<string | null>(null);
  const hot: HotProps = { hot: hotId, onHot: setHot };
  const cone = shapeOf(d) === 'cone';
  const set = (k: keyof Driver, v: number | undefined) => onChange({ ...d, [k]: v });
  const req = (k: 'flangeDia' | 'cutoutDia' | 'mountDepth') => (
    <NumField value={d[k]} min={0} onChange={(v) => v !== undefined && set(k, v)} />
  );
  const opt = (k: 'basketDia' | 'magnetDia' | 'magnetDepth' | 'displacementL', auto: number, title: string, step?: number) => (
    <NumField optional min={0} step={step} value={d[k]} placeholder={r(auto)} title={title} onChange={(v) => set(k, v)} />
  );
  const estimate = driverDisplacement({ ...d, displacementL: undefined }, baffle).litres;

  return (
    <div className="drivereditor">
      <div className="form3">
        <Row label="Shape">
          <select
            value={shapeOf(d)}
            title="Cone: an open basket (mostly air) and a motor: woofers, open-back midranges. Cylinder: a sealed back, counted as solid: tweeters, compression drivers, closed-back midranges. Sets the displacement estimate."
            onChange={(e) => onChange({ ...d, shape: e.target.value as DriverShapeKind })}
          >
            {SHAPES.map((s) => (
              <option key={s.kind} value={s.kind}>
                {s.label}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Flange Ø" unit="mm" dim="flangeDia" hot={hot}>
          {req('flangeDia')}
        </Row>
        <Row label="Cutout Ø" unit="mm" dim="cutoutDia" hot={hot}>
          {req('cutoutDia')}
        </Row>
        <Row label={cone ? 'Basket Ø (max inside)' : 'Body Ø (max inside)'} unit="mm" dim="basketDia" hot={hot}>
          {opt('basketDia', d.cutoutDia, 'Empty: same as the cutout')}
        </Row>
        <Row label="Mounting depth" unit="mm" dim="mountDepth" hot={hot}>
          {req('mountDepth')}
        </Row>
        {cone && (
          <>
            <Row label="Magnet Ø" unit="mm" dim="magnetDia" hot={hot}>
              {opt('magnetDia', magnetDia(d), 'Empty: estimated, 70 % of the basket Ø')}
            </Row>
            <Row label="Magnet depth" unit="mm" dim="magnetDepth" hot={hot}>
              {opt('magnetDepth', magnetDepth(d), 'Empty: estimated, 45 % of the mounting depth')}
            </Row>
          </>
        )}
        <Row label="Displacement" unit="L">
          {opt('displacementL', estimate, 'Volume the driver takes inside the box. Empty: estimated from the outline.', 0.01)}
        </Row>
      </div>
      <Diagram>
        <DriverDiagram d={d} baffle={baffle} {...hot} />
      </Diagram>
    </div>
  );
}

export function DriverList({ drivers, baffle, onChange }: Props) {
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const update = (i: number, d: Driver) => onChange(drivers.map((x, j) => (j === i ? d : x)));
  const move = (i: number, dir: -1 | 1) => {
    const next = [...drivers];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    onChange(next);
  };
  const add = () => {
    const id = newId();
    onChange([
      ...drivers,
      { id, name: `Driver ${drivers.length + 1}`, shape: 'cone', cutoutDia: 145, flangeDia: 166, mountDepth: 78 },
    ]);
    setOpen((s) => new Set(s).add(id));
  };

  return (
    <details className="card cardfold" open>
      <summary>
        <h2>Drivers</h2>
      </summary>
      <div className="driverlist">
        {drivers.map((d, i) => {
          const isOpen = open.has(d.id);
          return (
            <div key={d.id} className={isOpen ? 'driver open' : 'driver'}>
              <div className="driverhead">
                <button
                  className="fold"
                  title={isOpen ? 'Hide definition' : 'Edit definition'}
                  aria-expanded={isOpen}
                  onClick={() => toggle(d.id)}
                >
                  ▸
                </button>
                <TextField className="name" value={d.name} onChange={(name) => update(i, { ...d, name })} />
                <span className="drivermeta" title={`basket Ø ${r(basketDia(d))} mm`}>
                  {summary(d)}
                </span>
                <span className="nowrap">
                  <button title="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                    ↑
                  </button>
                  <button title="Move down" disabled={i === drivers.length - 1} onClick={() => move(i, 1)}>
                    ↓
                  </button>
                  <button title="Remove" onClick={() => onChange(drivers.filter((_, j) => j !== i))}>
                    ✕
                  </button>
                </span>
              </div>
              {isOpen && <DriverEditor d={d} baffle={baffle} onChange={(nd) => update(i, nd)} />}
            </div>
          );
        })}
      </div>
      <button onClick={add}>+ Add driver</button>
      <DriverImport onAdd={(added) => onChange([...drivers, ...added])} />
    </details>
  );
}
