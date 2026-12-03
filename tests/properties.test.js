import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, propId } from './helpers.js';

let s;
before(async () => { s = await startServer(); });
after(async () => { await s.stop(); });

const newProp = { code: 'smc-b-22222', ownerName: 'Ritika Sen', address: '4 New Market Road, Ward 22', zone: 'B', type: 'RESIDENTIAL', area: '1000' };

test('tax rule: area x base rate x tax rate, rounded to the rupee', async () => {
  const r = await client(s.base).get('/quote?zone=A&type=RESIDENTIAL&area=1200');
  assert.equal(r.status, 200);
  assert.equal(r.data.annualValue, 36000);
  assert.equal(r.data.percent, 12);
  assert.equal(r.data.tax, 4320);
  const odd = await client(s.base).get('/quote?zone=C&type=VACANT&area=333');
  assert.equal(odd.data.tax, 200); // 333 x 5 = 1665, 12% = 199.8 -> 200
  const bad = await client(s.base).get('/quote?zone=Z&type=RESIDENTIAL&area=10');
  assert.equal(bad.status, 400);
});

test('owner adds a property; it waits for verification and shows its tax', async () => {
  const c = client(s.base);
  await c.login('ritika@opms.test');
  const r = await c.post('/properties', newProp);
  assert.equal(r.status, 201);
  assert.equal(r.data.code, 'SMC-B-22222');
  assert.equal(r.data.status, 'PENDING');
  assert.equal(r.data.quote.tax, 2640); // 1000 x 22 x 12%
  assert.equal(r.data.due, 0);
});

test('property form is validated and the same live Property ID cannot be added twice', async () => {
  const c = client(s.base);
  await c.login('arnab@opms.test');
  const bad = await c.post('/properties', { code: '!', ownerName: '', address: 'x', zone: '', type: '', area: '5' });
  assert.equal(bad.status, 400);
  assert.ok(bad.data.errors.length >= 5);
  const dup = await c.post('/properties', { ...newProp, ownerName: 'Arnab Ghosh' });
  assert.equal(dup.status, 400);
  assert.match(dup.data.errors[0], /already registered/);
});

test('a rejected Property ID may be added again', async () => {
  const c = client(s.base);
  await c.login('farhan@opms.test');
  const again = await c.post('/properties', { code: 'SMC-B-21004', ownerName: 'Farhan Ali', address: 'Plot 18, Canal Side Street, Ward 46', zone: 'B', type: 'VACANT', area: '2400' });
  assert.equal(again.status, 201);
});

test('admin verifies or rejects (with a reason) a waiting property', async () => {
  const admin = client(s.base);
  await admin.login('admin@opms.test', 'admin123');
  const id = propId(s.db, 'SMC-B-22222');
  const noReason = await admin.post(`/admin/properties/${id}/verify`, { decision: 'reject', reason: '' });
  assert.equal(noReason.status, 400);
  const ok = await admin.post(`/admin/properties/${id}/verify`, { decision: 'approve' });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.status, 'VERIFIED');
  const again = await admin.post(`/admin/properties/${id}/verify`, { decision: 'approve' });
  assert.equal(again.status, 409);
  const other = propId(s.db, 'SMC-C-31150');
  const rej = await admin.post(`/admin/properties/${other}/verify`, { decision: 'reject', reason: 'Area does not match the survey record' });
  assert.equal(rej.data.status, 'REJECTED');
});

test('owners only see their own properties', async () => {
  const c = client(s.base);
  await c.login('arnab@opms.test');
  const mine = await c.get('/properties');
  assert.ok(mine.data.every((p) => p.ownerName.startsWith('Arnab')));
  const theirs = await c.get(`/properties/${propId(s.db, 'SMC-A-10234')}`);
  assert.equal(theirs.status, 403);
});

test('dashboard adds up the tax due', async () => {
  const c = client(s.base);
  await c.login('ritika@opms.test');
  const d = await c.get('/owner/dashboard');
  // flat already paid; shop 450 x 45 x 12% = 2430; new home 2640 now verified
  assert.equal(d.data.totalDue, 2430 + 2640);
  assert.equal(d.data.paidCount, 1);
});
