// Small shared helpers: error replies, ids, transaction ids, receipt numbers and the row shapes the pages get.
import crypto from 'node:crypto';
import { rupees, taxYear } from './db.js';
import { ZONES, TYPES, PROPERTY_STATUS, PAYMENT_STATUS, METHODS } from '../shared/labels.js';
import { computeTax } from './tax.js';

export const bad = (res, errors, code = 400) => res.status(code).json({ errors: Array.isArray(errors) ? errors : [errors] });
export const notFound = (res) => res.status(404).json({ errors: ['Not found.'] });
export const idOf = (v) => (/^\d+$/.test(String(v)) ? Number(v) : 0);

export function newTxnId() {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `TXN${stamp}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function nextReceiptNo(db, year) {
  const n = db.get("SELECT COUNT(*) AS n FROM payments WHERE status = 'SUCCESS' AND tax_year = ?", year).n + 1;
  return `SMC/PT/${year}/${String(n).padStart(5, '0')}`;
}

// a property row plus its tax for this year and whether it is already paid
export function propertyView(db, p) {
  const year = taxYear();
  const paid = db.get("SELECT id, receipt_no FROM payments WHERE property_id = ? AND tax_year = ? AND status = 'SUCCESS'", p.id, year);
  const quote = computeTax(db, p);
  return {
    id: p.id,
    code: p.property_code,
    ownerName: p.owner_name,
    address: p.address,
    zone: p.zone,
    zoneLabel: ZONES[p.zone],
    type: p.type,
    typeLabel: TYPES[p.type],
    area: p.area,
    status: p.status,
    statusLabel: PROPERTY_STATUS[p.status],
    rejectReason: p.reject_reason,
    createdAt: p.created_at,
    checkedAt: p.checked_at,
    taxYear: year,
    quote,
    paid: !!paid,
    paidPaymentId: paid?.id || null,
    due: p.status === 'VERIFIED' && !paid ? quote.tax : 0,
  };
}

export function paymentView(p) {
  return {
    id: p.id,
    propertyId: p.property_id,
    propertyCode: p.property_code,
    ownerName: p.owner_name,
    address: p.address,
    taxYear: p.tax_year,
    amount: rupees(p.amount),
    annualValue: rupees(p.annual_value),
    baseRate: rupees(p.base_rate),
    percent: Number(p.tax_percent),
    area: p.area,
    zoneLabel: ZONES[p.zone],
    typeLabel: TYPES[p.type],
    method: p.method,
    methodLabel: METHODS[p.method],
    status: p.status,
    statusLabel: PAYMENT_STATUS[p.status],
    txnId: p.txn_id,
    receiptNo: p.receipt_no,
    createdAt: p.created_at,
    completedAt: p.completed_at,
    accountName: p.account_name,
    accountEmail: p.account_email,
  };
}

// one SELECT with everything a payment page or report row needs
export const PAYMENT_SQL = `
  SELECT pay.*, pr.property_code, pr.owner_name, pr.address, pr.area, pr.zone, pr.type,
         u.name AS account_name, u.email AS account_email
  FROM payments pay
  JOIN properties pr ON pr.id = pay.property_id
  JOIN users u ON u.id = pay.owner_id`;
