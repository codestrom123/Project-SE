// The frame around every page: municipal masthead, a short menu for the signed-in role, and the footer.
import { Link, NavLink } from 'react-router-dom';
import { useSession, homeFor } from '../session.jsx';
import { MUNICIPALITY } from '../../shared/labels.js';

const MENUS = {
  OWNER: [
    ['/dashboard', 'Home'],
    ['/properties', 'My properties'],
    ['/payments', 'Payments'],
    ['/how-tax-works', 'Tax rates'],
  ],
  ADMIN: [
    ['/admin', 'Overview'],
    ['/admin/properties', 'Verify properties'],
    ['/admin/payments', 'Payments'],
    ['/admin/rates', 'Tax rates'],
    ['/admin/users', 'Owners'],
  ],
};

export function Emblem() {
  return (
    <svg className="emblem" viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="10" />
      <path d="M9 19 20 10l11 9v11H9z" />
      <rect x="17" y="22" width="6" height="8" />
    </svg>
  );
}

export default function Layout({ children }) {
  const { user } = useSession();
  const menu = user ? MENUS[user.role] : null;
  return (
    <div className="shell">
      <header className="masthead">
        <div className="masthead-in">
          <Link to={homeFor(user)} className="brand">
            <Emblem />
            <span>
              <b>Property Tax Online</b>
              <small>{MUNICIPALITY}</small>
            </span>
          </Link>
          <div className="who">
            {user ? (
              <>
                <span className="who-name" title={user.email}>{user.name}{user.role === 'ADMIN' && <em> · Tax office</em>}</span>
                <Link className="btn btn-quiet btn-sm" to="/logout">Sign out</Link>
              </>
            ) : (
              <>
                <Link className="btn btn-quiet btn-sm" to="/login">Sign in</Link>
                <Link className="btn btn-accent btn-sm" to="/register">Register</Link>
              </>
            )}
          </div>
        </div>
        {menu && (
          <nav className="menu" aria-label="Main">
            <div className="menu-in">
              {menu.map(([to, label]) => (
                <NavLink key={to} to={to} end={to === '/admin' || to === '/dashboard'}>{label}</NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>
      <main className="main">{children}</main>
      <footer className="foot">
        <div>{MUNICIPALITY} · Property Tax Department (prototype for a college project)</div>
        <div>Payments here use a test gateway. No real money is taken.</div>
      </footer>
    </div>
  );
}
