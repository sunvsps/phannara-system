import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineBanner, Toast } from './components/Notices';
import { DialogProvider } from './context/DialogContext';
import { NoticeProvider } from './context/NoticeContext';
import { homeOf, SessionProvider, useSession } from './context/SessionContext';
import { AppLayout } from './layouts/AppLayout';
import { ApiError } from './lib/api';
import BedsPage from './pages/BedsPage';
import CoursesPage from './pages/CoursesPage';
import CustomersPage from './pages/CustomersPage';
import LoginPage from './pages/LoginPage';
import PaymentsPage from './pages/PaymentsPage';
import QueuePage from './pages/QueuePage';
import TimecardPage from './pages/TimecardPage';
import type { Role } from './types';

// หน้าของเจ้าของร้านแยกไฟล์ออกไป เครื่อง Reception จึงไม่ต้องโหลด
const AccountsLayout = lazy(() => import('./pages/owner/accounts/AccountsLayout'));
const TodayPage = lazy(() => import('./pages/owner/accounts/TodayPage'));
const ClosingPage = lazy(() => import('./pages/owner/accounts/ClosingPage'));
const HistoryPage = lazy(() => import('./pages/owner/accounts/HistoryPage'));
const ReportsPage = lazy(() => import('./pages/owner/accounts/ReportsPage'));
const ProgramsPage = lazy(() => import('./pages/owner/ProgramsPage'));
const StaffPage = lazy(() => import('./pages/owner/StaffPage'));
const ActivityPage = lazy(() => import('./pages/owner/ActivityPage'));
const GuidePage = lazy(() => import('./pages/GuidePage'));

/** อีกเครื่องอาจแก้ข้อมูล จึงดึงใหม่ทุก 15 วินาที (หยุดเองเมื่อพับหน้าจอ) */
export const createClient = () => new QueryClient({ defaultOptions: { queries: { refetchInterval: 15_000, retry: (n, e) => n < 1 && !(e instanceof ApiError && e.status > 0) } } });
const client = createClient();

/** ไม่ใส่ role = เข้าได้ทุกบทบาทที่ล็อกอินแล้ว */
function RoleRoute({ role }: { role?: Role }) {
  const { me } = useSession();
  const { pathname, search } = useLocation();
  if (!me) return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  return !role || me.role === role ? <AppLayout /> : <Navigate to={homeOf(me)} replace />;
}
function Home() {
  const { me } = useSession();
  return <Navigate to={me ? homeOf(me) : '/login'} replace />;
}

export function AppRoutes() {
  if (!useSession().ready) return null;
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/reception" element={<RoleRoute role="reception" />}>
        <Route index element={<Navigate to="queue" replace />} />
        <Route path="queue" element={<QueuePage />} />
        <Route path="beds" element={<BedsPage />} />
        <Route path="timecard" element={<TimecardPage />} />
        <Route path="payments" element={<PaymentsPage />} />
        <Route path="courses" element={<CoursesPage />} />
        <Route path="customers" element={<CustomersPage />} />
      </Route>
      <Route path="/owner" element={<RoleRoute role="owner" />}>
        <Route index element={<Navigate to="accounts" replace />} />
        <Route path="accounts" element={<AccountsLayout />}>
          <Route index element={<Navigate to="today" replace />} />
          <Route path="today" element={<TodayPage />} />
          <Route path="close" element={<ClosingPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="reports" element={<ReportsPage />} />
        </Route>
        <Route path="queue" element={<QueuePage />} />
        <Route path="beds" element={<BedsPage />} />
        <Route path="timecard" element={<TimecardPage />} />
        <Route path="programs" element={<ProgramsPage />} />
        <Route path="courses" element={<CoursesPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="staff" element={<StaffPage />} />
        <Route path="activity" element={<ActivityPage />} />
      </Route>
      <Route path="/how-to-owner" element={<RoleRoute role="owner" />}><Route index element={<GuidePage guide="owner" />} /></Route>
      <Route path="/how-to-reception" element={<RoleRoute />}><Route index element={<GuidePage guide="reception" />} /></Route>
      <Route path="*" element={<Home />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary><QueryClientProvider client={client}><NoticeProvider><SessionProvider><DialogProvider>
      <BrowserRouter><OfflineBanner /><AppRoutes /><Toast /></BrowserRouter>
    </DialogProvider></SessionProvider></NoticeProvider></QueryClientProvider></ErrorBoundary>
  );
}
