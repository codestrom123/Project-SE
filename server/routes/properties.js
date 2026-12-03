// The owner's side: dashboard, add / view properties (SRS 3.2.2, 3.2.3).
import express from 'express';
import { now, taxYear } from '../db.js';
import { needRole, needLogin } from '../auth.js';
import { bad, notFound, idOf, propertyView, paymentView, PAYMENT_SQL } from '../lib.js';
import { checkPlace } from '../tax.js';

export default function propertyRoutes(db) {
  const r = express.Router();
  const owner = needRole('OWNER');

  r.get('/owner/dashboard', owner, (req, res) => {
    const props = db.all('SELECT * FROM properties WHERE owner_id = ? ORDER BY id', req.user.id).map((p) => propertyView(db, p));
    const recent = db.all(`${PAYMENT_SQL} WHERE pay.owner_id = ? AND pay.status <> 'PENDING' ORDER BY pay.id DESC LIMIT 3`, req.user.id).map(paymentView);
    res.json({
      taxYear: taxYear(),
      properties: props,
      totalDue: props.reduce((s, p) => s + p.due, 0),
      dueCount: props.filter((p) => p.due > 0).length,
      paidCount: props.filter((p) => p.paid).length,
      waitingCount: props.filter((p) => p.status === 'PENDING').length,
      recent,
    });
  });

  r.get('/properties', owner, (req, res) => {
    res.json(db.all('SELECT * FROM properties WHERE owner_id = ? ORDER BY id DESC', req.user.id).map((p) => propertyView(db, p)));
  });

  r.post('/properties', owner, (req, res) => {
    const b = req.body || {};
    const code = String(b.code || '').trim().toUpperCase();
    const ownerName = String(b.ownerName || '').trim().replace(/\s+/g, ' ');
    const address = String(b.address || '').trim();
    const { errors, zone, type, area } = checkPlace(b);
    if (!/^[A-Z0-9][A-Z0-9/-]{3,19}$/.test(code)) errors.unshift('Property ID should be 4 to 20 letters, numbers, - or / (as printed on your tax bill).');
    if (!/^[A-Za-z][A-Za-z .,'&-]{2,99}$/.test(ownerName)) errors.push("Enter the owner's name as in the municipal records.");
    if (address.length < 10) errors.push('Enter the full property address (at least 10 characters).');
    if (!errors.length && db.get("SELECT 1 FROM properties WHERE property_code = ? AND status <> 'REJECTED'", code)) {
      errors.push('This Property ID is already registered. If it is yours, please contact the tax office.');
    }
    if (errors.length) return bad(res, errors);
    const id = Number(db.run(
      `INSERT INTO properties (property_code, owner_id, owner_name, address, zone, type, area, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
      code, req.user.id, ownerName, address, zone, type, area, now(),
    ).lastInsertRowid);
    res.status(201).json(propertyView(db, db.get('SELECT * FROM properties WHERE id = ?', id)));
  });

  // the owner sees their own; the admin can open any
  r.get('/properties/:id', needLogin, (req, res) => {
    const p = db.get('SELECT * FROM properties WHERE id = ?', idOf(req.params.id));
    if (!p) return notFound(res);
    if (req.user.role !== 'ADMIN' && p.owner_id !== req.user.id) return bad(res, 'This property belongs to another account.', 403);
    const payments = db.all(`${PAYMENT_SQL} WHERE pay.property_id = ? AND pay.status <> 'PENDING' ORDER BY pay.id DESC`, p.id).map(paymentView);
    res.json({ ...propertyView(db, p), payments });
  });

  return r;
}
