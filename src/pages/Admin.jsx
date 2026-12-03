// The tax office pages: overview, verify properties, payments report, tax rates and owners.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useApi } from '../api.js';
import { Badge, Empty, Errors, Loading, LoadError, Notice, PageHead } from '../components/bits.jsx';
import { inr, num, shortDate, dateTime } from '../format.js';

export function Overview() {
  const { data, error, loading } = useApi('/admin/summary');
  if (loading) return <Loading />;
  if (error) return <LoadError error={error} />;
  return (
    <div>
      <section className="due-panel admin-panel">
        <div>
          <p className="eyebrow">Tax year {data.taxYear}</p>
          <h1>{inr(data.collected)} collected so far</h1>
          <p className="lead-sm">{data.paidCount} payments received · {inr(data.outstanding)} still due on {data.unpaidCount} verified {data.unpaidCount === 1 ? 'property' : 'properties'} · {data.failedCount} failed {data.failedCount === 1 ? 'attempt' : 'attempts'}</p>
        </div>
        <Link className="btn btn-ghost-light" to="/admin/payments">Payments report</Link>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Waiting for verification <span className="count">{data.pendingCount}</span></h2>
          <Link to="/admin/properties">Open the list</Link>
        </div>
        {data.pending.length === 0 ? (
          <p className="muted">Nothing to check. New properties from owners will appear here.</p>
        ) : (
          <ul className="plain-list">
            {data.pending.map((p) => (
              <li key={p.id}>
                <div><b>{p.code}</b><span className="muted"> · {p.ownerName} · {p.typeLabel}, {num(p.area)} sq ft</span></div>
                <span className="muted">added {shortDate(p.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mini-stats">
        <div className="card"><small>Registered owners</small><b>{data.owners}</b></div>
        <div className="card"><small>Properties on record</small><b>{data.properties}</b></div>
      </div>
    </div>
  );
}

const TABS = [['PENDING', 'Waiting'], ['VERIFIED', 'Verified'], ['REJECTED', 'Rejected'], ['ALL', 'All']];

export function VerifyProperties() {
  const [status, setStatus] = useState('PENDING');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => { const t = setTimeout(() => setQuery(q), 300); return () => clearTimeout(t); }, [q]);
  const { data, error, loading, reload } = useApi(`/admin/properties?status=${status}&q=${encodeURIComponent(query)}`);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState([]);
  const [done, setDone] = useState('');

  async function decide(p, decision) {
    setErrors([]);
    try {
      await api.post(`/admin/properties/${p.id}/verify`, { decision, reason });
      setDone(`${p.code} ${decision === 'approve' ? 'verified' : 'rejected'}.`);
      setRejecting(null);
      setReason('');
      reload();
    } catch (err) {
      setErrors(err.errors || [err.message]);
    }
  }

  const counts = data?.counts || {};
  return (
    <div>
      <PageHead title="Verify properties" sub="Check each property against the municipal records before the owner can pay." />
      <div className="toolbar">
        <div className="tabs" role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={status === k} className={status === k ? 'on' : ''} onClick={() => { setStatus(k); setDone(''); }}>
              {label}{k !== 'ALL' && counts[k] ? <span className="count">{counts[k]}</span> : null}
            </button>
          ))}
        </div>
        <input className="search" type="search" placeholder="Search Property ID, owner or address" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {done && <Notice tone="ok">{done}</Notice>}
      <Errors list={errors} />
      {loading && !data ? <Loading /> : error ? <LoadError error={error} /> : data.properties.length === 0 ? (
        <Empty title={status === 'PENDING' ? 'All caught up' : 'Nothing here'} text={status === 'PENDING' ? 'No property is waiting for verification.' : 'No property matches this view.'} />
      ) : (
        <div className="verify-list">
          {data.properties.map((p) => (
            <article key={p.id} className="card verify-item">
              <div className="verify-main">
                <div className="verify-title">
                  <Link to={`/properties/${p.id}`} className="prop-code">{p.code}</Link>
                  <Badge code={p.status}>{p.statusLabel}</Badge>
                </div>
                <p>{p.ownerName} · {p.address}</p>
                <p className="muted">{p.typeLabel} · {num(p.area)} sq ft · {p.zoneLabel} · yearly tax {inr(p.quote.tax)}</p>
                <p className="muted">Account: {p.accountName}, {p.accountMobile} · added {shortDate(p.createdAt)}</p>
                {p.status === 'REJECTED' && <p className="reject-note">{p.rejectReason}</p>}
              </div>
              {p.status === 'PENDING' && (
                rejecting === p.id ? (
                  <div className="reject-box">
                    <label>Reason for the owner<textarea rows="2" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Property ID does not match this address" autoFocus /></label>
                    <div className="form-actions">
                      <button type="button" className="btn btn-quiet" onClick={() => { setRejecting(null); setReason(''); }}>Cancel</button>
                      <button type="button" className="btn btn-danger" onClick={() => decide(p, 'reject')}>Reject</button>
                    </div>
                  </div>
                ) : (
                  <div className="verify-actions">
                    <button type="button" className="btn btn-primary" onClick={() => decide(p, 'approve')}>Verify</button>
                    <button type="button" className="btn btn-quiet" onClick={() => { setRejecting(p.id); setReason(''); setErrors([]); }}>Reject</button>
                  </div>
                )
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminPayments() {
  const [status, setStatus] = useState('ALL');
  const [year, setYear] = useState('');
  const { data, error, loading } = useApi(`/admin/payments?status=${status}${year ? `&year=${year}` : ''}`);
  if (error) return <LoadError error={error} />;
  const shownYear = year || data?.years?.[0] || '';
  return (
    <div>
      <PageHead title="Payments" sub="Every completed and failed payment. Download the list for the accounts section.">
        <a className="btn btn-primary" href={`/api/admin/payments.csv?status=${status}&year=${year || shownYear}`}>Download CSV</a>
      </PageHead>
      <div className="toolbar">
        <label className="inline">Tax year
          <select value={year || shownYear} onChange={(e) => setYear(e.target.value)}>
            {(data?.years || []).map((y) => <option key={y} value={y}>{y}</option>)}
            <option value="ALL">All years</option>
          </select>
        </label>
        <label className="inline">Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">All</option>
            <option value="SUCCESS">Paid</option>
            <option value="FAILED">Failed</option>
          </select>
        </label>
      </div>
      {loading && !data ? <Loading /> : (
        <>
          <div className="mini-stats three">
            <div className="card"><small>Collected</small><b>{inr(data.total)}</b></div>
            <div className="card"><small>Paid</small><b>{data.successCount}</b></div>
            <div className="card"><small>Failed</small><b>{data.failedCount}</b></div>
          </div>
          {data.payments.length === 0 ? <Empty title="No payments" text="No payment matches these filters." /> : (
            <section className="card">
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Date</th><th>Property ID</th><th>Owner</th><th>Year</th><th>Method</th><th className="num">Amount</th><th>Status</th><th>Reference</th></tr></thead>
                  <tbody>
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <td>{dateTime(p.completedAt)}</td>
                        <td><Link to={`/properties/${p.propertyId}`}>{p.propertyCode}</Link></td>
                        <td>{p.ownerName}</td>
                        <td>{p.taxYear}</td>
                        <td>{p.methodLabel}</td>
                        <td className="num money">{inr(p.amount)}</td>
                        <td><Badge code={p.status}>{p.statusLabel}</Badge></td>
                        <td>{p.status === 'SUCCESS' ? <Link to={`/receipt/${p.id}`}>{p.receiptNo}</Link> : <span className="muted">{p.txnId}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export function Rates() {
  const { data, error, loading } = useApi('/admin/rates');
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState([]);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data) setForm({ percent: String(data.percent), grid: JSON.parse(JSON.stringify(data.grid)) });
  }, [data]);
  if (loading || !form) return error ? <LoadError error={error} /> : <Loading />;

  const setCell = (z, t) => (e) => {
    setSaved(false);
    setForm({ ...form, grid: { ...form.grid, [z]: { ...form.grid[z], [t]: e.target.value } } });
  };

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    try {
      const r = await api.put('/admin/rates', form);
      setForm({ percent: String(r.percent), grid: r.grid });
      setSaved(true);
    } catch (err) {
      setErrors(err.errors || [err.message]);
    }
    setBusy(false);
  }

  return (
    <div className="narrow">
      <PageHead title="Tax rates" sub="Base rates are rupees per sq ft per year. Tax = area x base rate x tax rate." />
      <form className="card form-card" onSubmit={save} noValidate>
        <Errors list={errors} />
        {saved && <Notice tone="ok">Rates saved. New payments use them; payments already made keep their old amount.</Notice>}
        <div className="table-wrap">
          <table className="rate-table edit">
            <thead><tr><th>Zone</th>{Object.values(data.types).map((t) => <th key={t}>{t}</th>)}</tr></thead>
            <tbody>
              {Object.entries(data.zones).map(([z, label]) => (
                <tr key={z}>
                  <td>{label}</td>
                  {Object.keys(data.types).map((t) => (
                    <td key={t}><input aria-label={`${label} ${data.types[t]}`} inputMode="decimal" value={form.grid[z][t]} onChange={setCell(z, t)} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <label className="percent-field">Tax rate (% of annual value)
          <input inputMode="decimal" value={form.percent} onChange={(e) => { setSaved(false); setForm({ ...form, percent: e.target.value }); }} />
        </label>
        <div className="form-actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving...' : 'Save rates'}</button>
        </div>
      </form>
    </div>
  );
}

export function Owners() {
  const { data, error, loading } = useApi('/admin/users');
  const [q, setQ] = useState('');
  if (loading) return <Loading />;
  if (error) return <LoadError error={error} />;
  const term = q.trim().toLowerCase();
  const rows = data.filter((u) => !term || `${u.name} ${u.email} ${u.mobile}`.toLowerCase().includes(term));
  return (
    <div>
      <PageHead title="Registered owners" sub={`${data.length} accounts`} />
      <div className="toolbar"><input className="search" type="search" placeholder="Search name, email or mobile" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {rows.length === 0 ? <Empty title="No owners found" text="Try a different search." /> : (
        <section className="card">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Mobile</th><th className="num">Properties</th><th className="num">Total paid</th><th>Joined</th></tr></thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td><b>{u.name}</b><div className="muted small">{u.address}</div></td>
                    <td>{u.email}</td>
                    <td>{u.mobile}</td>
                    <td className="num">{u.properties}</td>
                    <td className="num money">{inr(u.paid)}</td>
                    <td>{shortDate(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
