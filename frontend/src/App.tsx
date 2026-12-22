import { type ReactNode, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { PublicLayout } from './components/PublicLayout';
import { BENDAHARA_ROLE, KETUA_ROLE, SYSTEM_ADMIN_ROLE } from './api/types';
import { AuthProvider, useAuth } from './context/AuthContext';
import { MosqueProvider } from './context/MosqueContext';
import { SubscriptionProvider } from './context/SubscriptionContext';
import { ToastProvider } from './context/ToastContext';
import { detectTenant } from './lib/tenant';
import { AdminContentPage } from './pages/AdminContentPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminDonationsPage } from './pages/AdminDonationsPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminMosquesPage } from './pages/AdminMosquesPage';
import { AdminSubscriptionsPage } from './pages/AdminSubscriptionsPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { CentralLandingPage } from './pages/CentralLandingPage';
import { DemoLoginPage } from './pages/DemoLoginPage';
import { HomePage } from './pages/HomePage';
import { MosqueProfilePage } from './pages/MosqueProfilePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ReportsPage } from './pages/ReportsPage';
import { TransactionDetailPage } from './pages/TransactionDetailPage';
import { TransactionsPage } from './pages/TransactionsPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/pengurus/login" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}

function RequireSystemAdmin({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== SYSTEM_ADMIN_ROLE) {
    return <Navigate to="/pengurus" replace />;
  }
  return <>{children}</>;
}

/** Konten portal (banner, galeri foto, QRIS) hanya untuk Ketua DKM dan Admin Sistem. */
function RequireContentManager({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== SYSTEM_ADMIN_ROLE && user?.role !== KETUA_ROLE) {
    return <Navigate to="/pengurus" replace />;
  }
  return <>{children}</>;
}

/** Verifikasi donasi QRIS hanya untuk Bendahara DKM dan Ketua DKM (ketua hanya memantau). */
function RequireDonationManager({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== BENDAHARA_ROLE && user?.role !== KETUA_ROLE) {
    return <Navigate to="/pengurus" replace />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  const tenant = detectTenant();

  // Apex domain (amanira.id): central mosque directory + Admin Sistem panel only.
  // Mosque public portals and pengurus panels live on their own <slug> subdomains.
  if (tenant.mode === 'central') {
    return (
      <Routes>
        <Route path="/" element={<CentralLandingPage />} />
        <Route path="/pengurus/login" element={<AdminLoginPage />} />
        <Route
          path="/pengurus"
          element={
            <RequireAuth>
              <AdminDashboardPage />
            </RequireAuth>
          }
        />
        <Route
          path="/pengurus/konten"
          element={
            <RequireAuth>
              <RequireContentManager>
                <AdminContentPage />
              </RequireContentManager>
            </RequireAuth>
          }
        />
        <Route
          path="/pengurus/donasi"
          element={
            <RequireAuth>
              <RequireDonationManager>
                <AdminDonationsPage />
              </RequireDonationManager>
            </RequireAuth>
          }
        />
        <Route
          path="/pengurus/masjid"
          element={
            <RequireAuth>
              <RequireSystemAdmin>
                <AdminMosquesPage />
              </RequireSystemAdmin>
            </RequireAuth>
          }
        />
        <Route
          path="/pengurus/pengguna"
          element={
            <RequireAuth>
              <RequireSystemAdmin>
                <AdminUsersPage />
              </RequireSystemAdmin>
            </RequireAuth>
          }
        />
        <Route
          path="/pengurus/langganan"
          element={
            <RequireAuth>
              <RequireSystemAdmin>
                <AdminSubscriptionsPage />
              </RequireSystemAdmin>
            </RequireAuth>
          }
        />
        <Route path="/pengurus/demo-login" element={<DemoLoginPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  const isMosqueSubdomain = tenant.mode === 'mosque';

  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/transaksi" element={<TransactionsPage />} />
        <Route path="/transaksi/:reference" element={<TransactionDetailPage />} />
        <Route path="/laporan" element={<ReportsPage />} />
        <Route path="/tentang" element={<MosqueProfilePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="/pengurus/login" element={<AdminLoginPage />} />
      <Route path="/pengurus/demo-login" element={<DemoLoginPage />} />
      <Route
        path="/pengurus"
        element={
          <RequireAuth>
            <AdminDashboardPage />
          </RequireAuth>
        }
      />
      <Route
        path="/pengurus/konten"
        element={
          <RequireAuth>
            <RequireContentManager>
              <AdminContentPage />
            </RequireContentManager>
          </RequireAuth>
        }
      />
      <Route
        path="/pengurus/donasi"
        element={
          <RequireAuth>
            <RequireDonationManager>
              <AdminDonationsPage />
            </RequireDonationManager>
          </RequireAuth>
        }
      />
      {isMosqueSubdomain ? (
        <>
          {/* System-wide management only exists on the central portal. */}
          <Route path="/pengurus/masjid" element={<Navigate to="/pengurus" replace />} />
          <Route path="/pengurus/pengguna" element={<Navigate to="/pengurus" replace />} />
          <Route path="/pengurus/langganan" element={<Navigate to="/pengurus" replace />} />
        </>
      ) : (
        <>
          <Route
            path="/pengurus/masjid"
            element={
              <RequireAuth>
                <RequireSystemAdmin>
                  <AdminMosquesPage />
                </RequireSystemAdmin>
              </RequireAuth>
            }
          />
          <Route
            path="/pengurus/pengguna"
            element={
              <RequireAuth>
                <RequireSystemAdmin>
                  <AdminUsersPage />
                </RequireSystemAdmin>
              </RequireAuth>
            }
          />
          <Route
            path="/pengurus/langganan"
            element={
              <RequireAuth>
                <RequireSystemAdmin>
                  <AdminSubscriptionsPage />
                </RequireSystemAdmin>
              </RequireAuth>
            }
          />
        </>
      )}
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <ToastProvider>
        <MosqueProvider>
          <AuthProvider>
            <SubscriptionProvider>
              <AppRoutes />
            </SubscriptionProvider>
          </AuthProvider>
        </MosqueProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
