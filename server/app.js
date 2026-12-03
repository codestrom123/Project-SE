// Builds the Express app with every /api route. index.js adds the React side; the tests use this alone.
import express from 'express';
import session from 'express-session';
import crypto from 'node:crypto';
import { loadUser } from './auth.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import propertyRoutes from './routes/properties.js';
import paymentRoutes from './routes/payments.js';
import adminRoutes from './routes/admin.js';

export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  // behind a hosting proxy (e.g. Render) the session cookie is sent over HTTPS only
  const onHost = process.env.NODE_ENV === 'production';
  if (onHost) app.set('trust proxy', 1);
  app.use(express.json({ limit: '50kb' }));
  app.use(session({
    name: 'opms.sid',
    secret: process.env.SESSION_SECRET || crypto.randomBytes(24).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: onHost, maxAge: 4 * 60 * 60 * 1000 },
  }));
  app.use(loadUser(db));

  // changes must come as JSON from the OPMS pages; a plain form posted from another site is refused
  // (together with the SameSite session cookie this stands in for a CSRF token)
  app.use('/api', (req, res, next) => {
    if (req.method !== 'GET' && !req.is('application/json')) {
      return res.status(415).json({ errors: ['Send the request as JSON from the OPMS pages.'] });
    }
    next();
  });

  const api = express.Router();
  api.use(authRoutes(db));
  api.use(publicRoutes(db));
  api.use(propertyRoutes(db));
  api.use(paymentRoutes(db));
  api.use(adminRoutes(db));
  api.use((_req, res) => res.status(404).json({ errors: ['No such API route.'] }));
  app.use('/api', api);

  // anything unexpected becomes a plain 500 instead of a stack trace in the browser
  app.use('/api', (err, _req, res, _next) => {
    console.error(err);
    if (err.type === 'entity.parse.failed') return res.status(400).json({ errors: ['The request was not valid JSON.'] });
    res.status(500).json({ errors: ['Something went wrong on the server.'] });
  });
  return app;
}
