// The property owner's pages: home, properties, add property, pay (test gateway), receipt and history.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, useApi } from '../api.js';
import { useSession } from '../session.jsx';
import { Badge, Breakdown, Empty, Errors, Loading, LoadError, Notice, PageHead } from '../components/bits.jsx';
import { Emblem } from '../components/Layout.jsx';
import { PlaceFields, TaxPreview } from './Public.jsx';
import { MUNICIPALITY, METHODS } from '../../shared/labels.js';
import { inr, num, shortDate, dateTime } from '../format.js';

function PropertyStatus({ p }) {
  if (p.status !== 'VERIFIED') return <Badge code={p.status}>{p.statusLabel}</Badge>;
  return p.paid ? <Badge code="PAID">Paid for {p.taxYear}</Badge> : <Badge code="DUE">Tax due</Badge>;
}

// starts a payment and opens the test gateway
function PayButton({ p, big = false }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function go() {
    setBusy(true);
    try {
      const r = await api.post(`/properties/${p.id}/payments`, { method: 'UPI' });
      navigate(`/pay/${r.id}`);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className={`btn btn-accent${big ? ' btn-lg' : ''}`} onClick={go} disabled={busy}>
        {busy ? 'Opening...' : `Pay ${inr(p.due)}`}
      </button>
      {err && <span className="inline-err">{err}</span>}
    </>
  );
}

function PropertyCard({ p }) {
  return (
    <article className="prop-card card">
      <div className="prop-top">
        <div>
          <Link to={`/properties/${p.id}`} className="prop-code">{p.code}</Link>
          <p className="prop-addr">{p.address}</p>
          <p className="muted">{p.typeLabel} · {num(p.area)} sq ft · {p.zoneLabel.split(' (')[0]}</p>
        </div>
        <PropertyStatus p={p} />
      </div>
      <div className="prop-foot">
        {p.status === 'VERIFIED' && !p.paid && (
          <>
            <div className="amount"><small>Tax for {p.taxYear}</small><b>{inr(p.due)}</b></div>
            <PayButton p={p} />
          </>
        )}
        {p.status === 'VERIFIED' && p.paid && (
          <>
            <div className="amount"><small>Tax for {p.taxYear}</small><b className="paid-amt">{inr(p.quote.tax)}</b></div>
            <Link className="btn btn-quiet" to={`/receipt/${p.paidPaymentId}`}>View receipt</Link>
          </>
        )}
        {p.status === 'PENDING' && <p className="muted">The tax office is checking this property. You can pay once it is verified.</p>}
        {p.status === 'REJECTED' && <p className="reject-note">{p.rejectReason}</p>}
      </div>
    </article>
  );
}

export function Dashboard() {
  const { user } = useSession();
  const { data, error, loading } = useApi('/owner/dashboard');
  if (loading) return <Loading />;
  if (error) return <LoadError error={error} />;
  const first = user.name.split(' ')[0];
  return (
    <div>
      <section className="due-panel">
        <div>
          <p className="eyebrow">Tax year {data.taxYear}</p>
          <h1>{data.totalDue > 0 ? <>{first}, you have {inr(data.totalDue)} to pay</> : <>{first}, you are all paid up</>}</h1>
          <p className="lead-sm">
            {data.properties.length === 0
              ? 'Add your first property to see its tax.'
              : `${data.properties.length} ${data.properties.length === 1 ? 'property' : 'properties'} · ${data.paidCount} paid · ${data.dueCount} due${data.waitingCount ? ` · ${data.waitingCount} waiting for verification` : ''}`}
          </p>
        </div>
        <Link className="btn btn-ghost-light" to="/properties/new">Add a property</Link>
      </section>

      {data.properties.length === 0 ? (
        <Empty title="No properties yet" text="Add a property with the Property ID printed on your tax bill." action="Add a property" to="/properties/new" />
      ) : (
        <div className="prop-grid">{data.properties.map((p) => <PropertyCard key={p.id} p={p} />)}</div>
      )}

      {data.recent.length > 0 && (
        <section className="card recent">
          <div className="card-head"><h2>Recent payments</h2><Link to="/payments">All payments</Link></div>
          <ul className="plain-list">
            {data.recent.map((pay) => (
              <li key={pay.id}>
                <div><b>{pay.propertyCode}</b><span className="muted"> · {pay.taxYear} · {dateTime(pay.completedAt)}</span></div>
                <div className="row-end"><span className="money">{inr(pay.amount)}</span><Badge code={pay.status}>{pay.statusLabel}</Badge></div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function Properties() {
  const { data, error, loading } = useApi('/properties');
  if (loading) return <Loading />;
  if (error) return <LoadError error={error} />;
  return (
    <div>
      <PageHead title="My properties" sub="Every property you have registered, with this year's tax.">
        <Link className="btn btn-primary" to="/properties/new">Add a property</Link>
      </PageHead>
      {data.length === 0
        ? <Empty title="No properties yet" text="Add a property with the Property ID printed on your tax bill." action="Add a property" to="/properties/new" />
        : <div className="prop-grid">{data.map((p) => <PropertyCard key={p.id} p={p} />)}</div>}
    </div>
  );
}

export function AddProperty() {
  const { user } = useSession();
  const navigate = useNavigate();
  const [form, setForm] = useState({ code: '', ownerName: user.name, address: '', zone: '', type: '', area: '' });
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const p = await api.post('/properties', form);
      navigate(`/properties/${p.id}?added=1`);
    } catch (err) {
      setErrors(err.errors || [err.message]);
      setBusy(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  return (
    <div className="narrow">
      <PageHead title="Add a property" sub="The tax office checks the details before tax can be paid." />
      <form className="card form-card" onSubmit={submit} noValidate>
        <Errors list={errors} />
        <div className="grid-2">
          <label>Property ID<input value={form.code} onChange={set('code')} placeholder="e.g. SMC-B-20420" required /><span className="hint">As printed on your last tax bill.</span></label>
          <label>Owner name<input value={form.ownerName} onChange={set('ownerName')} required /><span className="hint">As in the municipal records.</span></label>
        </div>
        <label>Property address<textarea rows="2" value={form.address} onChange={set('address')} required /></label>
        <PlaceFields value={form} onChange={setForm} />
        <div className="preview-box">
          <h3>Your yearly tax</h3>
          <TaxPreview zone={form.zone} type={form.type} area={form.area} />
        </div>
        <div className="form-actions">
          <Link className="btn btn-quiet" to="/properties">Cancel</Link>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving...' : 'Submit for verification'}</button>
        </div>
      </form>
    </div>
  );
}

export function PropertyDetail() {
  const { id } = useParams();
  const { user } = useSession();
  const { data: p, error, loading } = useApi(`/properties/${id}`);
  if (loading) return <Loading />;
  if (error) return <LoadError error={error} />;
  const added = new URLSearchParams(window.location.search).get('added');
  const back = user.role === 'ADMIN' ? '/admin/properties' : '/properties';
  return (
    <div className="narrow">
      <Link className="back" to={back}>Back</Link>
      {added && <Notice tone="ok">Property added. The tax office will verify it, usually within two working days.</Notice>}
      <PageHead title={p.code} sub={p.address}><PropertyStatus p={p} /></PageHead>

      {p.status === 'VERIFIED' && !p.paid && user.role === 'OWNER' && (
        <div className="pay-strip card">
          <div className="amount"><small>Tax due for {p.taxYear}</small><b>{inr(p.due)}</b></div>
          <PayButton p={p} big />
        </div>
      )}
      {p.status === 'REJECTED' && <Notice tone="bad"><b>Not verified:</b> {p.rejectReason} You can add the property again with the correct details.</Notice>}
      {p.status === 'PENDING' && <Notice tone="info">Waiting for the tax office to verify this property. You can pay once it is verified.</Notice>}

      <div className="two-col">
        <section className="card">
          <h2>Property details</h2>
          <dl className="facts">
            <div><dt>Property ID</dt><dd>{p.code}</dd></div>
            <div><dt>Owner name</dt><dd>{p.ownerName}</dd></div>
            <div><dt>Address</dt><dd>{p.address}</dd></div>
            <div><dt>Type</dt><dd>{p.typeLabel}</dd></div>
            <div><dt>Zone</dt><dd>{p.zoneLabel}</dd></div>
            <div><dt>Area</dt><dd>{num(p.area)} sq ft</dd></div>
            <div><dt>Added on</dt><dd>{shortDate(p.createdAt)}</dd></div>
          </dl>
        </section>
        <section className="card">
          <h2>Tax for {p.taxYear}</h2>
          <Breakdown q={p.quote} />
        </section>
      </div>

      <section className="card">
        <h2>Payments for this property</h2>
        {p.payments.length === 0 ? <p className="muted">No payments yet.</p> : <PaymentTable rows={p.payments} />}
      </section>
    </div>
  );
}

function PaymentTable({ rows }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Date</th><th>Property</th><th>Tax year</th><th>Method</th><th className="num">Amount</th><th>Status</th><th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{dateTime(r.completedAt)}</td>
              <td>{r.propertyCode}</td>
              <td>{r.taxYear}</td>
              <td>{r.methodLabel}</td>
              <td className="num money">{inr(r.amount)}</td>
              <td><Badge code={r.status}>{r.statusLabel}</Badge></td>
              <td>{r.status === 'SUCCESS' ? <Link to={`/receipt/${r.id}`}>Receipt</Link> : <span className="muted">{r.txnId}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Payments() {
  const { data, error, loading } = useApi('/payments');
  if (loading) return <Loading />;
  if (error) return <LoadError error={error} />;
  return (
    <div>
      <PageHead title="Payment history" sub={`Total paid so far: ${inr(data.totalPaid)}`} />
      {data.payments.length === 0
        ? <Empty title="No payments yet" text="Once a property is verified you can pay its tax from your home page." action="Go to home" to="/dashboard" />
        : <section className="card"><PaymentTable rows={data.payments} /></section>}
    </div>
  );
}

// the test payment gateway: clearly marked, can succeed or fail
export function Gateway() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: pay, error, loading, reload } = useApi(`/payments/${id}`);
  const [method, setMethod] = useState(null);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  if (loading) return <Loading />;
  if (error) return <LoadError error={error} />;
  const chosen = method || pay.method;

  async function finish(outcome) {
    setBusy(true);
    try {
      const r = await api.post(`/payments/${pay.id}/complete`, { outcome, method: chosen });
      if (r.status === 'SUCCESS') navigate(`/receipt/${r.id}`, { replace: true });
      else { reload(); setBusy(false); }
    } catch (err) {
      setErrors(err.errors || [err.message]);
      setBusy(false);
    }
  }

  if (pay.status === 'FAILED') {
    return (
      <div className="narrow">
        <div className="result card result-bad">
          <h1>Payment failed</h1>
          <p>No money was taken. Reference {pay.txnId}.</p>
          <p className="muted">{pay.propertyCode} · {inr(pay.amount)} · {pay.methodLabel}</p>
          <div className="form-actions center">
            <Link className="btn btn-quiet" to="/dashboard">Back to home</Link>
            <Link className="btn btn-primary" to={`/properties/${pay.propertyId}`}>Try again</Link>
          </div>
        </div>
      </div>
    );
  }
  if (pay.status === 'SUCCESS') {
    return <Notice tone="ok">This payment is complete. <Link to={`/receipt/${pay.id}`}>Open the receipt</Link>.</Notice>;
  }

  return (
    <div className="narrow">
      <div className="sandbox-flag">Test gateway: no real money moves. Choose an outcome to see how the system handles it.</div>
      <div className="gateway card">
        <div className="gw-amount">
          <small>Property tax {pay.taxYear} · {pay.propertyCode}</small>
          <b>{inr(pay.amount)}</b>
          <span className="muted">{pay.ownerName}</span>
        </div>
        <Errors list={errors} />
        <fieldset className="methods">
          <legend>Pay with</legend>
          {Object.entries(METHODS).map(([k, v]) => (
            <label key={k} className={`method${chosen === k ? ' on' : ''}`}>
              <input type="radio" name="method" value={k} checked={chosen === k} onChange={() => setMethod(k)} />
              <span>{v}</span>
            </label>
          ))}
        </fieldset>
        <button type="button" className="btn btn-accent btn-lg btn-block" onClick={() => finish('success')} disabled={busy}>
          {busy ? 'Processing...' : `Pay ${inr(pay.amount)}`}
        </button>
        <button type="button" className="btn btn-link" onClick={() => finish('failure')} disabled={busy}>Simulate a failed payment</button>
        <details className="gw-details">
          <summary>How this amount was worked out</summary>
          <Breakdown q={{ area: pay.area, baseRate: pay.baseRate, annualValue: pay.annualValue, percent: pay.percent, tax: pay.amount, typeLabel: pay.typeLabel, zoneLabel: pay.zoneLabel }} compact />
        </details>
      </div>
    </div>
  );
}

export function Receipt() {
  const { id } = useParams();
  const { user } = useSession();
  const { data: r, error, loading } = useApi(`/payments/${id}`);
  if (loading) return <Loading />;
  if (error) return <div className="receipt-page"><LoadError error={error} /></div>;
  const home = user.role === 'ADMIN' ? '/admin/payments' : '/dashboard';
  return (
    <div className="receipt-page">
      <div className="receipt-tools no-print">
        <Link className="btn btn-quiet" to={home}>Back</Link>
        {r.status === 'SUCCESS' && <button type="button" className="btn btn-primary" onClick={() => window.print()}>Print or save as PDF</button>}
      </div>
      {r.status !== 'SUCCESS' ? (
        <Notice tone="bad">This payment did not go through, so there is no receipt. Reference {r.txnId || 'not issued'}.</Notice>
      ) : (
        <article className="receipt">
          <header>
            <Emblem />
            <div>
              <h1>{MUNICIPALITY}</h1>
              <p>Property Tax Department · Payment receipt</p>
            </div>
            <span className="stamp">PAID</span>
          </header>
          <div className="receipt-amount"><small>Amount paid</small><b>{inr(r.amount, 2)}</b></div>
          <table className="receipt-table">
            <tbody>
              <tr><th>Receipt number</th><td>{r.receiptNo}</td></tr>
              <tr><th>Transaction ID</th><td>{r.txnId}</td></tr>
              <tr><th>Property ID</th><td>{r.propertyCode}</td></tr>
              <tr><th>Owner name</th><td>{r.ownerName}</td></tr>
              <tr><th>Property address</th><td>{r.address}</td></tr>
              <tr><th>Tax year</th><td>{r.taxYear}</td></tr>
              <tr><th>Payment date</th><td>{dateTime(r.completedAt)}</td></tr>
              <tr><th>Paid by</th><td>{r.methodLabel} (test gateway)</td></tr>
              <tr><th>Payment status</th><td><b className="ok-text">{r.statusLabel}</b></td></tr>
            </tbody>
          </table>
          <p className="receipt-calc">
            Worked out as {num(r.area)} sq ft x {inr(r.baseRate, 2)} per sq ft = annual value {inr(r.annualValue)}; tax at {r.percent}% = {inr(r.amount)}.
          </p>
          <footer>This is a computer-generated receipt from a college prototype and needs no signature. It is not valid for any real tax.</footer>
        </article>
      )}
    </div>
  );
}
