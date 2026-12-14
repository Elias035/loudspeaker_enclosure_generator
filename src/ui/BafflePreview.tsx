import type { Box, Driver, Project, VentPlacement } from '../core/types';
import { driverPositions, slotReserve } from '../core/layout';
import { cutoutOutline, flangeOutline, profileOutline, type Outline } from '../core/driver';
import { boreRect, foldedLeg1 } from '../core/vent';
import { baffleOf } from '../core/bounds';
import { flareRadius } from '../core/ventEnds';
import { flaredTube, foldedTube } from './ventPaths';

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
  // Folded: leg 1 (with the opening) is drawn like a straight tube, leg 2 (always behind the panel) dashed beside it.
  const shown = vent?.fold ? foldedLeg1(vent) : vent ? { leg1: vent, dy: 0 } : null;
  const tubeRows = shown ? [...new Set(shown.leg1.centres.map((c) => c.y))] : [];
  // Flared ends: drawn rounded over at the panel face (front view: the opening's outer edge) and flared at the inner end.
  const flare = vent ? flareRadius(p.vent) : 0;
  // Thickness of the panel the vent is mounted in.
  const tm = front ? tb : t;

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
  // Folded: in front of leg 2's opening, back to the mounting panel.
  const ventGap =
    vent && shown && tubeRows.length
      ? vent.fold
        ? front
          ? { x0: tb, x1: tb + vent.endClearance, y: tubeRows[0] + shown.dy }
          : { x0: ext.d - t - vent.endClearance, x1: ext.d - t, y: tubeRows[0] + shown.dy }
        : front
          ? { x0: vent.length, x1: vent.length + vent.endClearance, y: tubeRows[0] }
          : { x0: ext.d - vent.length - vent.endClearance, x1: ext.d - vent.length, y: tubeRows[0] }
      : null;
  const facing = vent?.endFaces === 'driver' ? 'driver' : front === !vent?.fold ? 'back panel' : 'baffle';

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
      {shown?.leg1.centres.map((_, i) => (
        <g key={`v${i}`}>
          {vent?.fold && <TubeFront v={shown.leg1} i={i} className="vent hidden" flare={0} leg2={{ dy: shown.dy, h: vent.fold.spacing }} />}
          <TubeFront v={shown.leg1} i={i} className={ventCls} flare={flare} />
        </g>
      ))}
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
        {vent?.fold &&
          shown &&
          tubeRows.map((y) => {
            const { tube, bore } = foldedSide(shown.leg1, shown.dy, y, vent.fold!, tm);
            return (
              <g key={`t${y}`} className="vent" transform={front ? undefined : `translate(${ext.d} 0) scale(-1 1)`}>
                <path d={tube} />
                <path d={bore} className="bore" />
              </g>
            );
          })}
        {vent &&
          !vent.fold &&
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
            title={`Vent back: free space at the tube's inner end${vent.fold ? ' (leg 2)' : ''}, to the ${facing}`}
          />
        )}
        <text x={ext.d / 2} y={-px(8)} textAnchor="middle" className="dim">
          D {r1(ext.d)}
        </text>
      </g>
    </svg>
  );
}

/**
 * Tube `i` of a straight placement (a folded vent's leg 1) seen from the front: its outside, airway and flare. `leg2`:
 * draw instead the folded vent's leg 2, `dy` from leg 1 and `h` high (its airway and far wall; the divider is leg 1's).
 */
function TubeFront({ v, i, className, flare, leg2 }: { v: VentPlacement; i: number; className: string; flare: number; leg2?: { dy: number; h: number } }) {
  const { x, y } = v.centres[i];
  const dy = leg2?.dy ?? 0;
  if (v.section.kind === 'round')
    return (
      <g className={className}>
        <circle cx={x} cy={y + dy} r={v.outerW / 2} />
        <circle cx={x} cy={y + dy} r={v.section.dia / 2} className="bore" />
        {flare > 0 && <circle cx={x} cy={y + dy} r={v.section.dia / 2 + flare} className="flare" />}
      </g>
    );
  const b = boreRect(v, i);
  const y0 = !leg2 ? y - v.outerH / 2 : dy < 0 ? y - v.outerH / 2 - leg2.h : y + v.outerH / 2;
  return (
    <g className={className}>
      <rect x={x - v.outerW / 2} y={y0} width={v.outerW} height={leg2 ? leg2.h : v.outerH} />
      <rect x={b.x} y={b.y + dy} width={b.w} height={b.h} className="bore" />
      {flare > 0 && (
        <rect x={b.x - flare} y={b.y - flare} width={b.w + 2 * flare} height={b.h + 2 * flare} rx={flare} ry={flare} className="flare" />
      )}
    </g>
  );
}

/**
 * A folded vent's row at leg 1's centre `y` in the side section (face at x = 0, the mounting panel `tm` thick): leg 1
 * from the face, the turn, and leg 2 `dy` away back to its opening.
 */
function foldedSide(leg1: VentPlacement, dy: number, y: number, f: NonNullable<VentPlacement['fold']>, tm: number) {
  const s = Math.sign(dy);
  const X = (z: number) => tm + z;
  if (leg1.section.kind === 'round') {
    const [d, od] = [leg1.section.dia / 2, leg1.outerW / 2];
    return foldedTube(
      { n1: y + s * d, f1: y - s * d, on1: y + s * od, of1: y - s * od, d: dy, on2: y + dy - s * od, of2: y + dy + s * od },
      { in: X(f.corner - od), tip: X(f.corner - d), end: X(f.corner + d), out: X(f.corner + od), open: X(f.open) },
    );
  }
  const b = boreRect(leg1, leg1.centres.findIndex((c) => c.y === y));
  const [n1, f1] = s < 0 ? [b.y, b.y + b.h] : [b.y + b.h, b.y];
  const wall = f.divider ?? 0;
  const half = (f.gap ?? 0) / 2;
  return foldedTube(
    { n1, f1, on1: n1 + s * wall, of1: y - (s * leg1.outerH) / 2, d: dy, on2: n1 + s * wall, of2: n1 + dy + s * wall },
    { in: X(f.corner - half), tip: X(f.corner - half), end: X(f.corner + half), out: X(f.corner + half + wall), open: X(f.open) },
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

