// Demo data for the prototype. "npm run seed" wipes the database and loads it again.
// Every name, Property ID and address here is made up.
import { fileURLToPath } from 'node:url';
import { openDb, now, today, taxYear } from './db.js';
import { hashPassword } from './auth.js';
import { computeTax } from './tax.js';

// starting rate card: rupees per sq ft per year, by zone and type
const RATES = {
  A: { RESIDENTIAL: 30, COMMERCIAL: 60, INDUSTRIAL: 45, VACANT: 10 },
  B: { RESIDENTIAL: 22, COMMERCIAL: 45, INDUSTRIAL: 34, VACANT: 7 },
  C: { RESIDENTIAL: 15, COMMERCIAL: 30, INDUSTRIAL: 24, VACANT: 5 },
};
export const START_PERCENT = '12';

export function loadRates(db) {
  for (const [zone, row] of Object.entries(RATES)) {
    for (const [type, rate] of Object.entries(row)) {
      db.run('INSERT OR REPLACE INTO rates (zone, type, base_rate) VALUES (?, ?, ?)', zone, type, rate * 100);
    }
  }
  db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('tax_percent', ?)", START_PERCENT);
}

const daysAgo = (n, hour = 11) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 15, 0, 0);
  return d;
};

export function seed(db) {
  db.exec('DELETE FROM payments; DELETE FROM properties; DELETE FROM users; DELETE FROM rates; DELETE FROM settings;');
  loadRates(db);

  const user = (name, email, mobile, address, password, role = 'OWNER') => Number(db.run(
    'INSERT INTO users (name, email, mobile, address, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    name, email, mobile, address, hashPassword(password), role, now(daysAgo(90)),
  ).lastInsertRowid);

  user('Tax Office Admin', 'admin@opms.test', '9000000001', 'Property Tax Department, Sample Municipal Corporation Bhavan', 'admin123', 'ADMIN');
  const ritika = user('Ritika Sen', 'ritika@opms.test', '9830012345', '14/2 Lake View Road, Ward 12, Sample City 700029', 'owner123');
  const arnab = user('Arnab Ghosh', 'arnab@opms.test', '9831054321', '7 Station Lane, Ward 31, Sample City 700084', 'owner123');
  const farhan = user('Farhan Ali', 'farhan@opms.test', '9874011223', '22 Canal Side Street, Ward 45, Sample City 700100', 'owner123');

  const prop = (owner, code, ownerName, address, zone, type, area, status, ago, reason = '') => Number(db.run(
    `INSERT INTO properties (property_code, owner_id, owner_name, address, zone, type, area, status, reject_reason, created_at, checked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    code, owner, ownerName, address, zone, type, area, status, reason, now(daysAgo(ago)),
    status === 'PENDING' ? null : now(daysAgo(ago - 2)),
  ).lastInsertRowid);

  const flat = prop(ritika, 'SMC-A-10234', 'Ritika Sen', 'Flat 3B, 14/2 Lake View Road, Ward 12', 'A', 'RESIDENTIAL', 1200, 'VERIFIED', 80);
  prop(ritika, 'SMC-B-20511', 'Ritika Sen', 'Shop 5, Market Complex, 9 Park Street, Ward 20', 'B', 'COMMERCIAL', 450, 'VERIFIED', 40);
  const house = prop(arnab, 'SMC-C-30987', 'Arnab Ghosh', '7 Station Lane, Ward 31', 'C', 'RESIDENTIAL', 900, 'VERIFIED', 60);
  prop(arnab, 'SMC-A-10877', 'Arnab Ghosh and Sons', 'Unit 2, Industrial Estate, Ward 8', 'A', 'INDUSTRIAL', 3000, 'PENDING', 3);
  prop(farhan, 'SMC-B-21004', 'Farhan Ali', 'Plot 18, Canal Side Street, Ward 45', 'B', 'VACANT', 2400, 'REJECTED', 20,
    'The Property ID does not match this address in our records. Please check your last tax bill.');
  prop(farhan, 'SMC-C-31150', 'Farhan Ali', '22 Canal Side Street, Ward 45', 'C', 'RESIDENTIAL', 750, 'PENDING', 1);

  let receipt = 0;
  const pay = (propertyId, owner, year, method, status, ago, txn) => {
    const p = db.get('SELECT * FROM properties WHERE id = ?', propertyId);
    const q = computeTax(db, p);
    const when = now(daysAgo(ago));
    const receiptNo = status === 'SUCCESS' ? `SMC/PT/${year}/${String(++receipt).padStart(5, '0')}` : null;
    db.run(
      `INSERT INTO payments (property_id, owner_id, tax_year, amount, annual_value, base_rate, tax_percent, method, status, txn_id, receipt_no, created_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      propertyId, owner, year, q.taxPaise, q.annualValuePaise, q.baseRatePaise, START_PERCENT, method, status, txn, receiptNo, when, when,
    );
  };
  const year = taxYear();
  const lastStart = Number(year.slice(0, 4)) - 1;
  const lastYear = `${lastStart}-${String((lastStart + 1) % 100).padStart(2, '0')}`;
  const stamp = (ago) => today(daysAgo(ago)).replace(/-/g, '');

  // last year's payment: mid-February of that tax year, so it always falls inside it
  const lastAgo = Math.max(1, Math.round((Date.now() - new Date(lastStart + 1, 1, 14).getTime()) / 86400000));
  pay(flat, ritika, lastYear, 'UPI', 'SUCCESS', lastAgo, `TXN${stamp(lastAgo)}A41C07`);
  receipt = 0;
  pay(flat, ritika, year, 'UPI', 'SUCCESS', 12, `TXN${stamp(12)}3F9B2E`);
  pay(house, arnab, year, 'NETBANKING', 'FAILED', 6, `TXN${stamp(6)}C0D115`);

  return `Demo data loaded for ${year}: 1 admin, 3 owners, 6 properties, 3 payments.`;
}

// "npm run seed"
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const db = openDb();
  console.log(seed(db));
  db.close();
}
