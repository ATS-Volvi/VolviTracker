import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import { useData } from './DataContext';
import {
  apiLogin,
  apiSignup,
  apiChangePassword,
  apiResetPassword,
  apiGetMe
} from '../services/api';
import { getPrimaryRole, can as canEvaluateAction } from '../utils/permissions';

const AuthContext = createContext(null);

const AUTH_STORAGE_KEY = 'volvitech_auth_session';
const LEGACY_USER_KEY = 'tracker_user';

export const AuthProvider = ({ children }) => {
  const { employees, updateEmployee } = useData();
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  // Hydrate session on app load
  useEffect(() => {
    try {
      // Check localStorage first, then sessionStorage
      let saved = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!saved) {
        saved = sessionStorage.getItem(AUTH_STORAGE_KEY);
      }

      if (saved) {
        const parsed = JSON.parse(saved);
        // Check expiration (both expiresAt timestamp and JWT exp payload claim)
        let isExpired = Boolean(parsed.expiresAt && Date.now() > parsed.expiresAt);
        if (!isExpired && parsed.token && typeof parsed.token === 'string') {
          try {
            const parts = parsed.token.split('.');
            if (parts.length === 3) {
              const payload = JSON.parse(atob(parts[1]));
              if (payload.exp && (payload.exp * 1000) < Date.now()) {
                isExpired = true;
              }
            }
          } catch {}
        }

        if (isExpired) {
          localStorage.removeItem(AUTH_STORAGE_KEY);
          sessionStorage.removeItem(AUTH_STORAGE_KEY);
          localStorage.removeItem(LEGACY_USER_KEY);
        } else {
          setUser(parsed.user);
          setSession(parsed);
          // Refresh authoritative user session & RBAC status in background
          apiGetMe().then(meRes => {
            if (meRes?.user) {
              const freshUser = {
                ...parsed.user,
                ...meRes.user,
                roles: meRes.user.roles || parsed.user?.roles || [],
                permissions: meRes.user.permissions || parsed.user?.permissions || [],
                mustChangePassword: Boolean(meRes.user.mustChangePassword)
              };
              setUser(freshUser);
              parsed.user = freshUser;
              if (localStorage.getItem(AUTH_STORAGE_KEY)) {
                localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(parsed));
              } else {
                sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(parsed));
              }
            }
          }).catch(() => {});
        }
      } else {
        // Check legacy tracker_user
        const legacy = localStorage.getItem(LEGACY_USER_KEY);
        if (legacy) {
          const u = JSON.parse(legacy);
          setUser(u);
        }
      }
    } catch {
      // Ignore hydration parse errors
    } finally {
      setLoading(false);
    }
  }, []);

  const persistSession = useCallback((sessionData, rememberMe = true) => {
    const serialized = JSON.stringify(sessionData);
    if (rememberMe) {
      localStorage.setItem(AUTH_STORAGE_KEY, serialized);
      localStorage.setItem(LEGACY_USER_KEY, JSON.stringify(sessionData.user));
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      sessionStorage.setItem(AUTH_STORAGE_KEY, serialized);
      localStorage.setItem(LEGACY_USER_KEY, JSON.stringify(sessionData.user));
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
    setUser(sessionData.user);
    setSession(sessionData);
  }, []);

  // Login via server API endpoint (/api/auth/login)
  const login = async (email, password, rememberMe = true) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, error: 'Please enter your email address.' };
    }
    if (!password) {
      return { success: false, error: 'Please enter your password.' };
    }

    try {
      const res = await apiLogin(cleanEmail, password);
      if (!res || !res.token || !res.user) {
        return { success: false, error: 'Authentication failed. Please check your credentials.' };
      }

      const isTargetAdmin = res.user.isAdmin !== undefined
        ? Boolean(res.user.isAdmin)
        : (res.user.role || '').toLowerCase() === 'admin' ||
          (Array.isArray(res.user.roles) && res.user.roles.some(r => (typeof r === 'string' ? r : r.name || '').toLowerCase() === 'admin')) ||
          (Array.isArray(res.user.permissions) && res.user.permissions.includes('admin.manage'));

      const sessionUser = {
        id: String(res.user.id),
        fullName: res.user.fullName,
        email: res.user.email,
        role: res.user.role || 'Member',
        roles: Array.isArray(res.user.roles) ? res.user.roles : [res.user.role || 'Member'],
        permissions: Array.isArray(res.user.permissions) ? res.user.permissions : [],
        mustChangePassword: Boolean(res.user.mustChangePassword),
        avatar: res.user.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(res.user.fullName)}&background=0070F3&color=fff`,
        isAdmin: isTargetAdmin,
        userType: res.user.userType || 'internal',
        externalType: res.user.externalType || null,
        organization: res.user.organization || (res.user.userType === 'external' ? '' : 'Volvitech')
      };

      const newSession = {
        token: res.token,
        user: sessionUser,
        rememberMe,
        createdAt: Date.now(),
        expiresAt: rememberMe ? Date.now() + 30 * 24 * 60 * 60 * 1000 : null
      };

      persistSession(newSession, rememberMe);
      return { success: true, user: sessionUser };
    } catch (err) {
      return { success: false, error: err.message || 'Invalid email or password.' };
    }
  };

  // Sign up via server API endpoint (/api/auth/signup)
  const signup = async ({ fullName, email, password, role, avatar }) => {
    const cleanName = (fullName || '').trim();
    const cleanEmail = (email || '').trim().toLowerCase();

    if (!cleanName) {
      return { success: false, error: 'Please enter your full name.' };
    }
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    if (!password || password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }

    try {
      const res = await apiSignup({
        fullName: cleanName,
        email: cleanEmail,
        password,
        role,
        avatar
      });

      if (!res || !res.token || !res.user) {
        return { success: false, error: 'Failed to create user account.' };
      }

      const sessionUser = {
        id: String(res.user.id),
        fullName: res.user.fullName,
        email: res.user.email,
        role: res.user.role || 'Member',
        roles: Array.isArray(res.user.roles) ? res.user.roles : [res.user.role || 'Member'],
        permissions: Array.isArray(res.user.permissions) ? res.user.permissions : [],
        mustChangePassword: false,
        avatar: res.user.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(res.user.fullName)}&background=0070F3&color=fff`,
        isAdmin: false,
        userType: res.user.userType || 'internal',
        externalType: res.user.externalType || null,
        organization: res.user.organization || 'Volvitech'
      };

      const newSession = {
        token: res.token,
        user: sessionUser,
        rememberMe: true,
        createdAt: Date.now(),
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000
      };

      persistSession(newSession, true);
      return { success: true, user: sessionUser };
    } catch (err) {
      return { success: false, error: err.message || 'Account registration failed.' };
    }
  };

  // Reset password via server API endpoint (/api/auth/reset-password)
  const resetPassword = async (email, newPassword) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, error: 'Please enter your registered email address.' };
    }
    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters long.' };
    }

    try {
      await apiResetPassword(cleanEmail, newPassword);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message || 'Failed to reset password.' };
    }
  };

  // Change password for logged in user via server API endpoint (/api/auth/change-password)
  const changePassword = async (currentPassword, newPassword) => {
    if (!user) return { success: false, error: 'You must be signed in to change your password.' };
    if (!currentPassword) return { success: false, error: 'Please enter your current password.' };
    if (!newPassword || newPassword.length < 6) return { success: false, error: 'New password must be at least 6 characters.' };

    try {
      await apiChangePassword(currentPassword, newPassword);
      setUser(prev => prev ? { ...prev, mustChangePassword: false } : prev);
      try {
        let saved = localStorage.getItem(AUTH_STORAGE_KEY) || sessionStorage.getItem(AUTH_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.user) parsed.user.mustChangePassword = false;
          if (localStorage.getItem(AUTH_STORAGE_KEY)) {
            localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(parsed));
          } else {
            sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(parsed));
          }
        }
      } catch {}
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message || 'Failed to change password.' };
    }
  };

  // Logout
  const logout = useCallback(() => {
    setUser(null);
    setSession(null);
    localStorage.removeItem(AUTH_STORAGE_KEY);
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(LEGACY_USER_KEY);
  }, []);

  // Automatically handle expired tokens from API calls
  useEffect(() => {
    const handleAuthExpired = () => {
      logout();
    };
    window.addEventListener('auth:expired', handleAuthExpired);
    return () => window.removeEventListener('auth:expired', handleAuthExpired);
  }, [logout]);

  // Keep authenticated user state synchronized with employees directory
  useEffect(() => {
    if (user && employees && employees.length > 0) {
      const activeEmp = employees.find(e => String(e.id) === String(user.id) || e.email?.toLowerCase() === user.email?.toLowerCase());
      if (activeEmp) {
        const empIsAdmin = activeEmp.isAdmin !== undefined
          ? Boolean(activeEmp.isAdmin)
          : (activeEmp.role || '').toLowerCase() === 'admin';

        const empUserType = activeEmp.userType || 'internal';
        const empExternalType = activeEmp.externalType || null;
        const empOrg = activeEmp.organization || (empUserType === 'external' ? '' : 'Volvitech');

        if ((activeEmp.role && activeEmp.role !== user.role) ||
            (activeEmp.avatar && activeEmp.avatar !== user.avatar) ||
            (empIsAdmin !== Boolean(user.isAdmin)) ||
            (empUserType !== user.userType) ||
            (empExternalType !== user.externalType) ||
            (empOrg !== user.organization)) {
          setUser(prev => ({
            ...prev,
            role: activeEmp.role || prev.role,
            avatar: activeEmp.avatar || prev.avatar,
            isAdmin: empIsAdmin,
            userType: empUserType,
            externalType: empExternalType,
            organization: empOrg
          }));
        }
      }
    }
  }, [employees, user?.id, user?.email, user?.role, user?.avatar, user?.isAdmin, user?.userType, user?.externalType, user?.organization]);

  // Update profile avatar
  const updateAvatar = useCallback((newAvatar) => {
    if (!user) return { success: false, error: 'User not signed in.' };
    const cleanAvatar = (newAvatar || '').trim();
    if (!cleanAvatar) return { success: false, error: 'Avatar cannot be empty.' };

    const updatedUser = {
      ...user,
      avatar: cleanAvatar
    };

    setUser(updatedUser);

    // Update active storage session
    try {
      let saved = localStorage.getItem(AUTH_STORAGE_KEY) || sessionStorage.getItem(AUTH_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        parsed.user = updatedUser;
        if (localStorage.getItem(AUTH_STORAGE_KEY)) {
          localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(parsed));
        } else {
          sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(parsed));
        }
      }
      localStorage.setItem(LEGACY_USER_KEY, JSON.stringify(updatedUser));
    } catch {
      // Ignore serialization errors
    }

    // Update employee record across DataContext & Server API
    if (updateEmployee) {
      updateEmployee(user.id, { avatar: cleanAvatar });
    }

    return { success: true };
  }, [user, updateEmployee]);

  // Deterministic RBAC properties
  const roles = user?.roles || (user?.role ? [user.role] : []);
  const permissions = user?.permissions || [];
  const mustChangePassword = Boolean(user?.mustChangePassword);
  const primaryRole = getPrimaryRole(roles.length > 0 ? roles : (user?.role ? [user.role] : ['member']));

  const isAdmin = Boolean(
    user && (
      user.isAdmin === true ||
      (user.role || '').toLowerCase() === 'admin' ||
      roles.some(r => (typeof r === 'string' ? r : r.name || '').toLowerCase() === 'admin') ||
      permissions.includes('admin.manage')
    )
  );

  const hasPermission = useCallback((key) => {
    if (!key) return true;
    if (isAdmin) return true;
    if (permissions.includes('admin.manage')) return true;
    return permissions.includes(key);
  }, [isAdmin, permissions]);

  const canAction = useCallback((action) => {
    return canEvaluateAction(primaryRole, action, permissions);
  }, [primaryRole, permissions]);

  const isAccountant = Boolean(user && ((user.role || '').toLowerCase().trim() === 'accountant' || primaryRole === 'finance_manager'));
  const canManageFinance = Boolean(isAdmin || isAccountant || permissions.includes('finance.manage') || permissions.includes('finance.view'));
  const userRoleLower = (user?.role || '').toLowerCase().trim();
  const isProjectManager = Boolean(user && !isAdmin && (userRoleLower === 'project manager' || primaryRole === 'project_manager'));
  const isProjectLead = Boolean(
    user && (
      isAdmin ||
      userRoleLower.includes('lead') ||
      userRoleLower.includes('project manager') ||
      userRoleLower.includes('manager') ||
      primaryRole === 'project_manager'
    )
  );
  const canManageProjects = Boolean(isAdmin || isProjectManager || isProjectLead || permissions.includes('projects.manage'));
  const canEditCompletionDate = Boolean(isAdmin || isProjectLead || permissions.includes('projects.manage'));

  return (
    <AuthContext.Provider
      value={{
        user,
        primaryRole,
        roles,
        permissions,
        mustChangePassword,
        hasPermission,
        can: canAction,
        isAdmin,
        isAccountant,
        canManageFinance,
        isProjectManager,
        isProjectLead,
        canManageProjects,
        canEditCompletionDate,
        session,
        loading,
        login,
        signup,
        resetPassword,
        changePassword,
        updateAvatar,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};