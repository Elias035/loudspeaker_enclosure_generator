import type { DriverTS } from './ventModel';

/**
 * VituixCAD's local driver database (VituixCAD_Drivers.txt): tab-delimited text, a header row of parameter names with
 * units in brackets (`Re [ohm]`, `Mms [g]`), decimal point. Columns are found by name, so their order doesn't matter.
 */
export interface DriverDbRow {
  manufacturer: string;
  model: string;
  /** Every column by its name without the unit (`Re`, `fs`, `Mms`), as text. */
  values: Record<string, string>;
}

export class DriverDbError extends Error {}

/** Header name without its unit: `Re [ohm]` → `Re`. */
const key = (h: string) => h.replace(/\s*\[.*\]\s*$/, '').trim();

export function parseDriverDb(text: string): DriverDbRow[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) throw new DriverDbError('the file is empty');
  const head = lines[0].split('\t').map(key);
  const iM = head.indexOf('Manufacturer');
  const iN = head.indexOf('Model');
  if (iM < 0 || iN < 0) throw new DriverDbError('not a VituixCAD driver database (no Manufacturer and Model columns)');
  return lines.slice(1).map((line) => {
    const cells = line.split('\t');
    const values: Record<string, string> = {};
    head.forEach((h, i) => (values[h] = (cells[i] ?? '').trim()));
    return { manufacturer: values.Manufacturer, model: values.Model, values };
  });
}

/** The row for a driver, by manufacturer and model as VituixCAD stores them (case and spacing ignored). */
export function findDriver(rows: DriverDbRow[], manufacturer: string, model: string): DriverDbRow | undefined {
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  return rows.find((r) => norm(r.manufacturer) === norm(manufacturer) && norm(r.model) === norm(model));
}

/**
 * The T/S parameters the model needs. Like VituixCAD, missing ones are calculated from the others where possible
 * (Rms from Qms, Cms from fs or Vas, BL from Qes). Throws listing what can't be found.
 */
export function driverTS(row: DriverDbRow): DriverTS {
  const v = (k: string): number | undefined => {
    const n = Number(row.values[k]);
    return row.values[k] !== '' && row.values[k] !== undefined && Number.isFinite(n) && n > 0 ? n : undefined;
  };
  const re = v('Re');
  const sd = v('Sd');
  const mms = v('Mms');
  const fs = v('fs');
  let cms = v('Cms');
  if (cms === undefined && fs && mms) cms = 1e3 / ((2 * Math.PI * fs) ** 2 * mms * 1e-3);
  if (cms === undefined && v('Vas') && sd) cms = (v('Vas')! * 1e-3) / (1.4e5 * (sd * 1e-4) ** 2) * 1e3;
  const w = fs ? 2 * Math.PI * fs : cms && mms ? 1 / Math.sqrt(cms * 1e-3 * mms * 1e-3) : undefined;
  let rms = v('Rms');
  if (rms === undefined && w && mms && v('Qms')) rms = (w * mms * 1e-3) / v('Qms')!;
  let bl = v('BL');
  if (bl === undefined && w && mms && re && v('Qes')) bl = Math.sqrt((w * mms * 1e-3 * re) / v('Qes')!);
  const missing = Object.entries({ Re: re, Sd: sd, Mms: mms, Cms: cms, Rms: rms, BL: bl })
    .filter(([, x]) => x === undefined)
    .map(([k]) => k);
  if (missing.length) throw new DriverDbError(`${row.manufacturer} ${row.model}: missing ${missing.join(', ')} in the driver database`);
  return { re: re!, bl: bl!, sd: sd!, mms: mms!, cms: cms!, rms: rms! };
}
