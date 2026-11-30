import { describe, it, expect } from 'vitest';
import {
  canAccessRoute,
  can,
  defaultRouteFor,
  getPrimaryRole,
  ROLE_ORDER
} from './permissions.js';

describe('Frontend Permission Engine (permissions.js)', () => {
  describe('getPrimaryRole', () => {
    it('selects highest privilege role based on deterministic priority', () => {
      expect(getPrimaryRole(['Member', 'Admin'])).toBe('admin');
      expect(getPrimaryRole(['Viewer', 'Project Manager'])).toBe('project_manager');
      expect(getPrimaryRole(['Member', 'Finance Manager'])).toBe('finance_manager');
      expect(getPrimaryRole(['Viewer', 'Member'])).toBe('member');
      expect(getPrimaryRole([])).toBe('member');
    });

    it('handles object roles format { name: "Admin" }', () => {
      expect(getPrimaryRole([{ name: 'Member' }, { name: 'Admin' }])).toBe('admin');
    });

    it('preserves deterministic precedence order', () => {
      expect(ROLE_ORDER[0]).toBe('admin');
      expect(ROLE_ORDER[ROLE_ORDER.length - 1]).toBe('viewer');
    });
  });

  describe('defaultRouteFor', () => {
    it('returns role-specific landing paths', () => {
      expect(defaultRouteFor('admin')).toBe('/projects');
      expect(defaultRouteFor('project_manager')).toBe('/projects');
      expect(defaultRouteFor('finance_manager')).toBe('/finance/client-invoices');
      expect(defaultRouteFor('member')).toBe('/projects');
      expect(defaultRouteFor('viewer')).toBe('/projects');
    });
  });

  describe('canAccessRoute', () => {
    it('allows Admin to access any route', () => {
      expect(canAccessRoute('admin', '/projects')).toBe(true);
      expect(canAccessRoute('admin', '/finance/client-invoices')).toBe(true);
      expect(canAccessRoute('admin', '/admin/roles')).toBe(true);
      expect(canAccessRoute('admin', '/settings')).toBe(true);
    });

    it('allows users with admin.manage permission to bypass perimeter', () => {
      expect(canAccessRoute('member', '/admin/roles', ['admin.manage'])).toBe(true);
    });

    it('enforces role perimeter for Project Manager', () => {
      expect(canAccessRoute('project_manager', '/projects')).toBe(true);
      expect(canAccessRoute('project_manager', '/projects/123/edit')).toBe(true);
      expect(canAccessRoute('project_manager', '/tasks')).toBe(true);
      // Disallowed:
      expect(canAccessRoute('project_manager', '/finance/client-invoices')).toBe(false);
      expect(canAccessRoute('project_manager', '/admin/roles')).toBe(false);
    });

    it('enforces role perimeter for Finance Manager', () => {
      expect(canAccessRoute('finance_manager', '/finance/client-invoices')).toBe(true);
      expect(canAccessRoute('finance_manager', '/finance/supplier-invoices')).toBe(true);
      expect(canAccessRoute('finance_manager', '/master-data/clients')).toBe(true);
      // Disallowed:
      expect(canAccessRoute('finance_manager', '/projects/new')).toBe(false);
      expect(canAccessRoute('finance_manager', '/admin/roles')).toBe(false);
    });

    it('protects strict admin routes from non-admins', () => {
      expect(canAccessRoute('member', '/admin/roles')).toBe(false);
      expect(canAccessRoute('project_manager', '/admin/users')).toBe(false);
      expect(canAccessRoute('finance_manager', '/master-data/roles')).toBe(false);
    });

    it('enforces longest-prefix matching for granular route permissions', () => {
      // /projects/new requires projects.manage
      // A member with only ['projects.view'] should be denied /projects/new
      expect(canAccessRoute('member', '/projects/new', ['projects.view'])).toBe(false);
      // But allowed with ['projects.manage']
      expect(canAccessRoute('member', '/projects/new', ['projects.manage'])).toBe(true);
    });
  });

  describe('can (Action checks)', () => {
    it('allows admin all actions', () => {
      expect(can('admin', 'projects.delete')).toBe(true);
      expect(can('admin', 'roles.manage')).toBe(true);
    });

    it('evaluates direct permission match', () => {
      expect(can('member', 'custom.permission', ['custom.permission'])).toBe(true);
    });

    it('evaluates mapped permissions', () => {
      expect(can('member', 'projects.create', ['projects.manage'])).toBe(true);
      expect(can('member', 'projects.create', ['projects.view'])).toBe(false);
    });

    it('falls back to static role matrix when permissions list is empty', () => {
      expect(can('project_manager', 'projects.create', [])).toBe(true);
      expect(can('member', 'projects.create', [])).toBe(false);
    });
  });
});
