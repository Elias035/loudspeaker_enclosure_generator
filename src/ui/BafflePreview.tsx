import type { Box, Driver, Project, VentPlacement } from '../core/types';
import { driverPositions, slotReserve } from '../core/layout';
import { cutoutOutline, flangeOutline, profileOutline, type Outline } from '../core/driver';
import { boreRect } from '../core/vent';
import { baffleOf } from '../core/bounds';
import { flareRadius } from '../core/ventEnds';
import { flaredTube } from './ventPaths';

interface Props {
  project: Project;
  box: Box;
  vent?: VentPlacement;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Front view of the baffle plus a side section showing driver depth and the free space behind drivers and vent. */
export function BafflePreview({ project: p, box, vent }: Props) {
  const { ext } = box;
  const t = p.material.panel;
  const tb = baffleOf(p.material);
  const front = vent?.location === 'front';
  const pos = driverPositions(p.drivers, p.layout, p.material, p.clearances, ext.w, ext.h, slotReserve(vent, p.material));
  // Rear vents are hidden behind the baffle: drawn dashed in the front view.
  const ventCls = front ? 'vent' : 'vent hidden';
  const tubeRows = vent ? [...new Set(vent.centres.map((c) => c.y))] : [];
  // Flared ends: drawn rounded over at the panel face (front view: the opening's outer edge) and flared at the inner end.
  const flare = vent ? flareRadius(p.vent) : 0;

  // Margins, the gap between the views and label offsets are screen pixels, so the box itself (in mm) takes the rest of
  // the width: any width, height and depth then fit MAX_W × MAX_H. In a narrower card the whole drawing shrinks (CSS).
  const [MAX_W, MAX_H, PAD, GAP] = [420, 380, 30, 60];
  const scale = Math.min((MAX_H - 2 * PAD) / ext.h, (MAX_W - 2 * PAD - GAP) / (ext.w + ext.d));
  const px = (v: number) => v / scale; // screen pixels in drawing units (mm)
  const pad = px(PAD);
  const gap = px(GAP); // between front and side views
  const vbW = ext.w + gap + ext.d + 2 * pad;
  const vbH = ext.h + 2 * pad;
  const sx = pad + ext.w + gap; // side-view origin
  const fontSize = px(11);
  const deepest = p.drivers.length ? pos.reduce((a, b) => (b.driver.mountDepth > a.driver.mountDepth ? b : a)) : null;
  // Free space at the inner end of the (first row of) tube(s): towards the back for front vents, the front for rear.
  const ventGap =
    vent && tubeRows.length
      ? front
        ? { x0: vent.length, x1: vent.length + vent.endClearance, y: tubeRows[0] }
        : { x0: ext.d - vent.length - vent.endClearance, x1: ext.d - vent.length, y: tubeRows[0] }
      : null;

  return (
    <svg
      className="baffle fit"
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
      {pos.map(({ driver, x, y }) => {
        const flange = flangeOutline(driver);
        return (
          <g key={driver.id}>
            <OutlineShape o={flange} x={x} y={y} className="flange" />
            <OutlineShape o={cutoutOutline(driver)} x={x} y={y} className="cutout" />
            <line x1={x - 6} y1={y} x2={x + 6} y2={y} className="centre" />
            <line x1={x} y1={y - 6} x2={x} y2={y + 6} className="centre" />
            <line x1={x + flange.w / 2} y1={y} x2={ext.w + px(3)} y2={y} className="leader" />
            <text x={ext.w + px(16)} y={y + fontSize / 3} className="dim">
              {r1(y)}
            </text>
          </g>
        );
      })}
      {vent?.centres.map(({ x, y }, i) =>
        vent.section.kind === 'round' ? (
          <g key={`v${i}`} className={ventCls}>
            <circle cx={x} cy={y} r={vent.outerW / 2} />
            <circle cx={x} cy={y} r={vent.section.dia / 2} className="bore" />
            {flare > 0 && <circle cx={x} cy={y} r={vent.section.dia / 2 + flare} className="flare" />}
          </g>
        ) : (
          <g key={`v${i}`} className={ventCls}>
            <rect x={x - vent.outerW / 2} y={y - vent.outerH / 2} width={vent.outerW} height={vent.outerH} />
            {(() => {
              const b = boreRect(vent, i);
              return (
                <>
                  <rect x={b.x} y={b.y} width={b.w} height={b.h} className="bore" />
                  {flare > 0 && (
                    <rect x={b.x - flare} y={b.y - flare} width={b.w + 2 * flare} height={b.h + 2 * flare} rx={flare} ry={flare} className="flare" />
                  )}
                </>
              );
            })()}
          </g>
        ),
      )}
      <text x={ext.w / 2} y={-px(8)} textAnchor="middle" className="dim">
        W {r1(ext.w)}
      </text>
      <text x={-px(8)} y={ext.h / 2} textAnchor="middle" className="dim" transform={`rotate(-90 ${-px(8)} ${ext.h / 2})`}>
        H {r1(ext.h)}
      </text>
      {pos.length > 0 && (
        <g className="ordinate">
          <title>Driver centre distances from the top edge</title>
          <line x1={ext.w + px(8)} y1={0} x2={ext.w + px(8)} y2={pos[pos.length - 1].y} />
          <line x1={ext.w + px(3)} y1={0} x2={ext.w + px(13)} y2={0} />
          {pos.map(({ driver, y }) => (
            <line key={driver.id} x1={ext.w + px(3)} y1={y} x2={ext.w + px(13)} y2={y} />
          ))}
        </g>
      )}

      {/* Side section: baffle on the left, back on the right */}
      <g transform={`translate(${sx - pad} 0)`}>
        <rect x={0} y={0} width={ext.d} height={ext.h} className="panel" />
        <rect x={tb} y={t} width={ext.d - tb - t} height={ext.h - 2 * t} className="inner" />
        {pos.map(({ driver, y }) => {
          const fh = flangeOutline(driver).h;
          return (
            <g key={driver.id}>
              <rect x={-px(2)} y={y - fh / 2} width={px(2)} height={fh} className="flange" />
              <polygon points={outlinePoints(driver, y)} className="driverbody" />
            </g>
          );
        })}
        {vent &&
          tubeRows.map((y) => {
            // The airway's top and bottom in this row (a tube against the top or bottom panel has no wall there).
            const i = vent.centres.findIndex((c) => c.y === y);
            const [b0, b1] =
              vent.section.kind === 'round'
                ? [y - vent.section.dia / 2, y + vent.section.dia / 2]
                : (() => {
                    const b = boreRect(vent, i);
                    return [b.y, b.y + b.h];
                  })();
            const { tube, bore } = flaredTube(vent.length, y - vent.outerH / 2, b0, b1, y + vent.outerH / 2, flare, vent.section.kind === 'rect');
            // Face at the baffle (front vents) or at the back panel, mirrored.
            return (
              <g key={`t${y}`} className="vent" transform={front ? undefined : `translate(${ext.d} 0) scale(-1 1)`}>
                <path d={tube} />
                <path d={bore} className="bore" />
              </g>
            );
          })}
        {deepest && (
          <Gap
            x0={deepest.driver.mountDepth}
            x1={ext.d - t}
            y={deepest.y}
            fontSize={fontSize}
            title={`Driver back: ${deepest.driver.name} to the back panel`}
          />
        )}
        {ventGap && vent && (
          <Gap
            {...ventGap}
            fontSize={fontSize}
            title={`Vent back: free space at the tube's inner end, to the ${vent.endFaces === 'driver' ? 'driver' : front ? 'back panel' : 'baffle'}`}
          />
        )}
        <text x={ext.d / 2} y={-px(8)} textAnchor="middle" className="dim">
          D {r1(ext.d)}
        </text>
      </g>
    </svg>
  );
}

/** A flange or cutout seen from the front, centred at (x, y): a rounded rectangle (a circle when round). */
export function OutlineShape({ o, x, y, className }: { o: Outline; x: number; y: number; className?: string }) {
  return <rect x={x - o.w / 2} y={y - o.h / 2} width={o.w} height={o.h} rx={o.r} ry={o.r} className={className} />;
}

/** A free-space dimension in the side section: a line between two depths with end ticks, its length above it. */
function Gap({ x0, x1, y, fontSize, title }: { x0: number; x1: number; y: number; fontSize: number; title: string }) {
  const tick = fontSize * 0.4;
  return (
    <g className="gap">
      <title>{title}</title>
      <line x1={x0} y1={y} x2={x1} y2={y} />
      <line x1={x0} y1={y - tick} x2={x0} y2={y + tick} />
      <line x1={x1} y1={y - tick} x2={x1} y2={y + tick} />
      <text x={(x0 + x1) / 2} y={y - tick - fontSize * 0.2} textAnchor="middle" className="dim">
        {r1(x1 - x0)}
      </text>
    </g>
  );
}

/** Driver outline in the side section: upper edge front to back, then the lower edge back to front. */
function outlinePoints(driver: Driver, y: number): string {
  const pts = profileOutline(driver);
  return [...pts.map(([z, r]) => `${z},${y - r}`), ...[...pts].reverse().map(([z, r]) => `${z},${y + r}`)].join(' ');
}

