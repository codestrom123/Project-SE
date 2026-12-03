// Paying the tax through the sandbox gateway, receipts and payment history (SRS 3.2.4, 3.2.5).
import express from 'express';
import { now, taxYear } from '../db.js';
import { needRole, needLogin } from '../auth.js';
import { bad, notFound, idOf, newTxnId, nextReceiptNo, paymentView, PAYMENT_SQL } from '../lib.js';
import { computeTax } from '../tax.js';
import { METHODS } from '../../shared/labels.js';

export default function paymentRoutes(db) {
  const r = express.Router();
  const owner = needRole('OWNER');

  // step 1: the owner starts a payment; the amount is fixed now from the current rates
  r.post('/properties/:id/payments', owner, (req, res) => {
    const p = db.get('SELECT * FROM properties WHERE id = ?', idOf(req.params.id));
    if (!p || p.owner_id !== req.user.id) return notFound(res);
    if (p.status !== 'VERIFIED') return bad(res, 'Tax can be paid once the tax office has verified this property.', 409);
    const method = String(req.body?.method || 'UPI');
    if (!METHODS[method]) return bad(res, 'Choose UPI, debit card or net banking.');
    const year = taxYear();
    if (db.get("SELECT 1 FROM payments WHERE property_id = ? AND tax_year = ? AND status = 'SUCCESS'", p.id, year)) {
      return bad(res, `Tax for ${year} is already paid for this property.`, 409);
    }
    const q = computeTax(db, p);
    const open = db.get("SELECT id FROM payments WHERE property_id = ? AND tax_year = ? AND status = 'PENDING'", p.id, year);
    let id;
    if (open) {
      // reuse an unfinished attempt instead of piling up rows
      db.run('UPDATE payments SET amount = ?, annual_value = ?, base_rate = ?, tax_percent = ?, method = ?, created_at = ? WHERE id = ?',
        q.taxPaise, q.annualValuePaise, q.baseRatePaise, String(q.percent), method, now(), open.id);
      id = open.id;
    } else {
      id = Number(db.run(
        `INSERT INTO payments (property_id, owner_id, tax_year, amount, annual_value, base_rate, tax_percent, method, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
        p.id, req.user.id, year, q.taxPaise, q.annualValuePaise, q.baseRatePaise, String(q.percent), method, now(),
      ).lastInsertRowid);
    }
    res.status(201).json({ id });
  });

  // step 2: the sandbox gateway answers success or failure
  r.post('/payments/:id/complete', owner, (req, res) => {
    const pay = db.get('SELECT * FROM payments WHERE id = ?', idOf(req.params.id));
    if (!pay || pay.owner_id !== req.user.id) return notFound(res);
    if (pay.status !== 'PENDING') return bad(res, 'This payment has already been completed.', 409);
    const outcome = String(req.body?.outcome || '');
    if (!['success', 'failure'].includes(outcome)) return bad(res, 'Unknown gateway reply.');
    const method = req.body?.method && METHODS[req.body.method] ? req.body.method : pay.method;
    try {
      db.tx(() => {
        if (outcome === 'success') {
          if (db.get("SELECT 1 FROM payments WHERE property_id = ? AND tax_year = ? AND status = 'SUCCESS'", pay.property_id, pay.tax_year)) {
            throw Object.assign(new Error('dup'), { dup: true });
          }
          db.run("UPDATE payments SET status = 'SUCCESS', method = ?, txn_id = ?, receipt_no = ?, completed_at = ? WHERE id = ?",
            method, newTxnId(), nextReceiptNo(db, pay.tax_year), now(), pay.id);
        } else {
          db.run("UPDATE payments SET status = 'FAILED', method = ?, txn_id = ?, completed_at = ? WHERE id = ?",
            method, newTxnId(), now(), pay.id);
        }
      });
    } catch (e) {
      if (e.dup || /UNIQUE/.test(e.message)) {
        db.run("UPDATE payments SET status = 'FAILED', completed_at = ? WHERE id = ? AND status = 'PENDING'", now(), pay.id);
        return bad(res, `Tax for ${pay.tax_year} is already paid for this property, so this payment was stopped.`, 409);
      }
      throw e;
    }
    res.json(paymentView(db.get(`${PAYMENT_SQL} WHERE pay.id = ?`, pay.id)));
  });

  // one payment (gateway page, result and receipt): the owner who made it, or the admin
  r.get('/payments/:id', needLogin, (req, res) => {
    const pay = db.get(`${PAYMENT_SQL} WHERE pay.id = ?`, idOf(req.params.id));
    if (!pay) return notFound(res);
    if (req.user.role !== 'ADMIN' && pay.owner_id !== req.user.id) return bad(res, 'This receipt belongs to another account.', 403);
    res.json(paymentView(pay));
  });

  r.get('/payments', owner, (req, res) => {
    const rows = db.all(`${PAYMENT_SQL} WHERE pay.owner_id = ? AND pay.status <> 'PENDING' ORDER BY pay.id DESC`, req.user.id).map(paymentView);
    res.json({ payments: rows, totalPaid: rows.filter((p) => p.status === 'SUCCESS').reduce((s, p) => s + p.amount, 0) });
  });

  return r;
}
