import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Sidebar from './components/Sidebar';
import RouteGuard from './components/auth/RouteGuard';
import { defaultRouteFor } from './utils/permissions';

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
          return new Promise(() => { });
        }
      }
      throw error;
    }
  });

// Lazy-loaded route pages for optimized initial bundle size and code splitting
const Login = lazyWithRetry(() => import('./pages/Login'));
const Dashboard = lazyWithRetry(() => import('./pages/Dashboard'));
const Employee = lazyWithRetry(() => import('./pages/Employee'));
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
const CashBookInflowPage = lazyWithRetry(() => import('./pages/finance/CashBookInflowPage'));
const CashBookOutflowPage = lazyWithRetry(() => import('./pages/finance/CashBookOutflowPage'));
const ProjectFinancialsPage = lazyWithRetry(() => import('./pages/finance/ProjectFinancialsPage'));
const TaxFinance = lazyWithRetry(() => import('./pages/finance/TaxFinance'));
const CashFlowFinance = lazyWithRetry(() => import('./pages/finance/CashFlowFinance'));
const MasterData = lazyWithRetry(() => import('./pages/masterData/MasterData'));
const TasksPage = lazyWithRetry(() => import('./pages/TasksPage'));
const ProjectEditPage = lazyWithRetry(() => import('./pages/ProjectEditPage'));
const ChangePasswordPage = lazyWithRetry(() => import('./pages/auth/ChangePasswordPage'));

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

const App = () => {
  const { user, primaryRole, loading } = useAuth();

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
      } catch { }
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

  const defaultHome = user ? defaultRouteFor(primaryRole) : '/login';

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <ScrollToTop />
      {user && <Sidebar isCollapsed={isCollapsed} onToggleCollapse={toggleCollapsed} />}
      <div className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${user ? (isCollapsed ? 'md:pl-[68px]' : 'md:pl-72') : ''}`}>
        <main className="flex-1">
          <Suspense fallback={<PageLoadingFallback />}>
            <Routes>
              <Route path="/login" element={user ? <Navigate to={defaultHome} replace /> : <Login />} />
              <Route path="/change-password" element={<ChangePasswordPage />} />
              <Route
                path="/projects"
                element={
                  <RouteGuard>
                    <Dashboard />
                  </RouteGuard>
                }
              />
              <Route
                path="/projects/new"
                element={
                  <RouteGuard>
                    <ProjectEditPage />
                  </RouteGuard>
                }
              />
              <Route
                path="/projects/:id/edit"
                element={
                  <RouteGuard>
                    <ProjectEditPage />
                  </RouteGuard>
                }
              />
              <Route
                path="/projects/:id"
                element={
                  <RouteGuard>
                    <ProjectEditPage />
                  </RouteGuard>
                }
              />
              <Route
                path="/tasks"
                element={
                  <RouteGuard>
                    <TasksPage />
                  </RouteGuard>
                }
              />
              <Route
                path="/projects/:projectId/tasks"
                element={
                  <RouteGuard>
                    <TasksPage />
                  </RouteGuard>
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
                element={<RouteGuard><MasterData fixedSegment="CLIENTS" /></RouteGuard>}
              />
              <Route
                path="/master-data/suppliers"
                element={<RouteGuard><MasterData fixedSegment="SUPPLIERS" /></RouteGuard>}
              />
              <Route
                path="/master-data/user-management"
                element={<RouteGuard><MasterData fixedSegment="EMPLOYEES" /></RouteGuard>}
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
                path="/master-data/roles"
                element={<RouteGuard><MasterData fixedSegment="ROLES" /></RouteGuard>}
              />
              <Route
                path="/admin/roles"
                element={<Navigate to="/master-data/roles" replace />}
              />
              <Route
                path="/admin/users"
                element={<Navigate to="/master-data/user-management" replace />}
              />
              <Route
                path="/admin"
                element={<Navigate to="/master-data/roles" replace />}
              />
              <Route
                path="/master-data/:companyId"
                element={<RouteGuard><MasterData /></RouteGuard>}
              />
              <Route
                path="/sales"
                element={<RouteGuard><Navigate to="/sales/client-pos" replace /></RouteGuard>}
              />
              <Route
                path="/sales/client-pos"
                element={<RouteGuard><ClientSideFinance fixedTab="POS" /></RouteGuard>}
              />
              <Route
                path="/purchases"
                element={<RouteGuard><Navigate to="/finance/supplier" replace /></RouteGuard>}
              />
              <Route
                path="/purchases/supplier-pos"
                element={<RouteGuard><Navigate to="/finance/supplier" replace /></RouteGuard>}
              />
              <Route
                path="/finance/client"
                element={<RouteGuard><ClientSideFinance fixedTab="POS" /></RouteGuard>}
              />
              <Route
                path="/finance/client-pos"
                element={<RouteGuard><ClientSideFinance fixedTab="POS" /></RouteGuard>}
              />
              {/* 1. Client Invoices */}
              <Route
                path="/finance/client-invoices"
                element={<RouteGuard><ClientInvoicesPage /></RouteGuard>}
              />
              <Route
                path="/finance/invoices"
                element={<RouteGuard><ClientInvoicesPage /></RouteGuard>}
              />

              {/* 2. Receipts */}
              <Route
                path="/finance/receipts"
                element={<RouteGuard><ReceiptsPage /></RouteGuard>}
              />

              {/* 3. AR Ageing */}
              <Route
                path="/finance/ar-ageing"
                element={<RouteGuard><ArAgeingPage /></RouteGuard>}
              />

              {/* 4. Client Statements */}
              <Route
                path="/finance/client-statements"
                element={<RouteGuard><ClientStatementsPage /></RouteGuard>}
              />

              {/* Supplier Side Overview & Procurement POs */}
              <Route
                path="/finance/supplier"
                element={<RouteGuard><SupplierSideFinance /></RouteGuard>}
              />
              <Route
                path="/finance/supplier-pos"
                element={<RouteGuard><SupplierSideFinance /></RouteGuard>}
              />

              {/* 5. Supplier Invoices (Vendor Bills) */}
              <Route
                path="/finance/supplier-invoices"
                element={<RouteGuard><SupplierInvoicesPage /></RouteGuard>}
              />

              {/* 6. Payments (Vendor Disbursements) */}
              <Route
                path="/finance/payments"
                element={<RouteGuard><SupplierPaymentsPage /></RouteGuard>}
              />

              {/* 7. AP Ageing */}
              <Route
                path="/finance/ap-ageing"
                element={<RouteGuard><ApAgeingPage /></RouteGuard>}
              />

              {/* 8. Supplier Statements */}
              <Route
                path="/finance/supplier-statements"
                element={<RouteGuard><SupplierStatementsPage /></RouteGuard>}
              />
              <Route
                path="/finance/cash-book"
                element={<RouteGuard><CashBookFinance /></RouteGuard>}
              />
              <Route
                path="/finance/cash-book/inflow"
                element={<RouteGuard><CashBookInflowPage /></RouteGuard>}
              />
              <Route
                path="/finance/cash-book/outflow"
                element={<RouteGuard><CashBookOutflowPage /></RouteGuard>}
              />
              <Route
                path="/finance/cash-book/project-financials"
                element={<RouteGuard><ProjectFinancialsPage /></RouteGuard>}
              />
              <Route
                path="/finance/tax"
                element={<RouteGuard><TaxFinance /></RouteGuard>}
              />
              <Route
                path="/finance/cash-flow"
                element={<RouteGuard><CashFlowFinance /></RouteGuard>}
              />
              <Route
                path="/finance"
                element={<RouteGuard><Navigate to="/finance/client-invoices" replace /></RouteGuard>}
              />
              <Route
                path="/finance/*"
                element={<RouteGuard><Navigate to="/finance/client-invoices" replace /></RouteGuard>}
              />
              <Route
                path="/docs"
                element={<Navigate to="/master-data" replace />}
              />
              <Route
                path="/employee/:id"
                element={<RouteGuard><Employee /></RouteGuard>}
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