import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Sidebar from './components/Sidebar';

// Resilient dynamic import helper to recover from dev server restarts or stale bundle hashes
const lazyWithRetry = (componentImport) =>
  lazy(async () => {
    try {
      return await componentImport();
    } catch (error) {
      const isDynamicImportError =
        error?.message?.includes('Failed to fetch dynamically imported module') ||
        error?.message?.includes('Importing a module script failed');

      if (isDynamicImportError) {
        const hasReloaded = window.sessionStorage.getItem('lazy_retry_reloaded');
        if (!hasReloaded) {
          window.sessionStorage.setItem('lazy_retry_reloaded', 'true');
          window.location.reload();
          return new Promise(() => {});
        }
      }
      throw error;
    }
  });

// Lazy-loaded route pages for optimized initial bundle size and code splitting
const Login = lazyWithRetry(() => import('./pages/Login'));
const Dashboard = lazyWithRetry(() => import('./pages/Dashboard'));
const Employee = lazyWithRetry(() => import('./pages/Employee'));
const Finance = lazyWithRetry(() => import('./pages/finance/Finance'));
const ClientSideFinance = lazyWithRetry(() => import('./pages/finance/ClientSideFinance'));
const ClientInvoicesPage = lazyWithRetry(() => import('./pages/finance/ClientInvoicesPage'));
const ReceiptsPage = lazyWithRetry(() => import('./pages/finance/ReceiptsPage'));
const ArAgeingPage = lazyWithRetry(() => import('./pages/finance/ArAgeingPage'));
const ClientStatementsPage = lazyWithRetry(() => import('./pages/finance/ClientStatementsPage'));
const SupplierSideFinance = lazyWithRetry(() => import('./pages/finance/SupplierSideFinance'));
const SupplierInvoicesPage = lazyWithRetry(() => import('./pages/finance/SupplierInvoicesPage'));
const SupplierPaymentsPage = lazyWithRetry(() => import('./pages/finance/SupplierPaymentsPage'));
const ApAgeingPage = lazyWithRetry(() => import('./pages/finance/ApAgeingPage'));
const SupplierStatementsPage = lazyWithRetry(() => import('./pages/finance/SupplierStatementsPage'));
const CashBookFinance = lazyWithRetry(() => import('./pages/finance/CashBookFinance'));
const TaxFinance = lazyWithRetry(() => import('./pages/finance/TaxFinance'));
const CashFlowFinance = lazyWithRetry(() => import('./pages/finance/CashFlowFinance'));
const MasterData = lazyWithRetry(() => import('./pages/masterData/MasterData'));
const TasksPage = lazyWithRetry(() => import('./pages/TasksPage'));
const ProjectEditPage = lazyWithRetry(() => import('./pages/ProjectEditPage'));

const PageLoadingFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-gray-50">
    <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
  </div>
);

const ScrollToTop = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
};

const RequireAuth = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
};

const RequireAdmin = ({ children }) => {
  const { user, isAdmin, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!isAdmin) {
    return <Navigate to={user ? `/employee/${user.id}` : '/login'} replace />;
  }

  return children;
};

const RequireProjectAccess = ({ children }) => {
  const { user, isAdmin, isProjectManager, canManageProjects, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const hasAccess = Boolean(isAdmin || isProjectManager || canManageProjects);
  if (!hasAccess) {
    return <Navigate to={user ? `/employee/${user.id}` : '/login'} replace />;
  }

  return children;
};

const App = () => {
  const { user, isAdmin, isProjectManager, canManageProjects, loading } = useAuth();

  useEffect(() => {
    window.sessionStorage.removeItem('lazy_retry_reloaded');
  }, []);
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem('volvitech_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('volvitech_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const hasProjectAccess = Boolean(isAdmin || isProjectManager || canManageProjects);
  const defaultHome = user
    ? (hasProjectAccess ? '/projects' : `/employee/${user.id}`)
    : '/login';

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <ScrollToTop />
      {user && <Sidebar isCollapsed={isCollapsed} onToggleCollapse={toggleCollapsed} />}
      <div className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${user ? (isCollapsed ? 'md:pl-20' : 'md:pl-64') : ''}`}>
        <main className="flex-1">
          <Suspense fallback={<PageLoadingFallback />}>
            <Routes>
              <Route path="/login" element={user ? <Navigate to={defaultHome} replace /> : <Login />} />
              <Route
                path="/projects"
                element={
                  <RequireAuth>
                    <RequireProjectAccess>
                      <Dashboard />
                    </RequireProjectAccess>
                  </RequireAuth>
                }
              />
              <Route
                path="/projects/new"
                element={
                  <RequireAuth>
                    <ProjectEditPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/projects/:id/edit"
                element={
                  <RequireAuth>
                    <ProjectEditPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/projects/:id"
                element={
                  <RequireAuth>
                    <ProjectEditPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/tasks"
                element={
                  <RequireAuth>
                    <TasksPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/projects/:projectId/tasks"
                element={
                  <RequireAuth>
                    <TasksPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/dashboard"
                element={<Navigate to="/projects" replace />}
              />
              <Route
                path="/master-data"
                element={<Navigate to="/master-data/clients" replace />}
              />
              <Route
                path="/master-data/clients"
                element={<RequireAuth><MasterData fixedSegment="CLIENTS" /></RequireAuth>}
              />
              <Route
                path="/master-data/suppliers"
                element={<RequireAuth><MasterData fixedSegment="SUPPLIERS" /></RequireAuth>}
              />
              <Route
                path="/master-data/user-management"
                element={<RequireAuth><MasterData fixedSegment="EMPLOYEES" /></RequireAuth>}
              />
              <Route
                path="/master-data/users"
                element={<Navigate to="/master-data/user-management" replace />}
              />
              <Route
                path="/master-data/employees"
                element={<Navigate to="/master-data/user-management" replace />}
              />
              <Route
                path="/master-data/:companyId"
                element={<RequireAuth><MasterData /></RequireAuth>}
              />
              <Route
                path="/sales"
                element={<RequireAuth><RequireAdmin><Navigate to="/sales/client-pos" replace /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/sales/client-pos"
                element={<RequireAuth><RequireAdmin><ClientSideFinance fixedTab="POS" /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/purchases"
                element={<RequireAuth><RequireAdmin><Navigate to="/finance/supplier" replace /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/purchases/supplier-pos"
                element={<RequireAuth><RequireAdmin><Navigate to="/finance/supplier" replace /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/finance/client"
                element={<RequireAuth><RequireAdmin><ClientSideFinance fixedTab="POS" /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/finance/client-pos"
                element={<RequireAuth><RequireAdmin><ClientSideFinance fixedTab="POS" /></RequireAdmin></RequireAuth>}
              />
              {/* 1. Client Invoices */}
              <Route
                path="/finance/client-invoices"
                element={<RequireAuth><RequireAdmin><ClientInvoicesPage /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/finance/invoices"
                element={<RequireAuth><RequireAdmin><ClientInvoicesPage /></RequireAdmin></RequireAuth>}
              />

              {/* 2. Receipts */}
              <Route
                path="/finance/receipts"
                element={<RequireAuth><RequireAdmin><ReceiptsPage /></RequireAdmin></RequireAuth>}
              />

              {/* 3. AR Ageing */}
              <Route
                path="/finance/ar-ageing"
                element={<RequireAuth><RequireAdmin><ArAgeingPage /></RequireAdmin></RequireAuth>}
              />

              {/* 4. Client Statements */}
              <Route
                path="/finance/client-statements"
                element={<RequireAuth><RequireAdmin><ClientStatementsPage /></RequireAdmin></RequireAuth>}
              />

              {/* Supplier Side Overview & Procurement POs */}
              <Route
                path="/finance/supplier"
                element={<RequireAuth><RequireAdmin><SupplierSideFinance /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/finance/supplier-pos"
                element={<RequireAuth><RequireAdmin><SupplierSideFinance /></RequireAdmin></RequireAuth>}
              />

              {/* 5. Supplier Invoices (Vendor Bills) */}
              <Route
                path="/finance/supplier-invoices"
                element={<RequireAuth><RequireAdmin><SupplierInvoicesPage /></RequireAdmin></RequireAuth>}
              />

              {/* 6. Payments (Vendor Disbursements) */}
              <Route
                path="/finance/payments"
                element={<RequireAuth><RequireAdmin><SupplierPaymentsPage /></RequireAdmin></RequireAuth>}
              />

              {/* 7. AP Ageing */}
              <Route
                path="/finance/ap-ageing"
                element={<RequireAuth><RequireAdmin><ApAgeingPage /></RequireAdmin></RequireAuth>}
              />

              {/* 8. Supplier Statements */}
              <Route
                path="/finance/supplier-statements"
                element={<RequireAuth><RequireAdmin><SupplierStatementsPage /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/finance/cash-book"
                element={<RequireAuth><RequireAdmin><CashBookFinance /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/finance/tax"
                element={<RequireAuth><RequireAdmin><TaxFinance /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/finance/cash-flow"
                element={<RequireAuth><RequireAdmin><CashFlowFinance /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/finance"
                element={<RequireAuth><RequireAdmin><Finance /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/finance/*"
                element={<RequireAuth><RequireAdmin><Finance /></RequireAdmin></RequireAuth>}
              />
              <Route
                path="/docs"
                element={<Navigate to="/master-data" replace />}
              />
              <Route
                path="/employee/:id"
                element={<RequireAuth><Employee /></RequireAuth>}
              />
              <Route path="/" element={<Navigate to={defaultHome} replace />} />
              <Route path="*" element={<Navigate to={defaultHome} replace />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    </div>
  );
};

export default App;