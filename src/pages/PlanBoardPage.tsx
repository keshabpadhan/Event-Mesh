import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../lib/api';
import {
  EventTypes,
  Roles,
  RunOfShowPhases,
  TaskStatus,
  TaskStatuses,
  ZoneTypes,
} from '../lib/enums';
import { formatIST, humanizeEnum } from '../lib/format';
import en from '../lib/i18n/en.json';

interface ZoneRow {
  id: string;
  name: string;
  type: string;
  capacity: number;
  lat: number | null;
  lng: number | null;
  currentBand: string;
  latestCount: number;
  occupancyPct: number;
  openIncidentsCount: number;
}

interface StaffRow {
  id: string;
  userId: string;
  name: string;
  phone: string;
  role: string;
  zoneId: string | null;
  zoneName: string | null;
  onDuty: boolean;
}

interface TaskRow {
  id: string;
  zoneId: string | null;
  zoneName: string | null;
  phase: string;
  title: string;
  description: string;
  dueAt: string | null;
  status: TaskStatus;
  assigneeId: string | null;
  assigneeName: string | null;
  overdue: boolean;
}

interface EventRow {
  id: string;
  name: string;
  type: string;
  venue: string;
  status: 'PLANNING' | 'LIVE' | 'CLOSED';
  startsAt: string;
  endsAt: string;
  expectedAttendance: number;
}

export default function PlanBoardPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { getEventRole } = useAuth();
  const role = eventId ? getEventRole(eventId) : null;
  const isDirector = role === 'EVENT_DIRECTOR';
  const isDirectorOrOp = role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR';

  const [tab, setTab] = useState<'tasks' | 'zones' | 'staff' | 'event'>('tasks');
  const [eventInfo, setEventInfo] = useState<EventRow | null>(null);
  const [zones, setZones] = useState<ZoneRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  // Task filters
  const [phaseFilter, setPhaseFilter] = useState<string>('ALL');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');

  // Forms
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPhase, setNewTaskPhase] = useState('OPERATIONS');
  const [newTaskZoneId, setNewTaskZoneId] = useState('');
  const [newTaskAssigneeId, setNewTaskAssigneeId] = useState('');

  const [newZoneName, setNewZoneName] = useState('');
  const [newZoneType, setNewZoneType] = useState('GENERAL');
  const [newZoneCap, setNewZoneCap] = useState('500');
  const [newZoneLat, setNewZoneLat] = useState('');
  const [newZoneLng, setNewZoneLng] = useState('');

  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffPhone, setNewStaffPhone] = useState('');
  const [newStaffRole, setNewStaffRole] = useState('VOLUNTEER');
  const [newStaffZoneId, setNewStaffZoneId] = useState('');

  const [newEventName, setNewEventName] = useState('');
  const [newEventType, setNewEventType] = useState('CULTURAL_FESTIVAL');
  const [newEventVenue, setNewEventVenue] = useState('');
  const [newEventAttendance, setNewEventAttendance] = useState('5000');

  const fetchAll = useCallback(async () => {
    if (!eventId) return;
    try {
      const [evRes, zRes, sRes, tRes] = await Promise.all([
        apiRequest<{ event: EventRow }>(`/api/events/${eventId}`),
        apiRequest<{ zones: ZoneRow[] }>(`/api/events/${eventId}/zones`),
        apiRequest<{ staff: StaffRow[] }>(`/api/events/${eventId}/staff`),
        apiRequest<{ tasks: TaskRow[] }>(`/api/events/${eventId}/tasks`),
      ]);
      setEventInfo(evRes.event);
      setZones(zRes.zones);
      setStaff(sRes.staff);
      setTasks(tRes.tasks);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to load Plan Board.',
      });
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (phaseFilter !== 'ALL' && t.phase !== phaseFilter) return false;
      if (zoneFilter !== 'ALL' && t.zoneId !== zoneFilter) return false;
      return true;
    });
  }, [tasks, phaseFilter, zoneFilter]);

  const handleTaskStatus = async (taskId: string, nextStatus: TaskStatus) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      await fetchAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update task.',
      });
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId || !newTaskTitle.trim()) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/events/${eventId}/tasks`, {
        method: 'POST',
        body: {
          title: newTaskTitle.trim(),
          phase: newTaskPhase,
          zoneId: newTaskZoneId || null,
          assigneeId: newTaskAssigneeId || null,
        },
      });
      setNewTaskTitle('');
      setFeedback({ type: 'ok', text: 'Task created and logged to audit trail.' });
      await fetchAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to create task.',
      });
    }
  };

  const handleCreateZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId || !newZoneName.trim()) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/events/${eventId}/zones`, {
        method: 'POST',
        body: {
          name: newZoneName.trim(),
          type: newZoneType,
          capacity: Number(newZoneCap),
          lat: newZoneLat ? Number(newZoneLat) : null,
          lng: newZoneLng ? Number(newZoneLng) : null,
        },
      });
      setNewZoneName('');
      setNewZoneLat('');
      setNewZoneLng('');
      setFeedback({ type: 'ok', text: 'Zone added to event.' });
      await fetchAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to add zone.',
      });
    }
  };

  const handleDeleteZone = async (zoneId: string) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/zones/${zoneId}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: 'Zone archived.' });
      await fetchAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Cannot delete zone.',
      });
    }
  };

  const handleToggleDuty = async (staffRow: StaffRow) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/staff/${staffRow.id}`, {
        method: 'PATCH',
        body: { onDuty: !staffRow.onDuty },
      });
      await fetchAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update duty status.',
      });
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId || !newStaffName.trim() || !newStaffPhone.trim()) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/events/${eventId}/staff`, {
        method: 'POST',
        body: {
          name: newStaffName.trim(),
          phone: newStaffPhone.trim(),
          role: newStaffRole,
          zoneId: newStaffZoneId || null,
          pin: '1234',
        },
      });
      setNewStaffName('');
      setNewStaffPhone('');
      setFeedback({ type: 'ok', text: 'Staff member assigned (default PIN 1234).' });
      await fetchAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to assign staff.',
      });
    }
  };

  const handleEventStatusChange = async (nextStatus: 'LIVE' | 'CLOSED') => {
    if (!eventId) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/events/${eventId}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setFeedback({ type: 'ok', text: `Event status updated to ${nextStatus}.` });
      await fetchAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Invalid status transition.',
      });
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const now = new Date();
      await apiRequest('/api/events', {
        method: 'POST',
        body: {
          name: newEventName.trim(),
          type: newEventType,
          venue: newEventVenue.trim(),
          startsAt: now.toISOString(),
          endsAt: new Date(now.getTime() + 8 * 3600 * 1000).toISOString(),
          expectedAttendance: Number(newEventAttendance),
        },
      });
      setNewEventName('');
      setNewEventVenue('');
      setFeedback({ type: 'ok', text: 'New event created in PLANNING state.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to create event.',
      });
    }
  };

  if (!eventId) return null;

  return (
    <AppShell eventId={eventId}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {en.plan.title}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {eventInfo?.name ?? 'Event Setup'} · Status: {eventInfo?.status ?? '—'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
            {(
              [
                { id: 'tasks', label: en.plan.tabs.tasks },
                { id: 'zones', label: en.plan.tabs.zones },
                { id: 'staff', label: en.plan.tabs.staff },
                { id: 'event', label: en.plan.tabs.event },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3.5 rounded-md border text-sm ${
              feedback.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-sm text-slate-500">
            {en.common.loading}
          </div>
        ) : tab === 'tasks' ? (
          <div className="space-y-4">
            {/* Filters & Add Task Bar */}
            <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Filter by phase"
                  value={phaseFilter}
                  onChange={(e) => setPhaseFilter(e.target.value)}
                  className="h-9 px-2.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="ALL">All Phases</option>
                  {RunOfShowPhases.map((p) => (
                    <option key={p} value={p}>
                      {humanizeEnum(p)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by zone"
                  value={zoneFilter}
                  onChange={(e) => setZoneFilter(e.target.value)}
                  className="h-9 px-2.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="ALL">All Zones</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {filteredTasks.length} tasks · {filteredTasks.filter((t) => t.overdue).length} overdue
                </span>
              </div>

              <form onSubmit={handleCreateTask} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="New task title..."
                  className="h-9 px-3 text-xs border border-slate-300 rounded-md w-52"
                />
                <select
                  aria-label="New task phase"
                  value={newTaskPhase}
                  onChange={(e) => setNewTaskPhase(e.target.value)}
                  className="h-9 px-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {RunOfShowPhases.map((p) => (
                    <option key={p} value={p}>
                      {humanizeEnum(p)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="New task zone"
                  value={newTaskZoneId}
                  onChange={(e) => setNewTaskZoneId(e.target.value)}
                  className="h-9 px-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="">All Zones</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="New task assignee"
                  value={newTaskAssigneeId}
                  onChange={(e) => setNewTaskAssigneeId(e.target.value)}
                  className="h-9 px-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="">Unassigned</option>
                  {staff.map((s) => (
                    <option key={s.userId} value={s.userId}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="h-9 px-3 bg-[#1D4ED8] hover:bg-blue-800 text-white text-xs font-semibold rounded-md inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{en.plan.addTask}</span>
                </button>
              </form>
            </div>

            {/* 4-Column Kanban */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
              {TaskStatuses.map((statusCol) => {
                const colTasks = filteredTasks.filter((t) => t.status === statusCol);
                return (
                  <section
                    key={statusCol}
                    className="bg-white border border-slate-200 rounded-lg p-3.5"
                  >
                    <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
                      <h2 className="text-xs font-semibold text-slate-900">
                        {humanizeEnum(statusCol)}
                      </h2>
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        {colTasks.length}
                      </span>
                    </div>

                    <div className="mt-3 space-y-2.5">
                      {colTasks.length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 text-center">No tasks</p>
                      ) : (
                        colTasks.map((t) => (
                          <div
                            key={t.id}
                            className={`p-3 rounded-md border ${
                              t.overdue
                                ? 'border-amber-300 bg-amber-50/40'
                                : 'border-slate-200 bg-slate-50/40'
                            }`}
                          >
                            <div className="text-sm font-medium text-slate-900 leading-snug">
                              {t.title}
                            </div>
                            <div className="mt-1.5 text-xs text-slate-500">
                              {humanizeEnum(t.phase)} · {t.zoneName ?? 'Venue-wide'}
                              {t.assigneeName ? ` · ${t.assigneeName}` : ''}
                            </div>
                            {t.overdue && (
                              <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#D97706]">
                                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Overdue ({formatIST(t.dueAt)})</span>
                              </div>
                            )}
                            <div className="mt-2.5 pt-2 border-t border-slate-200/70 flex flex-wrap gap-1.5">
                              {TaskStatuses.filter((s) => s !== t.status).map((nextS) => (
                                <button
                                  key={nextS}
                                  type="button"
                                  onClick={() => void handleTaskStatus(t.id, nextS)}
                                  className="px-2 py-1 text-[11px] font-medium bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded cursor-pointer"
                                >
                                  {nextS === 'DONE' ? 'Mark Done' : humanizeEnum(nextS)}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        ) : tab === 'zones' ? (
          <div className="space-y-4">
            {isDirectorOrOp && (
              <form
                onSubmit={handleCreateZone}
                className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
              >
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Zone Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newZoneName}
                    onChange={(e) => setNewZoneName(e.target.value)}
                    placeholder="e.g., East Entry Gate"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={newZoneType}
                    onChange={(e) => setNewZoneType(e.target.value)}
                    className="w-full h-9 px-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {ZoneTypes.map((zt) => (
                      <option key={zt} value={zt}>
                        {humanizeEnum(zt)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Capacity
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newZoneCap}
                    onChange={(e) => setNewZoneCap(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Lat</label>
                    <input
                      type="number"
                      step="any"
                      value={newZoneLat}
                      onChange={(e) => setNewZoneLat(e.target.value)}
                      placeholder="20.29"
                      className="w-full h-9 px-2 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Lng</label>
                    <input
                      type="number"
                      step="any"
                      value={newZoneLng}
                      onChange={(e) => setNewZoneLng(e.target.value)}
                      placeholder="85.82"
                      className="w-full h-9 px-2 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="h-9 px-4 bg-[#1D4ED8] hover:bg-blue-800 text-white text-xs font-semibold rounded-md cursor-pointer"
                >
                  {en.plan.addZone}
                </button>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50">
                    <th className="py-3 px-4">Zone</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Capacity</th>
                    <th className="py-3 px-4 text-right">Current Occupancy</th>
                    <th className="py-3 px-4 text-right">Coordinates</th>
                    {isDirectorOrOp && <th className="py-3 px-4 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {zones.map((z) => (
                    <tr key={z.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900">{z.name}</td>
                      <td className="py-3 px-4 text-slate-600">{humanizeEnum(z.type)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {z.capacity.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {z.latestCount.toLocaleString()} ({z.occupancyPct}%)
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500">
                        {z.lat !== null && z.lng !== null
                          ? `${z.lat.toFixed(4)}, ${z.lng.toFixed(4)}`
                          : '—'}
                      </td>
                      {isDirectorOrOp && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => void handleDeleteZone(z.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : tab === 'staff' ? (
          <div className="space-y-4">
            <form
              onSubmit={handleAddStaff}
              className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder="Staff member name"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input
                  type="tel"
                  required
                  value={newStaffPhone}
                  onChange={(e) => setNewStaffPhone(e.target.value)}
                  placeholder="+919861000099"
                  className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                <select
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value)}
                  className="w-full h-9 px-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {Roles.map((r) => (
                    <option key={r} value={r}>
                      {humanizeEnum(r)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Zone</label>
                <select
                  value={newStaffZoneId}
                  onChange={(e) => setNewStaffZoneId(e.target.value)}
                  className="w-full h-9 px-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="">All Zones</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="h-9 px-4 bg-[#1D4ED8] hover:bg-blue-800 text-white text-xs font-semibold rounded-md cursor-pointer"
              >
                {en.plan.addStaff}
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50">
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Assigned Zone</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4 text-right">Duty Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staff.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900">{s.name}</td>
                      <td className="py-3 px-4 text-slate-700">{humanizeEnum(s.role)}</td>
                      <td className="py-3 px-4 text-slate-600">{s.zoneName ?? 'All Zones'}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600">
                        {s.phone}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void handleToggleDuty(s)}
                          className={`px-3 py-1.5 text-xs font-medium rounded border cursor-pointer ${
                            s.onDuty
                              ? 'bg-emerald-50 border-emerald-300 text-[#16A34A]'
                              : 'bg-slate-100 border-slate-300 text-slate-600'
                          }`}
                        >
                          {s.onDuty ? 'On Duty' : 'Off Duty'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">
                Active Event Lifecycle
              </h2>
              {eventInfo && (
                <dl className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Event Name</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{eventInfo.name}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Type</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">
                      {humanizeEnum(eventInfo.type)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Venue</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{eventInfo.venue}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Expected Attendance</dt>
                    <dd className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                      {eventInfo.expectedAttendance.toLocaleString()}
                    </dd>
                  </div>
                </dl>
              )}

              {isDirectorOrOp && eventInfo && (
                <div className="pt-4 border-t border-slate-200 flex flex-wrap gap-3">
                  {eventInfo.status === 'PLANNING' && (
                    <button
                      type="button"
                      onClick={() => void handleEventStatusChange('LIVE')}
                      className="px-4 py-2 bg-[#16A34A] hover:bg-green-700 text-white text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Transition to LIVE</span>
                    </button>
                  )}
                  {eventInfo.status === 'LIVE' && (
                    <button
                      type="button"
                      onClick={() => void handleEventStatusChange('CLOSED')}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-md cursor-pointer"
                    >
                      Close Event
                    </button>
                  )}
                  {eventInfo.status === 'CLOSED' && (
                    <span className="text-xs text-slate-500">
                      Event is closed. Status transitions are finalized.
                    </span>
                  )}
                </div>
              )}
            </section>

            {isDirector && (
              <section className="bg-white border border-slate-200 rounded-lg p-6">
                <h2 className="text-base font-semibold text-slate-900 mb-4">
                  Create New Event
                </h2>
                <form onSubmit={handleCreateEvent} className="space-y-3">
                  <input
                    type="text"
                    required
                    value={newEventName}
                    onChange={(e) => setNewEventName(e.target.value)}
                    placeholder="Event name (e.g., Utkal University Convocation 2025)"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={newEventType}
                      onChange={(e) => setNewEventType(e.target.value)}
                      className="h-10 px-2.5 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      {EventTypes.map((et) => (
                        <option key={et} value={et}>
                          {humanizeEnum(et)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      required
                      value={newEventAttendance}
                      onChange={(e) => setNewEventAttendance(e.target.value)}
                      placeholder="Expected attendance"
                      className="h-10 px-3 text-sm font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    value={newEventVenue}
                    onChange={(e) => setNewEventVenue(e.target.value)}
                    placeholder="Venue address"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md"
                  />
                  <button
                    type="submit"
                    className="h-10 px-4 bg-[#1D4ED8] hover:bg-blue-800 text-white text-sm font-semibold rounded-md cursor-pointer"
                  >
                    Create Event
                  </button>
                </form>
              </section>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
