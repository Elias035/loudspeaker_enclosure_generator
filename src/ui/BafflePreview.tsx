import type { Box, Driver, Project, VentPlacement } from '../core/types';
import { driverPositions, slotReserve } from '../core/layout';
import { cutoutOutline, flangeOutline, profileOutline, type Outline } from '../core/driver';
import { boreRect } from '../core/vent';
import { dirSign, isVertical, placedLegs } from '../core/ventLegs';
import { facedPanel } from '../core/ventJet';
import { baffleOf } from '../core/bounds';
import { flareRadius } from '../core/ventEnds';
import { bentTube, flaredTube, foldedTube } from './ventPaths';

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
  // Folded: one drawing per row and way it turns.
  const folds = vent?.fold
    ? vent.centres.flatMap((c, i, all) => (all.findIndex((o, j) => o.y === c.y && vent.fold!.dirs[j] === vent.fold!.dirs[i]) === i ? [i] : []))
    : [];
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
  // Folded: in front of leg 2's opening, in the view that shows it (a U-turn sideways: neither does).
  const X = (z: number) => (front ? tm + z : ext.d - tm - z); // depth from the mounting panel, in the side section
  let ventGap: GapLine | null = null;
  let frontGap: GapLine | null = null;
  if (vent?.fold) {
    const { free } = placedLegs(vent, 0);
    const my = (free.y0 + free.y1) / 2;
    if (vent.fold.angle === 90) {
      if (isVertical(vent.fold.dirs[0])) ventGap = { x: X(vent.fold.corner), y0: free.y0, y1: free.y1 };
      else frontGap = { x0: free.x0, x1: free.x1, y: my };
    } else if (isVertical(vent.fold.dirs[0])) {
      const [a, b] = [X(free.z0), X(free.z1)];
      ventGap = { x0: Math.min(a, b), x1: Math.max(a, b), y: my };
    }
  } else if (vent && tubeRows.length) {
    ventGap = front
      ? { x0: vent.length, x1: vent.length + vent.endClearance, y: tubeRows[0] }
      : { x0: ext.d - vent.length - vent.endClearance, x1: ext.d - vent.length, y: tubeRows[0] };
  }
  const facing = !vent ? '' : vent.endFaces === 'driver' ? 'driver' : facedPanel(vent);
  const gapTitle = `Vent back: free space at the tube's inner end${vent?.fold ? ' (leg 2)' : ''}, to the ${facing}`;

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
      {vent?.centres.map((_, i) => (
        <g key={`v${i}`}>
          {vent.fold && <Leg2Front v={vent} i={i} />}
          <TubeFront v={vent} i={i} className={ventCls} flare={flare} />
        </g>
      ))}
      {frontGap && <Gap line={frontGap} fontSize={fontSize} title={gapTitle} />}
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
          folds.map((i) => {
            const { tube, bore } = foldedSide(vent, i, tm);
            return (
              <g key={`t${i}`} className="vent" transform={front ? undefined : `translate(${ext.d} 0) scale(-1 1)`}>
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
            line={{ x0: deepest.driver.mountDepth, x1: ext.d - t, y: deepest.y }}
            fontSize={fontSize}
            title={`Driver back: ${deepest.driver.name} to the back panel`}
          />
        )}
        {ventGap && <Gap line={ventGap} fontSize={fontSize} title={gapTitle} />}
        <text x={ext.d / 2} y={-px(8)} textAnchor="middle" className="dim">
          D {r1(ext.d)}
        </text>
      </g>
    </svg>
  );
}

/** Tube `i` (folded: its leg 1, with the opening) seen from the front: its outside, airway and flare. */
function TubeFront({ v, i, className, flare }: { v: VentPlacement; i: number; className: string; flare: number }) {
  const { x, y } = v.centres[i];
  if (v.section.kind === 'round')
    return (
      <g className={className}>
        <circle cx={x} cy={y} r={v.outerW / 2} />
        <circle cx={x} cy={y} r={v.section.dia / 2} className="bore" />
        {flare > 0 && <circle cx={x} cy={y} r={v.section.dia / 2 + flare} className="flare" />}
      </g>
    );
  const b = boreRect(v, i);
  return (
    <g className={className}>
      <rect x={x - v.outerW / 2} y={y - v.outerH / 2} width={v.outerW} height={v.outerH} />
      <rect x={b.x} y={b.y} width={b.w} height={b.h} className="bore" />
      {flare > 0 && (
        <rect x={b.x - flare} y={b.y - flare} width={b.w + 2 * flare} height={b.h + 2 * flare} rx={flare} ry={flare} className="flare" />
      )}
    </g>
  );
}

/** The airway of leg 1 of tube `i` on the panel. */
function airway(v: VentPlacement, i: number): { x: number; y: number; w: number; h: number } {
  if (v.section.kind === 'rect') return boreRect(v, i);
  const d = v.section.dia;
  return { x: v.centres[i].x - d / 2, y: v.centres[i].y - d / 2, w: d, h: d };
}

/** Leg 2 of folded tube `i` seen from the front, dashed (always behind the panel): across the box, or beside leg 1. */
function Leg2Front({ v, i }: { v: VentPlacement; i: number }) {
  const f = v.fold!;
  const { leg2: o } = placedLegs(v, i);
  const b = airway(v, i);
  const vertical = isVertical(f.dirs[i]);
  if (f.angle === 180) {
    const d = dirSign(f.dirs[i]) * f.spacing!;
    const [dx, dy] = vertical ? [0, d] : [d, 0];
    if (v.section.kind === 'round') {
      const { x, y } = v.centres[i];
      return (
        <g className="vent hidden">
          <circle cx={x + dx} cy={y + dy} r={v.outerW / 2} />
          <circle cx={x + dx} cy={y + dy} r={v.section.dia / 2} className="bore" />
        </g>
      );
    }
    return (
      <g className="vent hidden">
        <rect x={o.x0} y={o.y0} width={o.x1 - o.x0} height={o.y1 - o.y0} />
        <rect x={b.x + dx} y={b.y + dy} width={b.w} height={b.h} className="bore" />
      </g>
    );
  }
  return (
    <g className="vent hidden">
      <rect x={o.x0} y={o.y0} width={o.x1 - o.x0} height={o.y1 - o.y0} />
      <rect
        x={vertical ? b.x : o.x0}
        y={vertical ? o.y0 : b.y}
        width={vertical ? b.w : o.x1 - o.x0}
        height={vertical ? o.y1 - o.y0 : b.h}
        className="bore"
      />
    </g>
  );
}

/**
 * Folded tube `i` in the side section (face at x = 0, the mounting panel `tm` thick): turning up or down, both legs;
 * turning sideways, leg 1 to the end of the fold (leg 2 runs towards or away from the viewer there).
 */
function foldedSide(v: VentPlacement, i: number, tm: number): { tube: string; bore: string } {
  const f = v.fold!;
  const X = (z: number) => tm + z;
  const { leg1, leg2 } = placedLegs(v, i);
  const b = airway(v, i);
  const vertical = isVertical(f.dirs[i]);
  const s = vertical ? dirSign(f.dirs[i]) : 1;
  const half = (vertical ? b.h : b.w) / 2;
  // Leg 1's edges towards leg 2 and away from it: airway and outside.
  const [n, fa] = s > 0 ? [b.y + b.h, b.y] : [b.y, b.y + b.h];
  const [on, of] = s > 0 ? [leg1.y1, leg1.y0] : [leg1.y0, leg1.y1];
  const end = f.angle === 180 && f.gap !== undefined ? f.corner + f.gap / 2 : f.corner + half;
  if (!vertical)
    return { tube: `M 0 ${of} H ${X(leg1.z1)} V ${on} H 0 Z`, bore: `M 0 ${fa} H ${X(end)} V ${n} H 0 Z` };
  if (f.angle === 90)
    return bentTube(
      { on, of, n, f: fa, end: s > 0 ? leg2.y1 : leg2.y0 },
      { o0: X(leg2.z0), o1: X(leg2.z1), a0: X(f.corner - half), a1: X(f.corner + half) },
    );
  const d = s * f.spacing!;
  const opening = X(f.corner - f.leg2);
  if (f.gap === undefined) {
    const od = v.outerH / 2;
    const y = v.centres[i].y;
    return foldedTube(
      { n1: n, f1: fa, on1: on, of1: of, d, on2: y + d - s * od, of2: y + d + s * od },
      { in: X(f.corner - od), tip: X(f.corner - half), end: X(end), out: X(leg1.z1), open: opening },
    );
  }
  const wall = s * f.divider!;
  const tip = X(f.corner - f.gap / 2);
  return foldedTube(
    { n1: n, f1: fa, on1: n + wall, of1: of, d, on2: n + wall, of2: n + d + wall },
    { in: tip, tip, end: X(end), out: X(leg1.z1), open: opening },
  );
}

/** A flange or cutout seen from the front, centred at (x, y): a rounded rectangle (a circle when round). */
export function OutlineShape({ o, x, y, className }: { o: Outline; x: number; y: number; className?: string }) {
  return <rect x={x - o.w / 2} y={y - o.h / 2} width={o.w} height={o.h} rx={o.r} ry={o.r} className={className} />;
}

/** A free-space dimension: a level line at `y`, or an upright one at `x`. */
type GapLine = { x0: number; x1: number; y: number } | { x: number; y0: number; y1: number };

/** A free-space dimension drawn as a line with end ticks and its length beside it. */
function Gap({ line: l, fontSize, title }: { line: GapLine; fontSize: number; title: string }) {
  const tick = fontSize * 0.4;
  if ('x' in l)
    return (
      <g className="gap">
        <title>{title}</title>
        <line x1={l.x} y1={l.y0} x2={l.x} y2={l.y1} />
        <line x1={l.x - tick} y1={l.y0} x2={l.x + tick} y2={l.y0} />
        <line x1={l.x - tick} y1={l.y1} x2={l.x + tick} y2={l.y1} />
        <text x={l.x - tick - fontSize * 0.2} y={(l.y0 + l.y1) / 2 + fontSize / 3} textAnchor="end" className="dim">
          {r1(l.y1 - l.y0)}
        </text>
      </g>
    );
  return (
    <g className="gap">
      <title>{title}</title>
      <line x1={l.x0} y1={l.y} x2={l.x1} y2={l.y} />
      <line x1={l.x0} y1={l.y - tick} x2={l.x0} y2={l.y + tick} />
      <line x1={l.x1} y1={l.y - tick} x2={l.x1} y2={l.y + tick} />
      <text x={(l.x0 + l.x1) / 2} y={l.y - tick - fontSize * 0.2} textAnchor="middle" className="dim">
        {r1(l.x1 - l.x0)}
      </text>
    </g>
  );
}

/** Driver outline in the side section: upper edge front to back, then the lower edge back to front. */
function outlinePoints(driver: Driver, y: number): string {
  const pts = profileOutline(driver);
  return [...pts.map(([z, r]) => `${z},${y - r}`), ...[...pts].reverse().map(([z, r]) => `${z},${y + r}`)].join(' ');
}

