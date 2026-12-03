import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client } from './helpers.js';

let s;
before(async () => { s = await startServer(); });
after(async () => { await s.stop(); });

test('admin pages are closed to owners and to visitors', async () => {
  const owner = client(s.base);
  await owner.login('ritika@opms.test');
  for (const url of ['/admin/summary', '/admin/users', '/admin/properties', '/admin/rates', '/admin/payments', '/admin/payments.csv']) {
    assert.equal((await owner.get(url)).status, 403, url);
    assert.equal((await client(s.base).get(url)).status, 401, url);
  }
  assert.equal((await owner.put('/admin/rates', { grid: {}, percent: '10' })).status, 403);
});

test('admin overview sums this year', async () => {
  const a = client(s.base);
  await a.login('admin@opms.test', 'admin123');
  const r = await a.get('/admin/summary');
  assert.equal(r.data.collected, 4320);
  assert.equal(r.data.failedCount, 1);
  assert.equal(r.data.pendingCount, 2);
  assert.equal(r.data.outstanding, 2430 + 1620);
});

test('admin updates tax rates and new quotes use them', async () => {
  const a = client(s.base);
  await a.login('admin@opms.test', 'admin123');
  const rates = (await a.get('/admin/rates')).data;
  rates.grid.A.RESIDENTIAL = '35.50';
  const bad = await a.put('/admin/rates', { grid: rates.grid, percent: '80' });
  assert.equal(bad.status, 400);
  const ok = await a.put('/admin/rates', { grid: rates.grid, percent: '10' });
  assert.equal(ok.status, 200);
  const q = await a.get('/quote?zone=A&type=RESIDENTIAL&area=1000');
  assert.equal(q.data.tax, 3550); // 1000 x 35.50 x 10%
  // a payment made earlier keeps its old amount
  const old = s.db.get("SELECT amount FROM payments WHERE status = 'SUCCESS' ORDER BY id DESC LIMIT 1");
  assert.equal(old.amount, 432000);
});

test('payments report filters and downloads as CSV', async () => {
  const a = client(s.base);
  await a.login('admin@opms.test', 'admin123');
  const all = await a.get('/admin/payments?status=ALL&year=ALL');
  assert.equal(all.data.payments.length, 3);
  const failed = await a.get('/admin/payments?status=FAILED');
  assert.equal(failed.data.payments.length, 1);
  const csv = await a.get('/admin/payments.csv?status=SUCCESS&year=ALL');
  assert.match(csv.type, /text\/csv/);
  const lines = csv.data.trim().split('\r\n');
  assert.equal(lines[0].split(',')[0], 'Receipt No');
  assert.equal(lines.length, 3);
});

test('admin sees owners with their property counts', async () => {
  const a = client(s.base);
  await a.login('admin@opms.test', 'admin123');
  const r = await a.get('/admin/users');
  assert.equal(r.data.length, 3);
  assert.equal(r.data.find((u) => u.name === 'Ritika Sen').properties, 2);
});
