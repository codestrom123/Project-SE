// All page addresses. Role checks here only decide what to show; the API checks every request again.
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { Loading, Notice } from './components/bits.jsx';
import { useSession, homeFor } from './session.jsx';
import { Home, Login, Register, Logout, HowTaxWorks } from './pages/Public.jsx';
import { Dashboard, Properties, AddProperty, PropertyDetail, Gateway, Receipt, Payments } from './pages/Owner.jsx';
import { Overview, VerifyProperties, AdminPayments, Rates, Owners } from './pages/Admin.jsx';

function Only({ role, children }) {
  const { user, ready } = useSession();
  const location = useLocation();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (role && user.role !== role) return <Notice tone="bad">This page is not part of your account. <a href={homeFor(user)}>Go to your home page</a>.</Notice>;
  return children;
}

function NotFound() {
  return <Notice tone="info">That page does not exist. <a href="/">Back to the start</a>.</Notice>;
}

export default function App() {
  const { ready } = useSession();
  const { pathname } = useLocation();
  if (!ready) return null;

  // the receipt is a print page, so it has no menu around it
  if (pathname.startsWith('/receipt/')) {
    return <Routes><Route path="/receipt/:id" element={<Only><Receipt /></Only>} /></Routes>;
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/logout" element={<Logout />} />
        <Route path="/how-tax-works" element={<HowTaxWorks />} />

        <Route path="/dashboard" element={<Only role="OWNER"><Dashboard /></Only>} />
        <Route path="/properties" element={<Only role="OWNER"><Properties /></Only>} />
        <Route path="/properties/new" element={<Only role="OWNER"><AddProperty /></Only>} />
        <Route path="/properties/:id" element={<Only><PropertyDetail /></Only>} />
        <Route path="/pay/:id" element={<Only role="OWNER"><Gateway /></Only>} />
        <Route path="/payments" element={<Only role="OWNER"><Payments /></Only>} />

        <Route path="/admin" element={<Only role="ADMIN"><Overview /></Only>} />
        <Route path="/admin/properties" element={<Only role="ADMIN"><VerifyProperties /></Only>} />
        <Route path="/admin/payments" element={<Only role="ADMIN"><AdminPayments /></Only>} />
        <Route path="/admin/rates" element={<Only role="ADMIN"><Rates /></Only>} />
        <Route path="/admin/users" element={<Only role="ADMIN"><Owners /></Only>} />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
