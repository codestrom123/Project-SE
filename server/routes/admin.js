// The tax office side: overview, verify properties, tax rates, payments and the report (SRS 3.2.5).
import express from 'express';
import { now, taxYear, toPaise, rupees } from '../db.js';
import { needRole } from '../auth.js';
import { bad, notFound, idOf, propertyView, paymentView, PAYMENT_SQL } from '../lib.js';
import { rateTable } from '../tax.js';
import { ZONES, TYPES } from '../../shared/labels.js';

export default function adminRoutes(db) {
  const r = express.Router();
  r.use('/admin', needRole('ADMIN'));

  r.get('/admin/summary', (_req, res) => {
    const year = taxYear();
    const one = (sql, ...p) => db.get(sql, ...p);
    const pending = db.all("SELECT * FROM properties WHERE status = 'PENDING' ORDER BY id LIMIT 5").map((p) => propertyView(db, p));
    const verified = db.all("SELECT * FROM properties WHERE status = 'VERIFIED'").map((p) => propertyView(db, p));
    res.json({
      taxYear: year,
      owners: one("SELECT COUNT(*) AS n FROM users WHERE role = 'OWNER'").n,
      properties: one('SELECT COUNT(*) AS n FROM properties').n,
      pendingCount: one("SELECT COUNT(*) AS n FROM properties WHERE status = 'PENDING'").n,
      collected: rupees(one("SELECT COALESCE(SUM(amount),0) AS s FROM payments WHERE status = 'SUCCESS' AND tax_year = ?", year).s),
      paidCount: one("SELECT COUNT(*) AS n FROM payments WHERE status = 'SUCCESS' AND tax_year = ?", year).n,
      failedCount: one("SELECT COUNT(*) AS n FROM payments WHERE status = 'FAILED' AND tax_year = ?", year).n,
      outstanding: verified.reduce((s, p) => s + p.due, 0),
      unpaidCount: verified.filter((p) => !p.paid).length,
      pending,
    });
  });

  r.get('/admin/users', (_req, res) => {
    const rows = db.all(`
      SELECT u.id, u.name, u.email, u.mobile, u.address, u.created_at,
             (SELECT COUNT(*) FROM properties p WHERE p.owner_id = u.id) AS properties,
             (SELECT COALESCE(SUM(amount),0) FROM payments pay WHERE pay.owner_id = u.id AND pay.status = 'SUCCESS') AS paid
      FROM users u WHERE u.role = 'OWNER' ORDER BY u.name`);
    res.json(rows.map((u) => ({ ...u, paid: rupees(u.paid), createdAt: u.created_at })));
  });

  r.get('/admin/properties', (req, res) => {
    const status = String(req.query.status || 'PENDING');
    const q = `%${String(req.query.q || '').trim()}%`;
    const where = status === 'ALL' ? '1' : 'p.status = ?';
    const params = status === 'ALL' ? [] : [status];
    const rows = db.all(
      `SELECT p.*, u.name AS account_name, u.mobile AS account_mobile FROM properties p JOIN users u ON u.id = p.owner_id
       WHERE ${where} AND (p.property_code LIKE ? OR p.owner_name LIKE ? OR p.address LIKE ?) ORDER BY p.id DESC`,
      ...params, q, q, q,
    );
    const counts = Object.fromEntries(db.all('SELECT status, COUNT(*) AS n FROM properties GROUP BY status').map((x) => [x.status, x.n]));
    res.json({
      counts,
      properties: rows.map((p) => ({ ...propertyView(db, p), accountName: p.account_name, accountMobile: p.account_mobile })),
    });
  });

  r.post('/admin/properties/:id/verify', (req, res) => {
    const p = db.get('SELECT * FROM properties WHERE id = ?', idOf(req.params.id));
    if (!p) return notFound(res);
    if (p.status !== 'PENDING') return bad(res, 'Only properties waiting for verification can be checked.', 409);
    const decision = String(req.body?.decision || '');
    const reason = String(req.body?.reason || '').trim();
    if (decision === 'approve') {
      db.run("UPDATE properties SET status = 'VERIFIED', reject_reason = '', checked_at = ? WHERE id = ?", now(), p.id);
    } else if (decision === 'reject') {
      if (reason.length < 5) return bad(res, 'Write a short reason so the owner knows what to fix.');
      db.run("UPDATE properties SET status = 'REJECTED', reject_reason = ?, checked_at = ? WHERE id = ?", reason, now(), p.id);
    } else {
      return bad(res, 'Choose approve or reject.');
    }
    res.json(propertyView(db, db.get('SELECT * FROM properties WHERE id = ?', p.id)));
  });

  r.get('/admin/rates', (_req, res) => res.json(rateTable(db)));

  // rates are rupees per sq ft per year; the tax rate is a percentage of the annual value
  r.put('/admin/rates', (req, res) => {
    const grid = req.body?.grid || {};
    const percentText = String(req.body?.percent ?? '').trim();
    const errors = [];
    const updates = [];
    for (const z of Object.keys(ZONES)) {
      for (const t of Object.keys(TYPES)) {
        const paise = toPaise(grid?.[z]?.[t]);
        if (paise === null || paise <= 0 || paise > 1000000) errors.push(`${ZONES[z]}, ${TYPES[t]}: enter a rate above 0 (up to 10000).`);
        else updates.push([z, t, paise]);
      }
    }
    const percent = /^\d+(\.\d{1,2})?$/.test(percentText) ? Number(percentText) : NaN;
    if (!(percent > 0 && percent <= 50)) errors.push('Tax rate must be more than 0 and at most 50 per cent.');
    if (errors.length) return bad(res, errors);
    db.tx(() => {
      for (const [z, t, paise] of updates) db.run('UPDATE rates SET base_rate = ? WHERE zone = ? AND type = ?', paise, z, t);
      db.run("UPDATE settings SET value = ? WHERE key = 'tax_percent'", String(percent));
    });
    res.json(rateTable(db));
  });

  function paymentRows(req) {
    const status = String(req.query.status || 'ALL');
    const year = String(req.query.year || taxYear());
    const conds = ["pay.status <> 'PENDING'"];
    const params = [];
    if (status !== 'ALL') { conds.push('pay.status = ?'); params.push(status); }
    if (year !== 'ALL') { conds.push('pay.tax_year = ?'); params.push(year); }
    return db.all(`${PAYMENT_SQL} WHERE ${conds.join(' AND ')} ORDER BY pay.id DESC`, ...params).map(paymentView);
  }

  r.get('/admin/payments', (req, res) => {
    const rows = paymentRows(req);
    const years = db.all('SELECT DISTINCT tax_year FROM payments ORDER BY tax_year DESC').map((x) => x.tax_year);
    res.json({
      payments: rows,
      years: years.length ? years : [taxYear()],
      total: rows.filter((p) => p.status === 'SUCCESS').reduce((s, p) => s + p.amount, 0),
      successCount: rows.filter((p) => p.status === 'SUCCESS').length,
      failedCount: rows.filter((p) => p.status === 'FAILED').length,
    });
  });

  r.get('/admin/payments.csv', (req, res) => {
    const rows = paymentRows(req);
    const cell = (v) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const head = ['Receipt No', 'Transaction ID', 'Date', 'Tax Year', 'Property ID', 'Owner Name', 'Account Email', 'Method', 'Status', 'Amount (Rs)'];
    const lines = rows.map((p) => [p.receiptNo, p.txnId, p.completedAt, p.taxYear, p.propertyCode, p.ownerName, p.accountEmail, p.methodLabel, p.statusLabel, p.amount.toFixed(2)].map(cell).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="property-tax-payments-${String(req.query.year || taxYear())}.csv"`);
    res.send([head.join(','), ...lines].join('\r\n') + '\r\n');
  });

  return r;
}
