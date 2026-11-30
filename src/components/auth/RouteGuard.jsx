import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { canAccessRoute, defaultRouteFor } from '../../utils/permissions';

/**
 * RouteGuard: Defense-in-depth route perimeter protection
 * - Session verification spinner while auth resolves
 * - Redirects unauthenticated visitors to /login (saving attempted path)
 * - Forces password change if user.mustChangePassword is true
 * - Fail-closed RBAC perimeter check redirecting to default landing page
 */
export const RouteGuard = ({ children, requiredPermission, requiredRole }) => {
  const { user, loading, primaryRole, permissions, mustChangePassword } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50/50">
        <div className="w-9 h-9 border-3 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-3 text-xs font-medium text-gray-500 tracking-wide uppercase">Verifying session permissions...</p>
      </div>
    );
  }

  // 1. Unauthenticated check
  if (!user) {
    try {
      const targetUrl = location.pathname + location.search;
      if (location.pathname !== '/login') {
        sessionStorage.setItem('volvitech_auth_redirect', targetUrl);
      }
    } catch {}
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // 2. Forced password change check
  if (mustChangePassword && location.pathname !== '/change-password' && location.pathname !== '/login') {
    return <Navigate to="/change-password" replace />;
  }

  // 3. Optional specific permission or role overrides
  if (requiredPermission && !permissions.includes('admin.manage') && primaryRole !== 'admin') {
    if (!permissions.includes(requiredPermission)) {
      const fallback = defaultRouteFor(primaryRole);
      return <Navigate to={fallback} replace />;
    }
  }

  if (requiredRole && primaryRole !== 'admin') {
    const normReq = String(requiredRole).toLowerCase().replace(/[\s-]+/g, '_');
    if (primaryRole !== normReq) {
      const fallback = defaultRouteFor(primaryRole);
      return <Navigate to={fallback} replace />;
    }
  }

  // 4. Centralized Fail-Closed Route Perimeter Check
  const hasAccess = canAccessRoute(primaryRole, location.pathname, permissions);
  if (!hasAccess) {
    const fallback = defaultRouteFor(primaryRole);
    return <Navigate to={fallback} replace />;
  }

  return children;
};

export default RouteGuard;
