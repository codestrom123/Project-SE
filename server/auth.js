// Password hashing (scrypt with a random salt) and the role checks used by every protected route.
import crypto from 'node:crypto';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function checkPassword(password, stored) {
  const [kind, salt, hash] = String(stored).split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const test = crypto.scryptSync(String(password), salt, 64);
  const want = Buffer.from(hash, 'hex');
  return want.length === test.length && crypto.timingSafeEqual(want, test);
}

// what the React side gets to know about the logged-in user
export function publicUser(u) {
  if (!u) return null;
  return { id: u.id, name: u.name, email: u.email, mobile: u.mobile, address: u.address, role: u.role };
}

// loads req.user from the session on every request (a deactivated user is logged out at once)
export function loadUser(db) {
  return (req, _res, next) => {
    req.user = null;
    if (req.session?.uid) {
      const u = db.get('SELECT * FROM users WHERE id = ?', req.session.uid);
      if (u && u.is_active) req.user = u;
      else delete req.session.uid;
    }
    next();
  };
}

export function needRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ errors: ['Please sign in first.'] });
    if (roles.length && !roles.includes(req.user.role)) {
      return res.status(403).json({ errors: ['Your account does not have access to this page.'] });
    }
    next();
  };
}

export const needLogin = needRole();
