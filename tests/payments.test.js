import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, propId } from './helpers.js';

let s;
before(async () => { s = await startServer(); });
after(async () => { await s.stop(); });

test('a verified property can be paid; the receipt carries every SRS field', async () => {
  const c = client(s.base);
  await c.login('ritika@opms.test');
  const shop = propId(s.db, 'SMC-B-20511');
  const start = await c.post(`/properties/${shop}/payments`, { method: 'CARD' });
  assert.equal(start.status, 201);
  const done = await c.post(`/payments/${start.data.id}/complete`, { outcome: 'success' });
  assert.equal(done.status, 200);
  assert.equal(done.data.status, 'SUCCESS');
  assert.equal(done.data.amount, 2430);
  assert.match(done.data.txnId, /^TXN\d{8}[0-9A-F]{6}$/);
  assert.match(done.data.receiptNo, /^SMC\/PT\/\d{4}-\d{2}\/00002$/);
  const r = await c.get(`/payments/${start.data.id}`);
  for (const k of ['txnId', 'propertyCode', 'ownerName', 'amount', 'completedAt', 'statusLabel']) assert.ok(r.data[k], k);
  assert.equal(r.data.methodLabel, 'Debit card');
});

test('a failed payment is kept as Failed and the tax stays due', async () => {
  const c = client(s.base);
  await c.login('arnab@opms.test');
  const house = propId(s.db, 'SMC-C-30987');
  const start = await c.post(`/properties/${house}/payments`, { method: 'NETBANKING' });
  const fail = await c.post(`/payments/${start.data.id}/complete`, { outcome: 'failure' });
  assert.equal(fail.data.status, 'FAILED');
  assert.equal(fail.data.receiptNo, null);
  const again = await c.post(`/payments/${start.data.id}/complete`, { outcome: 'success' });
  assert.equal(again.status, 409);
  const d = await c.get('/owner/dashboard');
  assert.equal(d.data.properties.find((p) => p.code === 'SMC-C-30987').due, 1620);
});

test('no duplicate payment for the same property and tax year', async () => {
  const c = client(s.base);
  await c.login('ritika@opms.test');
  const flat = propId(s.db, 'SMC-A-10234');
  const r = await c.post(`/properties/${flat}/payments`, { method: 'UPI' });
  assert.equal(r.status, 409);
  assert.match(r.data.errors[0], /already paid/);
});

test('two open attempts cannot both succeed', async () => {
  const c = client(s.base);
  await c.login('arnab@opms.test');
  const house = propId(s.db, 'SMC-C-30987');
  const a = await c.post(`/properties/${house}/payments`, { method: 'UPI' });
  // a second tab gets the same open attempt back instead of a new row
  const b = await c.post(`/properties/${house}/payments`, { method: 'CARD' });
  assert.equal(a.data.id, b.data.id);
  // simulate a stale second row slipping in, then try to pay both
  const pay = s.db.get('SELECT * FROM payments WHERE id = ?', a.data.id);
  const extra = Number(s.db.run(
    `INSERT INTO payments (property_id, owner_id, tax_year, amount, annual_value, base_rate, tax_percent, method, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'UPI', 'PENDING', ?)`,
    pay.property_id, pay.owner_id, pay.tax_year, pay.amount, pay.annual_value, pay.base_rate, pay.tax_percent, pay.created_at,
  ).lastInsertRowid);
  assert.equal((await c.post(`/payments/${a.data.id}/complete`, { outcome: 'success' })).status, 200);
  const second = await c.post(`/payments/${extra}/complete`, { outcome: 'success' });
  assert.equal(second.status, 409);
  assert.equal(s.db.get("SELECT COUNT(*) AS n FROM payments WHERE property_id = ? AND status = 'SUCCESS' AND tax_year = ?", house, pay.tax_year).n, 1);
});

test('unverified properties cannot be paid', async () => {
  const c = client(s.base);
  await c.login('arnab@opms.test');
  const r = await c.post(`/properties/${propId(s.db, 'SMC-A-10877')}/payments`, { method: 'UPI' });
  assert.equal(r.status, 409);
});

test('a receipt can only be opened by its owner or the admin', async () => {
  const paid = s.db.get("SELECT id FROM payments WHERE status = 'SUCCESS' ORDER BY id LIMIT 1").id;
  const other = client(s.base);
  await other.login('farhan@opms.test');
  assert.equal((await other.get(`/payments/${paid}`)).status, 403);
  assert.equal((await client(s.base).get(`/payments/${paid}`)).status, 401);
  const admin = client(s.base);
  await admin.login('admin@opms.test', 'admin123');
  assert.equal((await admin.get(`/payments/${paid}`)).status, 200);
});

test('payment history lists only completed attempts for the owner', async () => {
  const c = client(s.base);
  await c.login('ritika@opms.test');
  const h = await c.get('/payments');
  assert.ok(h.data.payments.length >= 3);
  assert.ok(h.data.payments.every((p) => p.status !== 'PENDING'));
  assert.equal(h.data.totalPaid, 4320 + 4320 + 2430);
});
