// Pages before sign-in: home with the tax calculator, sign in, register, sign out, and the rate card.
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api, formData, useApi } from '../api.js';
import { useSession, homeFor } from '../session.jsx';
import { Breakdown, Errors, Loading, LoadError, PageHead } from '../components/bits.jsx';
import { Emblem } from '../components/Layout.jsx';
import { MUNICIPALITY, ZONES, TYPES } from '../../shared/labels.js';
import { inr } from '../format.js';

// zone / type / area pickers with a live tax figure; used on the home page and the add-property form
export function TaxPreview({ zone, type, area }) {
  const [q, setQ] = useState(null);
  useEffect(() => {
    if (!zone || !type || !/^\d+$/.test(String(area)) || Number(area) < 50) { setQ(null); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      api.get(`/quote?zone=${zone}&type=${type}&area=${area}`).then((r) => live && setQ(r)).catch(() => live && setQ(null));
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [zone, type, area]);
  if (!q) return <p className="hint">Fill in the zone, type and area to see the yearly tax.</p>;
  return <Breakdown q={q} compact />;
}

export function PlaceFields({ value, onChange }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid-3">
      <label>Zone
        <select name="zone" value={value.zone} onChange={set('zone')} required>
          <option value="">Choose</option>
          {Object.entries(ZONES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Property type
        <select name="type" value={value.type} onChange={set('type')} required>
          <option value="">Choose</option>
          {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Area (sq ft)
        <input name="area" inputMode="numeric" value={value.area} onChange={set('area')} placeholder="e.g. 900" required />
      </label>
    </div>
  );
}

export function Home() {
  const { user } = useSession();
  const [place, setPlace] = useState({ zone: 'B', type: 'RESIDENTIAL', area: '900' });
  if (user) return <Navigate to={homeFor(user)} replace />;
  return (
    <div className="home">
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">{MUNICIPALITY}</p>
          <h1>Pay your property tax from home.</h1>
          <p className="lead">Register your property once, see exactly how the tax is worked out, pay by UPI, card or net banking, and keep every receipt in one place.</p>
          <div className="hero-actions">
            <Link className="btn btn-accent btn-lg" to="/register">Create an account</Link>
            <Link className="btn btn-ghost-light btn-lg" to="/login">Sign in</Link>
          </div>
        </div>
        <div className="calc card">
          <h2>What will my tax be?</h2>
          <PlaceFields value={place} onChange={setPlace} />
          <TaxPreview {...place} />
          <p className="hint"><Link to="/how-tax-works">See the full rate card</Link></p>
        </div>
      </section>

      <section className="steps">
        <div><span>1</span><h3>Register</h3><p>Create an account with your email or mobile number.</p></div>
        <div><span>2</span><h3>Add your property</h3><p>Enter the Property ID from your tax bill. The tax office checks it.</p></div>
        <div><span>3</span><h3>Pay and download</h3><p>Pay the yearly tax online and save the receipt as a PDF.</p></div>
      </section>
    </div>
  );
}

function AuthCard({ title, sub, children, foot }) {
  return (
    <div className="auth">
      <div className="auth-card card">
        <div className="auth-brand"><Emblem /><div><b>Property Tax Online</b><small>{MUNICIPALITY}</small></div></div>
        <h1>{title}</h1>
        <p className="sub">{sub}</p>
        {children}
        <p className="auth-foot">{foot}</p>
      </div>
    </div>
  );
}

export function Login() {
  const { user, refresh } = useSession();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={homeFor(user)} replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.post('/auth/login', formData(e.target));
      await refresh();
      const next = params.get('next');
      navigate(next && next.startsWith('/') ? next : homeFor(r.user), { replace: true });
    } catch (err) {
      setErrors(err.errors || [err.message]);
      setBusy(false);
    }
  }

  return (
    <AuthCard title="Sign in" sub="Pay and track your property tax online." foot={<>New here? <Link to="/register">Create an account</Link></>}>
      <form onSubmit={submit} noValidate>
        <Errors list={errors} />
        <label>Email or mobile number<input name="login" autoComplete="username" autoFocus required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
      </form>
    </AuthCard>
  );
}

export function Register() {
  const { user, refresh } = useSession();
  const navigate = useNavigate();
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={homeFor(user)} replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/auth/register', formData(e.target));
      await refresh();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setErrors(err.errors || [err.message]);
      setBusy(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  return (
    <AuthCard title="Create your account" sub="You will use this account to add properties and pay tax." foot={<>Already registered? <Link to="/login">Sign in</Link></>}>
      <form onSubmit={submit} noValidate>
        <Errors list={errors} />
        <label>Full name<input name="name" autoComplete="name" required /></label>
        <div className="grid-2">
          <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
          <label>Mobile number<input name="mobile" inputMode="tel" autoComplete="tel" placeholder="10 digits" required /></label>
        </div>
        <label>Address<textarea name="address" rows="2" autoComplete="street-address" required /></label>
        <div className="grid-2">
          <label>Password<input name="password" type="password" autoComplete="new-password" required /></label>
          <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" required /></label>
        </div>
        <p className="hint">At least 8 characters, with a letter and a number.</p>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creating account...' : 'Create account'}</button>
      </form>
    </AuthCard>
  );
}

export function Logout() {
  const { refresh } = useSession();
  const navigate = useNavigate();
  useEffect(() => {
    api.post('/auth/logout').finally(async () => {
      await refresh();
      navigate('/login', { replace: true });
    });
  }, [navigate, refresh]);
  return <Loading />;
}

export function HowTaxWorks() {
  const { data, error, loading } = useApi('/rates');
  if (loading) return <Loading />;
  if (error) return <LoadError error={error} />;
  return (
    <div className="narrow">
      <PageHead title="How your property tax is worked out" sub={`Rate card for the tax year ${data.taxYear}`} />
      <div className="card formula">
        <div><b>Annual value</b> = area in sq ft x base rate for your zone and property type</div>
        <div><b>Property tax</b> = annual value x {data.percent}%</div>
        <p className="hint">Example: a 900 sq ft home in Zone B has an annual value of 900 x {inr(data.grid.B.RESIDENTIAL, 2)} = {inr(900 * data.grid.B.RESIDENTIAL)}, so the tax is {inr(Math.round((900 * data.grid.B.RESIDENTIAL * data.percent) / 100))} for the year.</p>
      </div>
      <div className="card table-card">
        <h2>Base rates (per sq ft per year)</h2>
        <div className="table-wrap">
          <table className="rate-table">
            <thead><tr><th>Zone</th>{Object.values(data.types).map((t) => <th key={t} className="num">{t}</th>)}</tr></thead>
            <tbody>
              {Object.entries(data.zones).map(([z, label]) => (
                <tr key={z}><td>{label}</td>{Object.keys(data.types).map((t) => <td key={t} className="num">{inr(data.grid[z][t], 2)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hint">Rates are set by the tax office and may change at the start of a tax year. A payment keeps the rate that applied on the day it was made.</p>
      </div>
    </div>
  );
}
