// SQLite through Node's built-in node:sqlite. Money is kept in paise (whole numbers) so totals never drift.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_DB = path.join(ROOT, 'data', 'opms.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  mobile TEXT NOT NULL UNIQUE,
  address TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'OWNER' CHECK (role IN ('OWNER','ADMIN')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS properties (
  id INTEGER PRIMARY KEY,
  property_code TEXT NOT NULL,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  owner_name TEXT NOT NULL,
  address TEXT NOT NULL,
  zone TEXT NOT NULL CHECK (zone IN ('A','B','C')),
  type TEXT NOT NULL CHECK (type IN ('RESIDENTIAL','COMMERCIAL','INDUSTRIAL','VACANT')),
  area INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','VERIFIED','REJECTED')),
  reject_reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  checked_at TEXT
);
-- a rejected entry may be added again with the same Property ID; a live one may not
CREATE UNIQUE INDEX IF NOT EXISTS uq_property_code ON properties(property_code) WHERE status <> 'REJECTED';
CREATE TABLE IF NOT EXISTS rates (
  zone TEXT NOT NULL,
  type TEXT NOT NULL,
  base_rate INTEGER NOT NULL,
  PRIMARY KEY (zone, type)
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  property_id INTEGER NOT NULL REFERENCES properties(id),
  owner_id INTEGER NOT NULL REFERENCES users(id),
  tax_year TEXT NOT NULL,
  amount INTEGER NOT NULL,
  annual_value INTEGER NOT NULL,
  base_rate INTEGER NOT NULL,
  tax_percent TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'UPI' CHECK (method IN ('UPI','CARD','NETBANKING')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SUCCESS','FAILED')),
  txn_id TEXT UNIQUE,
  receipt_no TEXT UNIQUE,
  created_at TEXT NOT NULL,
  completed_at TEXT
);
-- one successful payment per property per tax year (SRS 3.3.6: no duplicate payment entries)
CREATE UNIQUE INDEX IF NOT EXISTS uq_paid_once ON payments(property_id, tax_year) WHERE status = 'SUCCESS';
CREATE INDEX IF NOT EXISTS idx_payments_owner ON payments(owner_id);
CREATE INDEX IF NOT EXISTS idx_properties_owner ON properties(owner_id);
`;

export function openDb(file = process.env.OPMS_DB || DEFAULT_DB) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  return wrap(db);
}

// small helpers so route code reads like plain SQL
function wrap(db) {
  const cache = new Map();
  const prep = (sql) => {
    if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
    return cache.get(sql);
  };
  return {
    raw: db,
    all: (sql, ...p) => prep(sql).all(...p),
    get: (sql, ...p) => prep(sql).get(...p),
    run: (sql, ...p) => prep(sql).run(...p),
    exec: (sql) => db.exec(sql),
    tx(fn) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const out = fn();
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    close: () => db.close(),
  };
}

// ---- dates: always the local calendar date, not UTC ----
const pad = (n) => String(n).padStart(2, '0');
export function today(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function now(d = new Date()) {
  return `${today(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// the municipal tax year runs April to March: December 2026 is in "2026-27"
export function taxYear(d = new Date()) {
  const start = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

// ---- money: rupees typed by the user -> paise ----
export function toPaise(raw) {
  const s = String(raw ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}
export const rupees = (paise) => (paise || 0) / 100;
