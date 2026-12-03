// Small pieces used on many pages: status badges, messages, empty states and the tax breakdown.
import { Link } from 'react-router-dom';
import { inr, num } from '../format.js';

const TONES = {
  VERIFIED: 'ok', SUCCESS: 'ok', PAID: 'ok',
  PENDING: 'wait', DUE: 'due',
  REJECTED: 'bad', FAILED: 'bad',
};

export function Badge({ code, children }) {
  return <span className={`badge badge-${TONES[code] || 'plain'}`}>{children}</span>;
}

export function Errors({ list }) {
  if (!list?.length) return null;
  return (
    <div className="alert alert-bad" role="alert">
      {list.length === 1 ? list[0] : <ul>{list.map((e) => <li key={e}>{e}</li>)}</ul>}
    </div>
  );
}

export function Notice({ tone = 'info', children }) {
  return <div className={`alert alert-${tone}`}>{children}</div>;
}

export function Loading() {
  return <div className="loading" aria-busy="true"><span /><span /><span /></div>;
}

export function LoadError({ error }) {
  return <Notice tone="bad">{error?.message || 'Could not load this page.'}</Notice>;
}

export function Empty({ title, text, action, to }) {
  return (
    <div className="empty">
      <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 30 32 12l22 18v22H10z" /><path d="M26 52V38h12v14" /></svg>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action && <Link className="btn btn-primary" to={to}>{action}</Link>}
    </div>
  );
}

// "how the tax is worked out" box, shown on the property page, the gateway and the calculator
export function Breakdown({ q, compact = false }) {
  if (!q) return null;
  return (
    <div className={`breakdown${compact ? ' compact' : ''}`}>
      <div><span>Area</span><b>{num(q.area)} sq ft</b></div>
      <div><span>Base rate ({q.typeLabel}, {q.zoneLabel?.split(' (')[0]})</span><b>{inr(q.baseRate, 2)} per sq ft</b></div>
      <div><span>Annual value (area x base rate)</span><b>{inr(q.annualValue)}</b></div>
      <div><span>Tax rate</span><b>{q.percent}% of annual value</b></div>
      <div className="total"><span>Property tax for the year</span><b>{inr(q.tax)}</b></div>
    </div>
  );
}

export function PageHead({ title, sub, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {children && <div className="head-actions">{children}</div>}
    </div>
  );
}
