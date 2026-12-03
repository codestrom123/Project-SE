// Pages anyone can use before signing in: the rate card and the tax calculator on the home page.
import express from 'express';
import { taxYear } from '../db.js';
import { computeTax, rateTable, checkPlace } from '../tax.js';
import { bad } from '../lib.js';

export default function publicRoutes(db) {
  const r = express.Router();

  r.get('/rates', (_req, res) => res.json({ ...rateTable(db), taxYear: taxYear() }));

  r.get('/quote', (req, res) => {
    const { errors, zone, type, area } = checkPlace(req.query);
    if (errors.length) return bad(res, errors);
    res.json(computeTax(db, { zone, type, area }));
  });

  return r;
}
