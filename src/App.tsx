import { useEffect, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAppStore } from './store';
import { isFirebaseConfigured } from './lib/firebase';
import { startWorkspaceSync } from './lib/firebaseSync';
import { canAccess } from './lib/permissions';
import { AccessDenied, AppShell, LockScreen } from './components/layout';
import { Toaster } from './components/ui';
import Login from './pages/Login';
import Setup from './pages/Setup';
import Dashboard from './pages/Dashboard';
import MyWorkspace from './pages/MyWorkspace';
import Employees from './pages/Employees';
import OrgChart from './pages/OrgChart';
import Documents from './pages/Documents';
import Recruitment from './pages/Recruitment';
import Onboarding from './pages/Onboarding';
import Offboarding from './pages/Offboarding';
import Performance from './pages/Performance';
import Learning from './pages/Learning';
import Attendance from './pages/Attendance';
import Leave from './pages/Leave';
import Payroll from './pages/Payroll';
import Benefits from './pages/Benefits';
import Expenses from './pages/Expenses';
import Announcements from './pages/Announcements';
import Helpdesk from './pages/Helpdesk';
import Analytics from './pages/Analytics';
import Reports from './pages/Reports';
import Compliance from './pages/Compliance';
import Admin from './pages/Admin';
import AuditLog from './pages/AuditLog';
import Assistant from './pages/Assistant';

function AppRoutes() {
  const session = useAppStore((s) => s.session);
  const accounts = useAppStore((s) => s.accounts);
  const ensureSecuritySeeded = useAppStore((s) => s.ensureSecuritySeeded);
  const runAutomations = useAppStore((s) => s.runAutomations);
  const touchActivity = useAppStore((s) => s.touchActivity);
  const checkInactivity = useAppStore((s) => s.checkInactivity);
  const account = accounts.find((a) => a.id === session?.accountId);

  if (accounts.length === 0) return <Setup />;

  useEffect(() => {
    void ensureSecuritySeeded();
    runAutomations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured() || !session) return;
    const stop = startWorkspaceSync();
    return stop;
  }, [session?.accountId]);

  useEffect(() => {
    if (!session) return;
    const handler = () => touchActivity();
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'mousemove', 'touchstart', 'wheel'];
    events.forEach((ev) => window.addEventListener(ev, handler, { passive: true }));
    const timer = window.setInterval(() => checkInactivity(), 10000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkInactivity();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, handler));
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [session?.accountId, session?.locked, touchActivity, checkInactivity]);

  if (!session || !account) return <Login />;

  const guard = (path: string, element: ReactNode) => (canAccess(account.role, path) ? element : <AccessDenied />);

  return (
    <>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/workspace" element={<MyWorkspace />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/employees" element={guard('/employees', <Employees />)} />
          <Route path="/org-chart" element={guard('/org-chart', <OrgChart />)} />
          <Route path="/documents" element={guard('/documents', <Documents />)} />
          <Route path="/recruitment" element={guard('/recruitment', <Recruitment />)} />
          <Route path="/onboarding" element={guard('/onboarding', <Onboarding />)} />
          <Route path="/offboarding" element={guard('/offboarding', <Offboarding />)} />
          <Route path="/performance" element={<Performance />} />
          <Route path="/learning" element={<Learning />} />
          <Route path="/attendance" element={<Attendance />} />
          <Route path="/leave" element={<Leave />} />
          <Route path="/payroll" element={guard('/payroll', <Payroll />)} />
          <Route path="/benefits" element={<Benefits />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/announcements" element={<Announcements />} />
          <Route path="/helpdesk" element={<Helpdesk />} />
          <Route path="/analytics" element={guard('/analytics', <Analytics />)} />
          <Route path="/reports" element={guard('/reports', <Reports />)} />
          <Route path="/compliance" element={guard('/compliance', <Compliance />)} />
          <Route path="/admin" element={guard('/admin', <Admin />)} />
          <Route path="/audit" element={guard('/audit', <AuditLog />)} />
          <Route path="/login" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
      {session.locked && <LockScreen />}
    </>
  );
}

export default function App() {
  return (
    <HashRouter>
      <AppRoutes />
      <Toaster />
    </HashRouter>
  );
}
