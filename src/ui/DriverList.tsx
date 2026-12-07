import type { Driver } from '../core/types';
import { NumField } from './NumField';
import { TextField } from './TextField';
import { newId } from './storage';

interface Props {
  drivers: Driver[];
  onChange: (d: Driver[]) => void;
}

type NumKey = 'cutoutDia' | 'flangeDia' | 'mountDepth' | 'basketDia' | 'displacementL';

const COLS: { key: NumKey; label: string; title: string; optional?: boolean; step?: number }[] = [
  { key: 'flangeDia', label: 'Flange Ø', title: 'Outer flange diameter (mm)' },
  { key: 'cutoutDia', label: 'Cutout Ø', title: 'Baffle cutout diameter (mm)' },
  { key: 'basketDia', label: 'Basket Ø', title: 'Largest diameter inside the box (mm). Blank = cutout.', optional: true },
  { key: 'mountDepth', label: 'Depth', title: 'Mounting depth from the baffle front face (mm)' },
  {
    key: 'displacementL',
    label: 'Displ. L',
    title: 'Displacement inside the box (L). Blank = estimate.',
    optional: true,
    step: 0.01,
  },
];

export function DriverList({ drivers, onChange }: Props) {
  const update = (i: number, d: Driver) => onChange(drivers.map((x, j) => (j === i ? d : x)));
  const move = (i: number, dir: -1 | 1) => {
    const next = [...drivers];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    onChange(next);
  };
  const add = () =>
    onChange([...drivers, { id: newId(), name: `Driver ${drivers.length + 1}`, cutoutDia: 145, flangeDia: 166, mountDepth: 78 }]);

  return (
    <details className="card cardfold" open>
      <summary>
        <h2>Drivers</h2>
      </summary>
      <div className="driverwrap">
      <table className="drivers">
        <thead>
          <tr>
            <th>Name</th>
            {COLS.map((c) => (
              <th key={c.key} title={c.title}>
                {c.label}
              </th>
            ))}
            <th></th>
          </tr>
        </thead>
        <tbody>
          {drivers.map((d, i) => (
            <tr key={d.id}>
              <td>
                <TextField className="name" value={d.name} onChange={(name) => update(i, { ...d, name })} />
              </td>
              {COLS.map((c) => (
                <td key={c.key}>
                  <NumField
                    width={c.optional ? 58 : 52}
                    optional={c.optional}
                    step={c.step}
                    title={c.title}
                    value={d[c.key]}
                    placeholder={c.optional ? 'auto' : undefined}
                    onChange={(v) => (v !== undefined || c.optional) && update(i, { ...d, [c.key]: v })}
                  />
                </td>
              ))}
              <td className="nowrap">
                <button title="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button title="Move down" disabled={i === drivers.length - 1} onClick={() => move(i, 1)}>
                  ↓
                </button>
                <button title="Remove" onClick={() => onChange(drivers.filter((_, j) => j !== i))}>
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <button onClick={add}>+ Add driver</button>
    </details>
  );
}
