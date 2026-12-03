// Test setup: a fresh temp database with the demo data and the API on a random free port for every test file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { seed } from '../server/seed.js';

export async function startServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opms-test-'));
  const db = openDb(path.join(dir, 'test.db'));
  seed(db);
  const server = createApp(db).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return {
    db,
    base,
    async stop() {
      await new Promise((r) => server.close(r));
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

// a tiny browser: keeps the session cookie between calls
export function client(base) {
  let cookie = '';
  async function call(method, url, body) {
    const res = await fetch(base + url, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : await res.text();
    return { status: res.status, type, data, headers: res.headers };
  }
  return {
    get: (u) => call('GET', u),
    post: (u, b = {}) => call('POST', u, b),
    put: (u, b = {}) => call('PUT', u, b),
    async login(login, password = 'owner123') {
      const r = await call('POST', '/auth/login', { login, password });
      if (r.status !== 200) throw new Error(`login failed for ${login}`);
      return r;
    },
  };
}

export const propId = (db, code) => db.get('SELECT id FROM properties WHERE property_code = ?', code).id;
