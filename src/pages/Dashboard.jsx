import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { loadFinanceData, fetchFinanceData, subscribeFinanceData } from '../services/financeApi';
import ProjectsTable from '../components/projects/ProjectsTable';
import MeetingCalendar from '../components/meetings/MeetingCalendar';
import MeetingList from '../components/meetings/MeetingList';
import EditEmployeeModal from '../components/employees/EditEmployeeModal';
import StatusPieChart from '../components/widgets/StatusPieChart';
import Avatar from '../components/widgets/Avatar';
import { exportToCsv, exportToJson } from '../utils/export';

export const Dashboard = () => {
  const { user, isAdmin, isProjectManager } = useAuth();
  const {
    projects: rawProjects,
    tasks: rawTasks,
    meetings: rawMeetings,
    employees: rawEmployees,
    getEmployee,
    updateEmployee
  } = useData();

  const allProjects = Array.isArray(rawProjects) ? rawProjects : [];
  const allTasks = Array.isArray(rawTasks) ? rawTasks : [];
  const allMeetings = Array.isArray(rawMeetings) ? rawMeetings : [];
  const allEmployees = Array.isArray(rawEmployees) ? rawEmployees : [];
  const { addToast } = useToast();

  // Base projects accessible to this user:
  // - Admin has access to all projects
  // - Project Manager only has access to the projects they create
  // - Regular employees see assigned projects
  const baseProjects = isAdmin
    ? allProjects
    : (isProjectManager
      ? allProjects.filter(p => String(p.projectManagerId || p.createdBy || '') === String(user?.id) || (Array.isArray(p.assigneeIds) && p.assigneeIds.some(aid => String(aid) === String(user?.id))))
      : allProjects.filter(p => (Array.isArray(p.assigneeIds) && p.assigneeIds.some(aid => String(aid) === String(user?.id))) || String(p.assigneeId) === String(user?.id)));

  // Subsequent tasks which come under those accessible projects (exclude orphaned tasks whose project was deleted)
  const accessibleProjectIds = new Set(baseProjects.map(p => String(p.id)));
  const baseTasks = isAdmin
    ? allTasks.filter(t => !t.projectId || accessibleProjectIds.has(String(t.projectId)))
    : (isProjectManager
      ? allTasks.filter(t => accessibleProjectIds.has(String(t.projectId)))
      : allTasks.filter(t => (!t.projectId || accessibleProjectIds.has(String(t.projectId))) && ((Array.isArray(t.assigneeIds) && t.assigneeIds.some(aid => String(aid) === String(user?.id))) || String(t.assigneeId) === String(user?.id))));

  const [searchParams, setSearchParams] = useSearchParams();
  const currentTabParam = searchParams.get('tab');
  const activeTab = currentTabParam === 'personal' || currentTabParam === 'my' ? 'personal' : 'planner';

  const handleTabChange = (tabName) => {
    if (tabName === 'personal') {
      setSearchParams({ tab: 'personal' });
    } else {
      setSearchParams({});
    }
  };

  const [exportType, setExportType] = useState(null);
  const [quickFilter, setQuickFilter] = useState('all');
  const [financeData, setFinanceData] = useState(() => loadFinanceData());

  useEffect(() => {
    fetchFinanceData().then(setFinanceData).catch(() => {});
    return subscribeFinanceData((updated) => setFinanceData(updated));
  }, []);

  // Admin's / Project Manager's own employee record & custom properties
  const currentEmp = getEmployee(user?.id) || user;
  const [props, setProps] = useState([]);
  const [comment, setComment] = useState('');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  useEffect(() => {
    if (currentEmp && Array.isArray(currentEmp.properties)) {
      setProps(currentEmp.properties);
    } else {
      setProps([]);
    }
  }, [currentEmp?.properties]);

  const handleAddProperty = () => {
    const v = window.prompt('Add a property (e.g. Department: Engineering, Location: New York)');
    if (v && v.trim()) {
      const cleanVal = v.trim();
      const currentProps = Array.isArray(currentEmp?.properties) ? currentEmp.properties : props;
      const nextProps = [...currentProps, cleanVal];
      setProps(nextProps);
      if (updateEmployee && user?.id) {
        updateEmployee(user.id, { properties: nextProps });
      }
      addToast(`Added property: "${cleanVal}"`, 'success', 2000);
    }
  };

  const handleRemoveProperty = (idxToRemove) => {
    const currentProps = Array.isArray(currentEmp?.properties) ? currentEmp.properties : props;
    const nextProps = currentProps.filter((_, i) => i !== idxToRemove);
    setProps(nextProps);
    if (updateEmployee && user?.id) {
      updateEmployee(user.id, { properties: nextProps });
    }
    addToast('Property removed', 'info', 2000);
  };

  const handleSaveProperties = (updates) => {
    if (updateEmployee && user?.id) {
      updateEmployee(user.id, updates);
    }
  };

  // Filter personal items assigned to the current user (within their accessible scope)
  const myProjects = baseProjects.filter(p => {
    const isProjectAssignee =
      (Array.isArray(p.assigneeIds) && p.assigneeIds.some(aid => String(aid) === String(user?.id))) ||
      String(p.assigneeId) === String(user?.id);
    const hasAssignedTask = baseTasks.some(
      t => String(t.projectId) === String(p.id) &&
      ((Array.isArray(t.assigneeIds) && t.assigneeIds.some(aid => String(aid) === String(user?.id))) || String(t.assigneeId) === String(user?.id))
    );
    return isProjectAssignee || hasAssignedTask;
  });

  const myTasks = baseTasks.filter(t => {
    const isDirectlyAssigned = (Array.isArray(t.assigneeIds) && t.assigneeIds.some(aid => String(aid) === String(user?.id))) ||
      String(t.assigneeId) === String(user?.id);
    if (isDirectlyAssigned) return true;

    // Include unassigned tasks in user's assigned projects
    const isUnassigned = (!t.assigneeId || t.assigneeId === '') && (!Array.isArray(t.assigneeIds) || t.assigneeIds.length === 0);
    const isInMyProject = myProjects.some(p => String(p.id) === String(t.projectId));
    return isUnassigned && isInMyProject;
  });

  const myMeetings = allMeetings.filter(m => {
    if (Array.isArray(m.attendeeIds)) return m.attendeeIds.some(aid => String(aid) === String(user?.id));
    return String(m.attendeeId) === String(user?.id);
  });

  // Filter projects by quick filter pill
  let filteredProjects = baseProjects;
  if (quickFilter === 'active') {
    filteredProjects = baseProjects.filter(p => p.status === 'In progress');
  } else if (quickFilter === 'done') {
    filteredProjects = baseProjects.filter(p => p.status === 'Done');
  } else if (quickFilter === 'mine') {
    filteredProjects = myProjects;
  }

  // Workspace Stats (scoped to user's authorized projects & tasks)
  const completedProjectsCount = baseProjects.filter(p => p.status === 'Done').length;
  const inProgressProjectsCount = baseProjects.filter(p => p.status === 'In progress').length;
  const projectCompletionRate = baseProjects.length > 0
    ? Math.round((completedProjectsCount / baseProjects.length) * 100)
    : 0;

  const delayedProjectsCount = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return baseProjects.filter((p) => {
      if (String(p.status || '').toLowerCase() === 'done') return false;
      if (p.endDate) {
        const endD = new Date(p.endDate);
        if (!Number.isNaN(endD.getTime())) {
          endD.setHours(0, 0, 0, 0);
          if (endD < todayStart) return true;
        }
      }
      return baseTasks.some((t) => {
        if (String(t.projectId) !== String(p.id)) return false;
        if (String(t.status || '').toLowerCase() === 'done') return false;
        if (!t.dueDate) return false;
        const dueD = new Date(t.dueDate);
        if (Number.isNaN(dueD.getTime())) return false;
        dueD.setHours(0, 0, 0, 0);
        return dueD < todayStart;
      });
    }).length;
  }, [baseProjects, baseTasks]);

  const activeProjectValueUsd = useMemo(() => {
    const activeProjectNames = new Set(
      baseProjects
        .filter((p) => String(p.status || '').toLowerCase() !== 'done')
        .map((p) => String(p.name || '').trim().toLowerCase())
        .filter(Boolean)
    );
    const clientPos = (financeData?.clientPos || []).filter(
      (po) => po.status !== 'Void' && !po.isVoid && String(po.status || '').toLowerCase() !== 'closed'
    );
    const matchedPos = clientPos.filter((po) => {
      const poProj = String(po.projectName || po.project || '').trim().toLowerCase();
      return !poProj || activeProjectNames.size === 0 || activeProjectNames.has(poProj);
    });
    const source = matchedPos.length > 0 ? matchedPos : clientPos;
    return source.reduce((sum, po) => sum + (Number(po.totalValueUsd) || 0), 0);
  }, [baseProjects, financeData]);

  const completedTasksCount = baseTasks.filter(t => t.status === 'Done').length;
  const inProgressTasksCount = baseTasks.filter(t => t.status === 'In progress').length;
  const notStartedTasksCount = baseTasks.filter(t => t.status === 'Not started').length;
  const taskCompletionRate = baseTasks.length > 0
    ? Math.round((completedTasksCount / baseTasks.length) * 100)
    : 0;

  // Personal Stats
  const myCompletedProjectsCount = myProjects.filter(p => p.status === 'Done').length;
  const myInProgressProjectsCount = myProjects.filter(p => p.status === 'In progress').length;
  const myCompletedTasksCount = myTasks.filter(t => t.status === 'Done').length;
  const myInProgressTasksCount = myTasks.filter(t => t.status === 'In progress').length;
  const myTaskCompletionRate = myTasks.length > 0
    ? Math.round((myCompletedTasksCount / myTasks.length) * 100)
    : 0;

  const now = new Date();
  const isSameDay = (dateStr, targetDate) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return (
      d.getFullYear() === targetDate.getFullYear() &&
      d.getMonth() === targetDate.getMonth() &&
      d.getDate() === targetDate.getDate()
    );
  };

  // Filter meetings occurring today
  const todayMeetings = allMeetings
    .filter(m => isSameDay(m.dateTime, now))
    .sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime));

  const upcomingTodayMeeting = todayMeetings.find(m => new Date(m.dateTime) >= now) || todayMeetings[0];
  const nextFutureMeeting = allMeetings
    .filter(m => new Date(m.dateTime) >= now)
    .sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime))[0];

  const nextMeeting = upcomingTodayMeeting || nextFutureMeeting || null;
  const isMeetingToday = nextMeeting ? isSameDay(nextMeeting.dateTime, now) : false;

  const handleExport = (type) => {
    const targetProjects = activeTab === 'personal' ? myProjects : filteredProjects;
    const targetTasks = activeTab === 'personal' ? myTasks : allTasks;
    const targetMeetings = activeTab === 'personal' ? myMeetings : allMeetings;
    const targetEmployees = activeTab === 'personal' ? [currentEmp] : allEmployees;

    const data = [
      ...targetProjects,
      ...targetTasks,
      ...targetMeetings,
      ...targetEmployees
    ].map(item => ({ ...item, type: item.constructor?.name || 'Item' }));
    if (type === 'csv') {
      exportToCsv(data, `projects-export-${Date.now()}.csv`);
      addToast('Exported CSV file successfully!', 'success');
    } else {
      exportToJson(data);
      addToast('Exported JSON file successfully!', 'success');
    }
    setExportType(null);
  };

  return (
    <div className="w-full min-h-screen bg-[#FBFBFC] px-3 sm:px-4 py-6 space-y-6">
      {/* Top Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-[#111827] tracking-tight">
            Projects
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            {isProjectManager ? 'Project Manager workspace • Projects and tasks created by you' : 'Live enterprise workspace, project planner & personal management'}
          </p>
        </div>

        {/* Tab & Action Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Combined Page View Switcher */}
          <div className="flex items-center bg-gray-100 p-1 rounded-xl border border-gray-200/80 shadow-2xs">
            <button
              type="button"
              onClick={() => handleTabChange('planner')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'planner'
                  ? 'bg-white text-gray-900 shadow-xs'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <svg className="w-3.5 h-3.5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              <span>{isProjectManager ? 'Managed Projects' : 'All Projects (Planner)'}</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-blue-50 text-blue-700 font-bold">
                {baseProjects.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('personal')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'personal'
                  ? 'bg-white text-gray-900 shadow-xs'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <svg className="w-3.5 h-3.5 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <span>My Projects (Personal)</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-purple-50 text-purple-700 font-bold">
                {myProjects.length}
              </span>
            </button>
          </div>

          {/* Quick filter pills (when in planner view) */}
          {activeTab === 'planner' && (
            <div className="hidden md:flex items-center bg-gray-100 p-0.5 rounded-lg text-xs font-semibold text-gray-600">
              <button
                onClick={() => { setQuickFilter('all'); addToast('Viewing all projects', 'info'); }}
                className={`px-3 py-1.5 rounded-md transition ${quickFilter === 'all' ? 'bg-white text-gray-900 shadow-xs' : 'hover:text-gray-900'}`}
              >
                All ({baseProjects.length})
              </button>
              <button
                onClick={() => { setQuickFilter('active'); addToast('Filtered: Active in progress', 'info'); }}
                className={`px-3 py-1.5 rounded-md transition ${quickFilter === 'active' ? 'bg-white text-sky-600 shadow-xs' : 'hover:text-gray-900'}`}
              >
                Active ({inProgressProjectsCount})
              </button>
              <button
                onClick={() => { setQuickFilter('done'); addToast('Filtered: Completed projects', 'info'); }}
                className={`px-3 py-1.5 rounded-md transition ${quickFilter === 'done' ? 'bg-white text-emerald-600 shadow-xs' : 'hover:text-gray-900'}`}
              >
                Completed ({completedProjectsCount})
              </button>
              <button
                onClick={() => { setQuickFilter('mine'); addToast('Filtered: Assigned to me', 'info'); }}
                className={`px-3 py-1.5 rounded-md transition ${quickFilter === 'mine' ? 'bg-white text-purple-700 shadow-xs font-bold' : 'hover:text-gray-900'}`}
              >
                Assigned to Me ({myProjects.length})
              </button>
            </div>
          )}

          {/* Export Dropdown */}
          <div className="relative">
            <button
              className="px-3.5 py-1.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 shadow-xs active:scale-95"
              onClick={() => setExportType(exportType === 'menu' ? null : 'menu')}
            >
              <span>Export</span>
              <svg className="w-3.5 h-3.5 text-gray-500" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>
            {exportType === 'menu' && (
              <div className="absolute right-0 mt-1.5 w-36 bg-white border border-gray-200 rounded-xl shadow-xl z-20 text-xs py-1 animate-slide-up">
                <button
                  className="w-full px-3 py-2 text-left text-gray-700 hover:bg-gray-50 flex items-center gap-2 font-medium"
                  onClick={() => handleExport('csv')}
                >
                  <span>📊</span> Export CSV
                </button>
                <button
                  className="w-full px-3 py-2 text-left text-gray-700 hover:bg-gray-50 flex items-center gap-2 font-medium"
                  onClick={() => handleExport('json')}
                >
                  <span>📦</span> Export JSON
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: ALL PROJECTS & PLANNER OVERVIEW                                     */}
      {/* ========================================================================= */}
      {activeTab === 'planner' && (
        <div className="space-y-6 animate-fade-in">
          {/* 5 Portfolio KPI Cards (Single Row) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 w-full">
            {/* 1. Total Projects */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-2">
              <span className="material-symbols-outlined text-[20px] text-slate-500">folder_open</span>
              <div>
                <div className="text-xs font-semibold text-gray-500">Total Projects</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight mt-1 tabular-nums">
                  {baseProjects.length}
                </div>
              </div>
              <div className="text-xs text-gray-500">Overall portfolio</div>
            </div>

            {/* 2. Active Projects */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-2">
              <span className="material-symbols-outlined text-[20px] text-blue-600">monitoring</span>
              <div>
                <div className="text-xs font-semibold text-gray-500">Active Projects</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-blue-600 tracking-tight mt-1 tabular-nums">
                  {inProgressProjectsCount}
                </div>
              </div>
              <div className="text-xs text-gray-500">Currently in progress</div>
            </div>

            {/* 3. Completed Projects */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-2">
              <span className="material-symbols-outlined text-[20px] text-emerald-600">check_circle</span>
              <div>
                <div className="text-xs font-semibold text-gray-500">Completed Projects</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 tracking-tight mt-1 tabular-nums">
                  {completedProjectsCount}
                </div>
              </div>
              <div className="text-xs text-gray-500">{projectCompletionRate}% completion rate</div>
            </div>

            {/* 4. Delayed / At Risk */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-2">
              <span className="material-symbols-outlined text-[20px] text-rose-600">warning</span>
              <div>
                <div className="text-xs font-semibold text-gray-500">Delayed / At Risk</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-rose-600 tracking-tight mt-1 tabular-nums">
                  {delayedProjectsCount}
                </div>
              </div>
              <div className="text-xs text-gray-500">Requires attention</div>
            </div>

            {/* 5. Active Project Value */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-2">
              <span className="material-symbols-outlined text-[20px] text-slate-500">account_balance_wallet</span>
              <div>
                <div className="text-xs font-semibold text-gray-500">Active Project Value</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight mt-1 tabular-nums truncate">
                  ${Math.round(activeProjectValueUsd).toLocaleString('en-US')}
                </div>
              </div>
              <div className="text-xs text-gray-500">Total confirmed contract value of active projects</div>
            </div>
          </div>

          {/* Primary Projects Section */}
          <section className="w-full">
            <ProjectsTable projects={filteredProjects} title={isProjectManager ? 'Managed Projects' : 'Projects'} />
          </section>

          {/* Secondary Dashboard Modules (Meetings) */}
          <div className="pt-6 border-t border-gray-200/70 space-y-6 w-full">
            <div id="meetings-calendar-section" className="scroll-mt-24 w-full">
              <MeetingCalendar meetings={isAdmin ? allMeetings : myMeetings} />
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: MY PROJECTS & PERSONAL WORKSPACE                                   */}
      {/* ========================================================================= */}
      {activeTab === 'personal' && (
        <div className="space-y-6 animate-fade-in">
          {/* Admin Profile Overview Card */}
          <section className="card p-5 bg-white border border-gray-200/80 rounded-2xl shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <Avatar
                  src={currentEmp?.avatar || user?.avatar}
                  alt={currentEmp?.fullName || user?.fullName}
                  className="h-16 w-16 shadow-xs border border-gray-100 ring-2 ring-purple-500/20"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-xl font-bold text-gray-900">
                      {currentEmp?.fullName || user?.fullName}
                    </h2>
                    <span className="badge bg-indigo-100 text-indigo-700">You</span>
                    <span className="badge bg-purple-100 text-purple-700 border border-purple-200 font-bold">
                      {isAdmin ? 'Admin' : (isProjectManager ? 'Project Manager' : (currentEmp?.role || 'Employee'))}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsEditModalOpen(true)}
                      className="text-gray-400 hover:text-purple-700 p-1 rounded-md hover:bg-purple-50 transition"
                      title="Edit employee details"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                      </svg>
                    </button>
                  </div>

                  <p className="text-xs text-gray-500 mt-0.5">{currentEmp?.email || user?.email}</p>

                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200/60">
                      {currentEmp?.role || user?.role || 'Administrator'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsEditModalOpen(true)}
                      className="text-[11px] text-blue-600 hover:text-blue-700 font-medium hover:underline"
                    >
                      Change designation
                    </button>
                  </div>

                  {props.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {props.map((p, i) => (
                        <span key={i} className="inline-flex items-center gap-1.5 text-xs bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md border border-slate-200">
                          <span>{p}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveProperty(i)}
                            className="text-slate-400 hover:text-rose-600 font-bold ml-0.5 transition"
                            title="Remove property"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Personal Quick Actions */}
              <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(true)}
                  className="btn-ghost text-xs py-1.5 px-3 flex items-center gap-1.5 text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl transition shadow-2xs font-semibold"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                  <span>Edit Details</span>
                </button>

                <button
                  type="button"
                  className="btn-ghost text-xs py-1.5 px-3 text-gray-700 hover:bg-gray-100 rounded-xl transition border border-gray-200 shadow-2xs"
                  onClick={handleAddProperty}
                >
                  + Add property
                </button>
              </div>
            </div>

            <div className="mt-4">
              <input
                className="input-field w-full text-xs"
                placeholder="Add a personal comment or workspace note..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </div>
          </section>

          {/* Personal KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 w-full">
            <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">My Assigned Projects</span>
                <div className="mt-1 text-2xl font-extrabold text-gray-900">{myProjects.length}</div>
                <div className="mt-0.5 text-xs text-sky-600 font-semibold">{myInProgressProjectsCount} in progress · {myCompletedProjectsCount} done</div>
              </div>
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                </svg>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">My Active Tasks</span>
                <div className="mt-1 text-2xl font-extrabold text-gray-900">{myTasks.length}</div>
                <div className="mt-0.5 text-xs text-emerald-600 font-semibold">{myTaskCompletionRate}% completion rate</div>
              </div>
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">My Meetings</span>
                <div className="mt-1 text-2xl font-extrabold text-gray-900">{myMeetings.length}</div>
                <div className="mt-0.5 text-xs text-indigo-600 font-semibold">Scheduled syncs</div>
              </div>
              <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
            </div>
          </div>

          {/* Assigned Projects Section */}
          <section className="w-full">
            <ProjectsTable projects={myProjects} title="My Assigned Projects" />
          </section>

          {/* Personal Meetings */}
          <div className="pt-6 border-t border-gray-200/70 space-y-6 w-full">
            <MeetingList meetings={myMeetings} defaultAttendeeId={user?.id} />
          </div>

          {/* Edit Employee Properties Modal */}
          <EditEmployeeModal
            isOpen={isEditModalOpen}
            onClose={() => setIsEditModalOpen(false)}
            employee={currentEmp}
            onSave={handleSaveProperties}
          />
        </div>
      )}

      {/* Footer / Summary Stats */}
      <div className="pt-4 pb-8 text-center text-xs text-gray-400">
        {allProjects.length} total projects ({myProjects.length} assigned to you) · {allTasks.length} tasks · {allMeetings.length} meetings · {allEmployees.length} employees
      </div>
    </div>
  );
};

export default Dashboard;