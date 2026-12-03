import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client } from './helpers.js';

let s;
before(async () => { s = await startServer(); });
after(async () => { await s.stop(); });

const good = { name: 'Meera Pal', email: 'meera@t.in', mobile: '9876543210', address: '12 Lake Road, Ward 5, Sample City', password: 'secret123', confirm: 'secret123' };

test('register creates an owner account and signs it in', async () => {
  const c = client(s.base);
  const r = await c.post('/auth/register', good);
  assert.equal(r.status, 201);
  assert.equal(r.data.user.role, 'OWNER');
  const me = await c.get('/session');
  assert.equal(me.data.user.email, 'meera@t.in');
});

test('register checks every field', async () => {
  const r = await client(s.base).post('/auth/register', { name: 'A', email: 'bad', mobile: '12345', address: 'short', password: 'abc' });
  assert.equal(r.status, 400);
  assert.equal(r.data.errors.length, 5);
});

test('register refuses a duplicate email or mobile', async () => {
  const c = client(s.base);
  const r1 = await c.post('/auth/register', { ...good, mobile: '9123456780' });
  assert.equal(r1.status, 400);
  assert.match(r1.data.errors[0], /email already exists/);
  const r2 = await c.post('/auth/register', { ...good, email: 'other@t.in' });
  assert.match(r2.data.errors[0], /mobile number already exists/);
});

test('login works with email or mobile, and a wrong password is refused', async () => {
  const byEmail = await client(s.base).post('/auth/login', { login: 'ritika@opms.test', password: 'owner123' });
  assert.equal(byEmail.status, 200);
  const byMobile = await client(s.base).post('/auth/login', { login: '+91 98300 12345', password: 'owner123' });
  assert.equal(byMobile.status, 200);
  assert.equal(byMobile.data.user.name, 'Ritika Sen');
  const wrong = await client(s.base).post('/auth/login', { login: 'ritika@opms.test', password: 'nope1234' });
  assert.equal(wrong.status, 401);
});

test('logout ends the session', async () => {
  const c = client(s.base);
  await c.login('ritika@opms.test');
  await c.post('/auth/logout');
  const me = await c.get('/session');
  assert.equal(me.data.user, null);
  assert.equal((await c.get('/owner/dashboard')).status, 401);
});

test('changes must be sent as JSON', async () => {
  const res = await fetch(`${s.base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'login=a&password=b' });
  assert.equal(res.status, 415);
});
