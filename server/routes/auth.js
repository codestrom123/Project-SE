// Register, sign in (email or mobile), sign out, and "who am I" (SRS 3.2.1).
import express from 'express';
import { now } from '../db.js';
import { hashPassword, checkPassword, publicUser } from '../auth.js';
import { bad } from '../lib.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MOBILE = /^[6-9]\d{9}$/;

export function cleanMobile(raw) {
  return String(raw || '').replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '');
}

export default function authRoutes(db) {
  const r = express.Router();

  r.get('/session', (req, res) => res.json({ user: publicUser(req.user) }));

  r.post('/auth/register', (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim().replace(/\s+/g, ' ');
    const email = String(b.email || '').trim().toLowerCase();
    const mobile = cleanMobile(b.mobile);
    const address = String(b.address || '').trim();
    const password = String(b.password || '');
    const errors = [];
    if (!/^[A-Za-z][A-Za-z .'-]{2,79}$/.test(name)) errors.push('Enter your full name (letters only, at least 3).');
    if (!EMAIL.test(email)) errors.push('Enter a valid email address.');
    if (!MOBILE.test(mobile)) errors.push('Enter a 10-digit Indian mobile number.');
    if (address.length < 10) errors.push('Enter your full address (at least 10 characters).');
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      errors.push('Password must be at least 8 characters with a letter and a number.');
    }
    if (password && b.confirm !== undefined && password !== String(b.confirm)) errors.push('The two passwords do not match.');
    if (!errors.length && db.get('SELECT 1 FROM users WHERE email = ?', email)) errors.push('An account with this email already exists.');
    if (!errors.length && db.get('SELECT 1 FROM users WHERE mobile = ?', mobile)) errors.push('An account with this mobile number already exists.');
    if (errors.length) return bad(res, errors);

    const id = Number(db.run(
      'INSERT INTO users (name, email, mobile, address, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      name, email, mobile, address, hashPassword(password), 'OWNER', now(),
    ).lastInsertRowid);
    req.session.regenerate((err) => {
      if (err) return bad(res, 'Could not start your session.', 500);
      req.session.uid = id;
      res.status(201).json({ user: publicUser(db.get('SELECT * FROM users WHERE id = ?', id)) });
    });
  });

  r.post('/auth/login', (req, res) => {
    const login = String(req.body?.login || '').trim();
    const password = String(req.body?.password || '');
    if (!login || !password) return bad(res, 'Enter your email or mobile number and your password.');
    const u = login.includes('@')
      ? db.get('SELECT * FROM users WHERE email = ?', login.toLowerCase())
      : db.get('SELECT * FROM users WHERE mobile = ?', cleanMobile(login));
    if (!u || !checkPassword(password, u.password_hash)) return bad(res, 'The email/mobile or password is not right.', 401);
    if (!u.is_active) return bad(res, 'This account has been switched off. Please contact the tax office.', 403);
    req.session.regenerate((err) => {
      if (err) return bad(res, 'Could not start your session.', 500);
      req.session.uid = u.id;
      res.json({ user: publicUser(u) });
    });
  });

  r.post('/auth/logout', (req, res) => {
    req.session.destroy(() => {
      res.clearCookie('opms.sid');
      res.json({ ok: true });
    });
  });

  return r;
}
