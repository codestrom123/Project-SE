// The tax rule (SRS 3.2.3), kept in one place so the owner pages, the payment and the admin rates agree.
//   annual value = area (sq ft) x base rate for the zone and property type (rupees per sq ft per year)
//   property tax = annual value x tax rate %   (rounded to the nearest rupee)
import { ZONES, TYPES } from '../shared/labels.js';
import { rupees } from './db.js';

export function taxPercent(db) {
  return Number(db.get("SELECT value FROM settings WHERE key = 'tax_percent'")?.value || 0);
}

export function baseRate(db, zone, type) {
  return db.get('SELECT base_rate FROM rates WHERE zone = ? AND type = ?', zone, type)?.base_rate ?? null;
}

// works in paise; returns both paise (for storing) and rupees (for showing)
export function computeTax(db, { zone, type, area }) {
  const rate = baseRate(db, zone, type);
  if (rate === null) return null;
  const percent = taxPercent(db);
  const annualValue = Math.round(area * rate);
  const tax = Math.round((annualValue * percent) / 100 / 100) * 100;
  return {
    zone,
    zoneLabel: ZONES[zone],
    type,
    typeLabel: TYPES[type],
    area,
    baseRatePaise: rate,
    annualValuePaise: annualValue,
    taxPaise: tax,
    baseRate: rupees(rate),
    annualValue: rupees(annualValue),
    percent,
    tax: rupees(tax),
  };
}

export function rateTable(db) {
  const rows = db.all('SELECT zone, type, base_rate FROM rates');
  const grid = {};
  for (const z of Object.keys(ZONES)) {
    grid[z] = {};
    for (const t of Object.keys(TYPES)) {
      const r = rows.find((x) => x.zone === z && x.type === t);
      grid[z][t] = r ? rupees(r.base_rate) : null;
    }
  }
  return { zones: ZONES, types: TYPES, grid, percent: taxPercent(db) };
}

// checks the zone / type / area fields shared by the property form and the public calculator
export function checkPlace(body) {
  const errors = [];
  const zone = String(body.zone || '');
  const type = String(body.type || '');
  const areaText = String(body.area ?? '').trim();
  if (!ZONES[zone]) errors.push('Choose the zone your property is in.');
  if (!TYPES[type]) errors.push('Choose the property type.');
  const area = /^\d+$/.test(areaText) ? Number(areaText) : NaN;
  if (!Number.isInteger(area) || area < 50 || area > 100000) errors.push('Area must be a whole number of square feet between 50 and 100000.');
  return { errors, zone, type, area };
}
