/**
 * Centralized Role-Based Access Control (RBAC) Permission Engine
 * Defense-in-depth authorization for routes, actions, and UI components.
 */

export const ROLE_ORDER = [
  'admin',
  'super_admin',
  'project_manager',
  'finance_manager',
  'member',
  'viewer'
];

export const ADMIN_ONLY_ROUTES = [
  '/admin',
  '/admin/*',
  '/settings',
  '/master-data/roles'
];

export const ROUTE_ACCESS = {
  admin: ['*'],
  super_admin: ['*'],
  project_manager: [
    '/',
    '/dashboard',
    '/projects',
    '/projects/*',
    '/tasks',
    '/tasks/*',
    '/employee/*',
    '/documents',
    '/documents/*'
  ],
  finance_manager: [
    '/',
    '/dashboard',
    '/finance',
    '/finance/*',
    '/sales',
    '/sales/*',
    '/purchases',
    '/purchases/*',
    '/master-data',
    '/master-data/*',
    '/employee/*'
  ],
  member: [
    '/',
    '/dashboard',
    '/projects',
    '/projects/*',
    '/tasks',
    '/tasks/*',
    '/employee/*'
  ],
  viewer: [
    '/',
    '/dashboard',
    '/projects',
    '/tasks',
    '/employee/*'
  ]
};

export const ROUTE_PERMISSION_MAP = {
  '/admin/roles': ['roles.manage', 'admin.manage'],
  '/admin/users': ['users.manage', 'admin.manage'],
  '/admin': ['admin.manage'],
  '/master-data/roles': ['roles.manage', 'admin.manage'],
  '/master-data/users': ['users.view', 'users.manage', 'admin.manage'],
  '/master-data/user-management': ['users.view', 'users.manage', 'admin.manage'],
  '/master-data/employees': ['users.view', 'users.manage', 'admin.manage'],
  '/master-data': ['master_data.view', 'master_data.manage'],
  '/finance/client-invoices': ['finance.view', 'finance.manage'],
  '/finance/invoices': ['finance.view', 'finance.manage'],
  '/finance/receipts': ['finance.view', 'finance.manage'],
  '/finance/ar-ageing': ['finance.view', 'finance.manage'],
  '/finance/client-statements': ['finance.view', 'finance.manage'],
  '/finance/supplier-invoices': ['finance.view', 'finance.manage'],
  '/finance/payments': ['finance.view', 'finance.manage'],
  '/finance/ap-ageing': ['finance.view', 'finance.manage'],
  '/finance/supplier-statements': ['finance.view', 'finance.manage'],
  '/finance/supplier-pos': ['finance.view', 'finance.manage'],
  '/finance/supplier': ['finance.view', 'finance.manage'],
  '/finance/client-pos': ['finance.view', 'finance.manage'],
  '/finance/client': ['finance.view', 'finance.manage'],
  '/finance': ['finance.view', 'finance.manage'],
  '/sales': ['finance.view', 'finance.manage'],
  '/purchases': ['finance.view', 'finance.manage'],
  '/projects/new': ['projects.manage'],
  '/projects/:id/edit': ['projects.manage'],
  '/projects': ['projects.view', 'projects.manage'],
  '/tasks': ['projects.view', 'projects.manage']
};

export const ACTIONS = {
  admin: ['*'],
  super_admin: ['*'],
  project_manager: [
    'projects.create', 'projects.edit', 'projects.view', 'projects.delete',
    'tasks.create', 'tasks.edit', 'tasks.view', 'tasks.delete',
    'plans.edit', 'gates.approve'
  ],
  finance_manager: [
    'finance.view', 'finance.manage', 'invoices.create', 'invoices.edit',
    'receipts.record', 'payments.record', 'payments.approve',
    'master_data.view', 'master_data.edit'
  ],
  member: [
    'projects.view', 'tasks.view', 'tasks.edit'
  ],
  viewer: [
    'projects.view', 'tasks.view'
  ]
};

export const ACTION_PERMISSION_MAP = {
  'projects.create': ['projects.manage'],
  'projects.edit': ['projects.manage'],
  'projects.delete': ['projects.manage'],
  'projects.view': ['projects.view', 'projects.manage'],
  'tasks.create': ['projects.manage'],
  'tasks.edit': ['projects.manage'],
  'tasks.delete': ['projects.manage'],
  'finance.manage': ['finance.manage'],
  'finance.view': ['finance.view', 'finance.manage'],
  'users.manage': ['users.manage'],
  'users.view': ['users.view', 'users.manage'],
  'roles.manage': ['roles.manage'],
  'roles.view': ['roles.view', 'roles.manage'],
  'admin.manage': ['admin.manage']
};

/**
 * Derives the single primaryRole from an array of roles using deterministic priority
 */
export function getPrimaryRole(roles = []) {
  if (!roles || !Array.isArray(roles) || roles.length === 0) return 'member';
  const normalized = roles.map(r => {
    const raw = typeof r === 'string' ? r : r.name || '';
    return raw.toLowerCase().trim().replace(/[\s-]+/g, '_');
  });

  for (const roleKey of ROLE_ORDER) {
    if (normalized.includes(roleKey)) {
      return roleKey;
    }
  }
  return normalized[0] || 'member';
}

/**
 * Returns role-specific landing page for login or unauthorized redirect
 */
export function defaultRouteFor(role) {
  const r = (role || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  switch (r) {
    case 'admin':
    case 'super_admin':
      return '/projects';
    case 'project_manager':
      return '/projects';
    case 'finance_manager':
      return '/finance/client-invoices';
    case 'member':
    case 'viewer':
    default:
      return '/projects';
  }
}

/**
 * Matches a URL path against a pattern (supports exact, wildcard /*, and param :id)
 */
function matchPathPattern(path, pattern) {
  if (pattern === '*') return true;
  if (path === pattern) return true;

  if (pattern.endsWith('/*')) {
    const base = pattern.slice(0, -2);
    return path === base || path.startsWith(base + '/');
  }

  // Parameterized pattern check, e.g. /projects/:id/edit
  if (pattern.includes(':')) {
    const patternParts = pattern.split('/');
    const pathParts = path.split('/');
    if (patternParts.length !== pathParts.length) return false;
    return patternParts.every((part, idx) => {
      if (part.startsWith(':')) return true;
      return part === pathParts[idx];
    });
  }

  return path.startsWith(pattern + '/');
}

/**
 * 3-Layer Fail-Closed Route Authorization Check
 * 1. Admin Bypass
 * 2. Role Perimeter (ROUTE_ACCESS)
 * 3. Strict Admin Routes (ADMIN_ONLY_ROUTES)
 * 4. Granular Longest-Prefix Route Permissions (ROUTE_PERMISSION_MAP)
 */
export function canAccessRoute(role, path, userPermissions = []) {
  if (!path) return false;
  const cleanPath = path.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  const normalizedRole = (role || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  const perms = Array.isArray(userPermissions) ? userPermissions : [];

  // 1. Admin Bypass
  if (
    normalizedRole === 'admin' ||
    normalizedRole === 'super_admin' ||
    perms.includes('admin.manage')
  ) {
    return true;
  }

  // 2. Strict Admin Routes
  const isAdminOnly = ADMIN_ONLY_ROUTES.some(pattern => matchPathPattern(cleanPath, pattern));
  if (isAdminOnly && !perms.includes('admin.manage')) {
    return false;
  }

  // 3. Role Perimeter (ROUTE_ACCESS)
  const allowedPrefixes = ROUTE_ACCESS[normalizedRole];
  if (!allowedPrefixes) {
    return false;
  }

  const inPerimeter = allowedPrefixes.some(pattern => matchPathPattern(cleanPath, pattern));
  if (!inPerimeter) {
    return false;
  }

  // 4. Granular Route Permissions (Longest matching pattern)
  // Find all patterns in ROUTE_PERMISSION_MAP that match cleanPath
  const matchingPatterns = Object.keys(ROUTE_PERMISSION_MAP)
    .filter(pattern => matchPathPattern(cleanPath, pattern))
    .sort((a, b) => b.length - a.length); // Longest first

  if (matchingPatterns.length > 0 && perms.length > 0) {
    const mostSpecificPattern = matchingPatterns[0];
    const requiredPermissions = ROUTE_PERMISSION_MAP[mostSpecificPattern];
    if (requiredPermissions && requiredPermissions.length > 0) {
      const hasPermission = requiredPermissions.some(p => perms.includes(p));
      if (!hasPermission) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Action-level authorization for buttons, tabs, and action controls
 */
export function can(role, action, userPermissions = []) {
  if (!action) return false;
  const normalizedRole = (role || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  const perms = Array.isArray(userPermissions) ? userPermissions : [];

  // Admin Bypass
  if (
    normalizedRole === 'admin' ||
    normalizedRole === 'super_admin' ||
    perms.includes('admin.manage')
  ) {
    return true;
  }

  // Direct permission match
  if (perms.includes(action)) {
    return true;
  }

  // Granular action-permission mapping check
  const mappedPerms = ACTION_PERMISSION_MAP[action];
  if (mappedPerms && mappedPerms.some(p => perms.includes(p))) {
    return true;
  }

  // Fallback to static role-actions matrix
  const roleActions = ACTIONS[normalizedRole] || [];
  if (roleActions.includes('*') || roleActions.includes(action)) {
    return true;
  }

  return false;
}
