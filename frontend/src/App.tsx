import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes } from "react-router";
import { ApiError } from "./api/client";
import type { User } from "./api/types";
import { AuthProvider, useAuth } from "./auth/auth";
import { navFor } from "./nav";
import AdminPage from "./pages/Admin";
import AlertsPage from "./pages/Alerts";
import DashboardPage from "./pages/Dashboard";
import ExportsPage from "./pages/Exports";
import GanttPage from "./pages/Gantt";
import Login from "./pages/Login";
import InventoryPage from "./pages/Inventory";
import WorkOrdersPage from "./pages/WorkOrders";
import { useLive } from "./ws/useLive";

const LIVE_LABEL = { online: "Tersambung", connecting: "Menyambung…", offline: "Terputus" } as const;

export function Shell({ user }: { user: User }) {
  const { logout } = useAuth();
  const status = useLive(true);
  return (
    <>
      <a className="skip-link" href="#main">Lompat ke konten</a>
      <header className="app-header">
        <p className="brand">PredictMaint</p>
        <nav className="nav" aria-label="Navigasi utama">{navFor(user.role).map((n) => <NavLink key={n.path} to={n.path}>{n.label}</NavLink>)}</nav>
        <div className="who">
          <span className="live" data-status={status}>{LIVE_LABEL[status]}</span>
          <span>{user.username} · {user.role}</span>
          <button className="btn ghost" onClick={logout}>Keluar</button>
        </div>
      </header>
      <main id="main" tabIndex={-1}><Outlet /></main>
    </>
  );
}

function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <p className="page muted">Memuat sesi…</p>;
  if (!user) return <Navigate to="/login" replace />;
  return <Shell user={user} />;
}

function Routing({ qc }: { qc: QueryClient }) {
  const { user } = useAuth();
  useEffect(() => { if (!user) qc.clear(); }, [user, qc]);
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/alerts" element={<AlertsPage />} />
        <Route path="/work-orders" element={<WorkOrdersPage />} />
        <Route path="/gantt" element={<GanttPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/exports" element={<ExportsPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  const [qc] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2 } },
  }));
  return (
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <AuthProvider><Routing qc={qc} /></AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
