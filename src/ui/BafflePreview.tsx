import type { Box, Driver, Project, VentPlacement } from '../core/types';
import { driverPositions } from '../core/layout';
import { profileOutline } from '../core/driver';
import { ventStackRow } from '../core/vent';
import { baffleOf } from '../core/bounds';

interface Props {
  project: Project;
  box: Box;
  vent?: VentPlacement;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Front view of the baffle plus a side section showing driver depth. */
export function BafflePreview({ project: p, box, vent }: Props) {
  const { ext } = box;
  const t = p.material.panel;
  const tb = baffleOf(p.material);
  const front = vent?.location === 'front';
  const pos = driverPositions(p.drivers, p.layout, p.material, p.clearances, ext.w, ext.h, vent && ventStackRow(p, vent));
  // Rear vents are hidden behind the baffle: drawn dashed in the front view.
  const ventCls = front ? 'vent' : 'vent hidden';
  const tubeRows = vent ? [...new Set(vent.centres.map((c) => c.y))] : [];

  const maxH = 380;
  const scale = Math.min(maxH / ext.h, 420 / (ext.w + ext.d + 60));
  const pad = 36;
  const gap = 70; // between front and side views, in mm (drawing units)
  const vbW = ext.w + gap + ext.d + 2 * pad;
  const vbH = ext.h + 2 * pad;
  const sx = pad + ext.w + gap; // side-view origin
  const fontSize = 11 / scale;

  return (
    <svg
      className="baffle"
      width={vbW * scale}
      height={vbH * scale}
      viewBox={`${-pad} ${-pad} ${vbW} ${vbH}`}
      role="img"
      aria-label="Baffle front view and side section"
      style={{ fontSize }}
    >
      {/* Front view */}
      <rect x={0} y={0} width={ext.w} height={ext.h} className="panel" />
      <rect x={t} y={t} width={ext.w - 2 * t} height={ext.h - 2 * t} className="inner" />
      {pos.map(({ driver, x, y }) => (
        <g key={driver.id}>
          <circle cx={x} cy={y} r={driver.flangeDia / 2} className="flange" />
          <circle cx={x} cy={y} r={driver.cutoutDia / 2} className="cutout" />
          <line x1={x - 6} y1={y} x2={x + 6} y2={y} className="centre" />
          <line x1={x} y1={y - 6} x2={x} y2={y + 6} className="centre" />
          <line x1={x + driver.flangeDia / 2} y1={y} x2={ext.w + 3} y2={y} className="leader" />
          <text x={ext.w + 16} y={y + fontSize / 3} className="dim">
            {r1(y)}
          </text>
        </g>
      ))}
      {vent?.centres.map(({ x, y }, i) =>
        vent.section.kind === 'round' ? (
          <g key={`v${i}`} className={ventCls}>
            <circle cx={x} cy={y} r={vent.outerW / 2} />
            <circle cx={x} cy={y} r={vent.section.dia / 2} className="bore" />
          </g>
        ) : (
          <g key={`v${i}`} className={ventCls}>
            <rect x={x - vent.outerW / 2} y={y - vent.outerH / 2} width={vent.outerW} height={vent.outerH} />
            <rect
              x={x - vent.section.w / 2}
              y={y - vent.section.h / 2}
              width={vent.section.w}
              height={vent.section.h}
              className="bore"
            />
          </g>
        ),
      )}
      <text x={ext.w / 2} y={-8} textAnchor="middle" className="dim">
        W {r1(ext.w)}
      </text>
      <text x={-8} y={ext.h / 2} textAnchor="middle" className="dim" transform={`rotate(-90 ${-8} ${ext.h / 2})`}>
        H {r1(ext.h)}
      </text>
      {pos.length > 0 && (
        <g className="ordinate">
          <title>Driver centre distances from the top edge</title>
          <line x1={ext.w + 8} y1={0} x2={ext.w + 8} y2={pos[pos.length - 1].y} />
          <line x1={ext.w + 3} y1={0} x2={ext.w + 13} y2={0} />
          {pos.map(({ driver, y }) => (
            <line key={driver.id} x1={ext.w + 3} y1={y} x2={ext.w + 13} y2={y} />
          ))}
        </g>
      )}

      {/* Side section: baffle on the left, back on the right */}
      <g transform={`translate(${sx - pad} 0)`}>
        <rect x={0} y={0} width={ext.d} height={ext.h} className="panel" />
        <rect x={tb} y={t} width={ext.d - tb - t} height={ext.h - 2 * t} className="inner" />
        {pos.map(({ driver, y }) => {
          return (
            <g key={driver.id}>
              <rect x={-2} y={y - driver.flangeDia / 2} width={2} height={driver.flangeDia} className="flange" />
              <polygon points={outlinePoints(driver, y)} className="driverbody" />
            </g>
          );
        })}
        {vent &&
          tubeRows.map((y) => (
            <rect
              key={`t${y}`}
              className="vent"
              x={front ? 0 : ext.d - p.vent.length}
              y={y - vent.outerH / 2}
              width={p.vent.length}
              height={vent.outerH}
            />
          ))}
        <text x={ext.d / 2} y={-8} textAnchor="middle" className="dim">
          D {r1(ext.d)}
        </text>
      </g>
    </svg>
  );
}

/** Driver outline in the side section: upper edge front to back, then the lower edge back to front. */
function outlinePoints(driver: Driver, y: number): string {
  const pts = profileOutline(driver);
  return [...pts.map(([z, r]) => `${z},${y - r}`), ...[...pts].reverse().map(([z, r]) => `${z},${y + r}`)].join(' ');
}

