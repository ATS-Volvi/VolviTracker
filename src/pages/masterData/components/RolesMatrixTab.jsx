import React, { useState, useEffect } from 'react';
import { useToast } from '../../../context/ToastContext';
import { useAuth } from '../../../context/AuthContext';
import { RolesMatrixSkeleton } from '../../../components/common/Skeleton';
import {
  apiGetRbacRoles,
  apiCreateRbacRole,
  apiUpdateRbacRole,
  apiDeleteRbacRole,
  apiGetRbacPermissions,
  apiUpdateRolePermissions
} from '../../../services/api';

export default function RolesMatrixTab() {
  const { addToast } = useToast();
  const { isAdmin, permissions: userPerms } = useAuth();
  const canManageRoles = Boolean(isAdmin || userPerms.includes('roles.manage') || userPerms.includes('admin.manage'));

  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingRoleId, setSavingRoleId] = useState(null);

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const [editRole, setEditRole] = useState(null);
  const [editRoleName, setEditRoleName] = useState('');
  const [editRoleDesc, setEditRoleDesc] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  const [deleteRoleConfirm, setDeleteRoleConfirm] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadRbacData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        apiGetRbacRoles(),
        apiGetRbacPermissions()
      ]);
      setRoles(rolesRes || []);
      setPermissions(permsRes || []);
    } catch (err) {
      console.error('Failed to load RBAC roles/permissions:', err);
      addToast('Failed to load roles and permissions matrix: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadRbacData();
  }, [loadRbacData]);

  // Group permissions by module
  const groupedPermissions = React.useMemo(() => {
    const map = {};
    permissions.forEach(p => {
      const mod = p.moduleName || p.moduleCode || 'System Core';
      if (!map[mod]) map[mod] = [];
      map[mod].push(p);
    });
    return map;
  }, [permissions]);

  // Handle permission toggle for a role
  const handleTogglePermission = async (role, permissionId) => {
    if (!canManageRoles) {
      addToast('Permission denied: You do not have roles.manage permissions', 'error');
      return;
    }

    const currentPermIds = (role.permissions || []).map(p => (typeof p === 'string' ? p : p.id));
    const hasPerm = currentPermIds.includes(permissionId);
    const updatedIds = hasPerm
      ? currentPermIds.filter(id => id !== permissionId)
      : [...currentPermIds, permissionId];

    // Optimistic UI update
    setRoles(prev => prev.map(r => {
      if (r.id !== role.id) return r;
      const newPerms = updatedIds.map(id => {
        const found = permissions.find(p => p.id === id);
        return found || { id };
      });
      return { ...r, permissions: newPerms };
    }));

    setSavingRoleId(role.id);
    try {
      await apiUpdateRolePermissions(role.id, updatedIds);
      addToast(`Updated permissions for ${role.name}`, 'success', 2000);
    } catch (err) {
      console.error('Failed to update role permissions:', err);
      addToast('Failed to save role permission change: ' + err.message, 'error');
      loadRbacData(); // Revert on error
    } finally {
      setSavingRoleId(null);
    }
  };

  // Create custom role
  const handleCreateRole = async (e) => {
    e.preventDefault();
    if (!newRoleName.trim()) {
      addToast('Please enter a role name', 'warning');
      return;
    }

    setIsCreating(true);
    try {
      const created = await apiCreateRbacRole({
        name: newRoleName.trim(),
        description: newRoleDesc.trim()
      });
      addToast(`Role "${created.name}" created successfully`, 'success');
      setCreateModalOpen(false);
      setNewRoleName('');
      setNewRoleDesc('');
      loadRbacData();
    } catch (err) {
      console.error('Failed to create role:', err);
      addToast('Failed to create role: ' + (err.message || 'Error'), 'error');
    } finally {
      setIsCreating(false);
    }
  };

  // Edit custom role
  const handleUpdateRole = async (e) => {
    e.preventDefault();
    if (!editRole || !editRoleName.trim()) return;

    setIsEditing(true);
    try {
      await apiUpdateRbacRole(editRole.id, {
        name: editRoleName.trim(),
        description: editRoleDesc.trim()
      });
      addToast('Role updated successfully', 'success');
      setEditRole(null);
      loadRbacData();
    } catch (err) {
      console.error('Failed to update role:', err);
      addToast('Failed to update role: ' + (err.message || 'Error'), 'error');
    } finally {
      setIsEditing(false);
    }
  };

  // Delete custom role
  const handleDeleteRole = async () => {
    if (!deleteRoleConfirm) return;
    setIsDeleting(true);
    try {
      await apiDeleteRbacRole(deleteRoleConfirm.id);
      addToast(`Role "${deleteRoleConfirm.name}" removed`, 'success');
      setDeleteRoleConfirm(null);
      loadRbacData();
    } catch (err) {
      console.error('Failed to delete role:', err);
      addToast('Failed to delete role: ' + (err.message || 'Error'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return <RolesMatrixSkeleton />;
  }

  const systemRolesCount = roles.filter(r => r.isSystem).length;
  const customRolesCount = roles.filter(r => !r.isSystem).length;

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
            <span className="material-symbols-outlined text-[22px]">shield_person</span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Total Roles</div>
            <div className="text-xl font-black text-gray-900 mt-0.5">{roles.length}</div>
            <div className="text-[10px] text-gray-400">{systemRolesCount} system • {customRolesCount} custom</div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
            <span className="material-symbols-outlined text-[22px]">vpn_key</span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Permissions</div>
            <div className="text-xl font-black text-gray-900 mt-0.5">{permissions.length}</div>
            <div className="text-[10px] text-gray-400">Dot-delimited action grants</div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <span className="material-symbols-outlined text-[22px]">widgets</span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Protected Modules</div>
            <div className="text-xl font-black text-gray-900 mt-0.5">{Object.keys(groupedPermissions).length}</div>
            <div className="text-[10px] text-gray-400">Security perimeter perimeters</div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
            <span className="material-symbols-outlined text-[22px]">verified_user</span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Enforcement Mode</div>
            <div className="text-sm font-black text-emerald-600 mt-0.5">Strict Fail-Closed</div>
            <div className="text-[10px] text-gray-400">30s TTL in-memory matrix cache</div>
          </div>
        </div>
      </div>

      {/* Main Matrix Card */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-gray-50/50">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-gray-900 flex items-center gap-2">
              <span className="material-symbols-outlined text-blue-600 text-[20px]">policy</span>
              Roles & Permissions Access Matrix
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Configure fine-grained module permissions per role in real time without code deployments.
            </p>
          </div>

          {canManageRoles && (
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
              <span>Create Custom Role</span>
            </button>
          )}
        </div>

        {/* Matrix Grid */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-gray-100/70 border-b border-gray-200 text-gray-700 uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4 font-bold sticky left-0 bg-gray-100/90 z-10 min-w-[260px]">
                  Permission / Capability
                </th>
                {roles.map(role => (
                  <th key={role.id} className="py-3 px-4 text-center min-w-[140px]">
                    <div className="flex flex-col items-center gap-1">
                      <span className="font-bold text-gray-900">{role.name}</span>
                      <div className="flex items-center gap-1">
                        {role.isSystem ? (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200 text-slate-700">
                            SYSTEM
                          </span>
                        ) : (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-purple-100 text-purple-700">
                            CUSTOM
                          </span>
                        )}
                        {!role.isSystem && canManageRoles && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditRole(role);
                              setEditRoleName(role.name);
                              setEditRoleDesc(role.description || '');
                            }}
                            className="text-gray-400 hover:text-blue-600 ml-1"
                            title="Edit role details"
                          >
                            <span className="material-symbols-outlined text-[13px]">edit</span>
                          </button>
                        )}
                        {!role.isSystem && canManageRoles && (
                          <button
                            type="button"
                            onClick={() => setDeleteRoleConfirm(role)}
                            className="text-gray-400 hover:text-red-600"
                            title="Delete custom role"
                          >
                            <span className="material-symbols-outlined text-[13px]">delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {Object.entries(groupedPermissions).map(([moduleName, modulePerms]) => (
                <React.Fragment key={moduleName}>
                  {/* Module Section Header */}
                  <tr className="bg-gray-50/70 font-bold text-gray-800 text-[11px]">
                    <td colSpan={roles.length + 1} className="py-2 px-4 uppercase tracking-wider text-blue-700">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[15px]">folder_open</span>
                        <span>{moduleName} Module</span>
                        <span className="text-gray-400 font-normal">({modulePerms.length} permissions)</span>
                      </div>
                    </td>
                  </tr>

                  {/* Individual Permission Rows */}
                  {modulePerms.map(perm => {
                    const permKey = `${perm.action}.${perm.subject}`;
                    return (
                      <tr key={perm.id} className="hover:bg-blue-50/30 transition-colors">
                        <td className="py-2.5 px-4 sticky left-0 bg-white group-hover:bg-blue-50/30 z-10 border-r border-gray-100">
                          <div className="font-semibold text-gray-900 flex items-center gap-1.5 font-mono text-[11px]">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                            {permKey}
                          </div>
                          {perm.description && (
                            <div className="text-[10px] text-gray-500 mt-0.5 truncate max-w-xs" title={perm.description}>
                              {perm.description}
                            </div>
                          )}
                        </td>

                        {roles.map(role => {
                          const rolePermIds = (role.permissions || []).map(p => (typeof p === 'string' ? p : p.id));
                          const isAssigned = rolePermIds.includes(perm.id) || (role.name.toLowerCase() === 'admin');
                          const isAdminRole = role.name.toLowerCase() === 'admin';

                          return (
                            <td key={role.id} className="py-2.5 px-4 text-center">
                              <label className="inline-flex items-center justify-center cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={isAdminRole || !canManageRoles || savingRoleId === role.id}
                                  checked={isAssigned}
                                  onChange={() => handleTogglePermission(role, perm.id)}
                                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
                                />
                              </label>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Custom Role Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 max-w-md w-full p-6 text-left">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span className="material-symbols-outlined text-blue-600 text-[20px]">add_moderator</span>
                Create New Role
              </h4>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 text-[18px] material-symbols-outlined"
              >
                close
              </button>
            </div>

            <form onSubmit={handleCreateRole} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Role Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Compliance Auditor"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  placeholder="Describe the operational purpose and scope of this role..."
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs transition disabled:opacity-50"
                >
                  {isCreating ? 'Creating Role...' : 'Create Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Role Modal */}
      {editRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 max-w-md w-full p-6 text-left">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span className="material-symbols-outlined text-blue-600 text-[20px]">edit</span>
                Edit Role
              </h4>
              <button
                type="button"
                onClick={() => setEditRole(null)}
                className="text-gray-400 hover:text-gray-600 text-[18px] material-symbols-outlined"
              >
                close
              </button>
            </div>

            <form onSubmit={handleUpdateRole} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Role Name</label>
                <input
                  type="text"
                  required
                  value={editRoleName}
                  onChange={(e) => setEditRoleName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editRoleDesc}
                  onChange={(e) => setEditRoleDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditRole(null)}
                  className="px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isEditing}
                  className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs transition disabled:opacity-50"
                >
                  {isEditing ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Role Confirm Dialog */}
      {deleteRoleConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 max-w-sm w-full p-6 text-left">
            <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center mb-3">
              <span className="material-symbols-outlined text-[22px]">warning</span>
            </div>
            <h4 className="text-sm font-bold text-gray-900">Delete Role "{deleteRoleConfirm.name}"?</h4>
            <p className="text-xs text-gray-500 mt-1">
              Users currently assigned this role will lose any permissions granted solely through it. This action cannot be undone.
            </p>

            <div className="flex items-center justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setDeleteRoleConfirm(null)}
                className="px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteRole}
                className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-xl shadow-xs transition disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
