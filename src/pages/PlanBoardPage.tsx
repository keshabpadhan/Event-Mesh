import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../lib/api';
import {
  EventTypes,
  OccupancyBand,
  Roles,
  RunOfShowPhases,
  TaskStatus,
  TaskStatuses,
  ZoneTypes,
} from '../lib/enums';
import { formatIST, humanizeEnum } from '../lib/format';
import en from '../lib/i18n/en.json';

const ZoneLeafletMap = lazy(() => import('../components/ZoneLeafletMap'));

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

const STATUS_ACCENT: Record<
  TaskStatus,
  { text: string; bg: string; border: string; dot: string }
> = {
  TODO: { text: 'text-slate-200', bg: 'bg-slate-800/50', border: 'border-white/10', dot: 'bg-slate-400' },
  IN_PROGRESS: { text: 'text-[#06B6D4]', bg: 'bg-[#06B6D4]/10', border: 'border-[#06B6D4]/20', dot: 'bg-[#06B6D4]' },
  DONE: { text: 'text-[#10B981]', bg: 'bg-[#10B981]/10', border: 'border-[#10B981]/20', dot: 'bg-[#10B981]' },
  BLOCKED: { text: 'text-[#F59E0B]', bg: 'bg-[#F59E0B]/10', border: 'border-[#F59E0B]/20', dot: 'bg-[#F59E0B]' },
};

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

  const [phaseFilter, setPhaseFilter] = useState<string>('ALL');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');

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

  const colAccent = STATUS_ACCENT;
  const tabItems = [
    { id: 'tasks', label: en.plan.tabs.tasks },
    { id: 'zones', label: en.plan.tabs.zones },
    { id: 'staff', label: en.plan.tabs.staff },
    { id: 'event', label: en.plan.tabs.event },
  ] as const;

  return (
    <AppShell eventId={eventId}>
      <div className="space-y-6">
        {/* Page Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-[28px] font-bold text-slate-100 tracking-tight text-balance">
              {en.plan.title}
            </h1>
            <p className="font-body text-sm text-slate-400 mt-0.5 leading-none">
              {eventInfo?.name ?? 'Event Setup'} · Status:{' '}
              <span className={`font-medium ${eventInfo?.status === 'LIVE' ? 'text-[#10B981]' : 'text-slate-200'}`}>
                {eventInfo?.status ?? '—'}
              </span>
            </p>
          </div>

          {/* Tab Navigation */}
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-800/50 border border-white/10">
            {tabItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-2 rounded-lg text-xs font-medium transition-all duration-150 ease-state-change cursor-pointer whitespace-nowrap ${tab === item.id ? 'bg-[#06B6D4] text-[#0F172A] font-semibold shadow-[0_0_10px_rgba(6,182,212,0.3)]' : 'text-slate-400 hover:text-slate-100 hover:border-white/20'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </header>

        {feedback && (
          <div
            className={`p-4 rounded-xl border text-sm ${feedback.type === 'error' ? 'bg-[#EF4444]/10 border-[#EF4444]/20 text-rose-200' : 'bg-[#10B981]/10 border-[#10B981]/20 text-emerald-200'}`}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl p-8 text-sm text-slate-400">
            {en.common.loading}
          </div>
        ) : tab === 'tasks' ? (
          <div className="space-y-6">
            {/* Filters & Add Task Bar */}
            <section className="rounded-xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    aria-label="Filter by phase"
                    value={phaseFilter}
                    onChange={(e) => setPhaseFilter(e.target.value)}
                    className="h-10 px-3 text-xs rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                  >
                    <option value="ALL">All Phases</option>
                    {RunOfShowPhases.map((p) => (
                      <option key={p} value={p}>{humanizeEnum(p)}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter by zone"
                    value={zoneFilter}
                    onChange={(e) => setZoneFilter(e.target.value)}
                    className="h-10 px-3 text-xs rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                  >
                    <option value="ALL">All Zones</option>
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>{z.name}</option>
                    ))}
                  </select>
                  <span className="font-mono tabular-nums text-xs text-slate-400">
                    {filteredTasks.length} tasks ·{' '}
                    <span className="text-[#F59E0B]">
                      {filteredTasks.filter((t) => t.overdue).length} overdue
                    </span>
                  </span>
                </div>

                <form onSubmit={handleCreateTask} className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    required
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="New task title..."
                    className="h-10 px-3 text-xs rounded-md border border-white/10 bg-slate-800/50 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors w-52"
                  />
                  <select
                    aria-label="New task phase"
                    value={newTaskPhase}
                    onChange={(e) => setNewTaskPhase(e.target.value)}
                    className="h-10 px-2.5 text-xs rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                  >
                    {RunOfShowPhases.map((p) => (
                      <option key={p} value={p}>{humanizeEnum(p)}</option>
                    ))}
                  </select>
                  <select
                    aria-label="New task zone"
                    value={newTaskZoneId}
                    onChange={(e) => setNewTaskZoneId(e.target.value)}
                    className="h-10 px-2.5 text-xs rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                  >
                    <option value="">All Zones</option>
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>{z.name}</option>
                    ))}
                  </select>
                  <select
                    aria-label="New task assignee"
                    value={newTaskAssigneeId}
                    onChange={(e) => setNewTaskAssigneeId(e.target.value)}
                    className="h-10 px-2.5 text-xs rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                  >
                    <option value="">Unassigned</option>
                    {staff.map((s) => (
                      <option key={s.userId} value={s.userId}>{s.name}</option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-lg bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-all duration-150 ease-state-change shadow-[0_0_10px_rgba(6,182,212,0.3)] active:scale-[0.99]"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{en.plan.addTask}</span>
                  </button>
                </form>
              </div>
            </section>

            {/* 4-Column Kanban */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
              {TaskStatuses.map((statusCol) => {
                const colTasks = filteredTasks.filter((t) => t.status === statusCol);
                const accent = colAccent[statusCol];
                return (
                  <section
                    key={statusCol}
                    className="rounded-xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl p-4 sm:p-5"
                  >
                    <div className="flex items-center justify-between pb-3 border-b border-white/10">
                      <h2 className={`text-xs font-semibold ${accent.text} tracking-tight`}>
                        {humanizeEnum(statusCol)}
                      </h2>
                      <span className="font-mono tabular-nums text-[10px] text-slate-400">
                        {colTasks.length}
                      </span>
                    </div>

                    <div className="mt-3 space-y-2.5">
                      {colTasks.length === 0 ? (
                        <div className="h-8 flex items-center justify-center">
                          <p className="text-[10px] text-slate-500 tabular-nums">No tasks</p>
                        </div>
                      ) : (
                        colTasks.map((t) => (
                          <div
                            key={t.id}
                            className={`p-3 rounded-lg border ${t.overdue ? 'border-[#F59E0B]/30 bg-[#F59E0B]/5' : 'border-white/10 bg-slate-800/40 hover:border-white/20 transition-colors duration-150 ease-state-change cursor-pointer'}`}
                          >
                            <div className="text-sm font-medium text-slate-100 leading-snug">{t.title}</div>
                            <div className="mt-1.5 text-[10px] text-slate-400 tabular-nums">
                              {humanizeEnum(t.phase)} · {t.zoneName ?? 'Venue-wide'}
                              {t.assigneeName ? ` · ${t.assigneeName}` : ''}
                            </div>
                            {t.overdue && (
                              <div className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-[#F59E0B]">
                                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                <span>Overdue ({formatIST(t.dueAt)})</span>
                              </div>
                            )}
                            <div className="mt-3 pt-2 border-t border-white/10 flex flex-wrap gap-1.5">
                              {TaskStatuses.filter((s) => s !== t.status).map((nextS) => (
                                <button
                                  key={nextS}
                                  type="button"
                                  onClick={() => void handleTaskStatus(t.id, nextS)}
                                  className={`px-2 py-1 rounded-md text-[10px] font-medium transition-all duration-150 ease-state-change cursor-pointer ${nextS === 'DONE' ? 'bg-[#10B981] text-[#0F172A]' : 'border border-white/10 bg-slate-800/50 text-slate-300 hover:text-[#06B6D4] hover:border-[#06B6D4]/30'}`}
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
          <div className="space-y-6">
            {/* Interactive Venue Map & Coordinate Picker */}
            <section className="rounded-xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-100 tracking-tight">Venue Zone Layout Map</h2>
                  <p className="font-body text-xs text-slate-400">
                    {isDirectorOrOp
                      ? 'Click anywhere on the map to populate latitude and longitude for a new zone.'
                      : 'Live geographic layout of configured event zones.'}
                  </p>
                </div>
                {newZoneLat && newZoneLng && (
                  <span className="font-mono tabular-nums text-xs text-[#06B6D4]">
                    Pin: {newZoneLat}, {newZoneLng}
                  </span>
                )}
              </div>

              <Suspense
                fallback={
                  <div style={{ height: '340px' }} className="rounded-xl bg-[#080C14] border border-white/10 flex items-center justify-center text-sm text-slate-400">
                    Loading venue map...
                  </div>
                }
              >
                <ZoneLeafletMap
                  zones={zones.map((z) => ({
                    zoneId: z.id,
                    zoneName: z.name,
                    zoneType: z.type,
                    capacity: z.capacity,
                    count: z.latestCount,
                    occupancyPct: z.occupancyPct,
                    band: (z.currentBand as OccupancyBand) || 'STALE',
                    lat: z.lat,
                    lng: z.lng,
                  }))}
                  onMapClick={
                    isDirectorOrOp
                      ? (lat, lng) => {
                          setNewZoneLat(String(lat));
                          setNewZoneLng(String(lng));
                        }
                      : undefined
                  }
                  draftPin={
                    newZoneLat && newZoneLng && !Number.isNaN(Number(newZoneLat)) && !Number.isNaN(Number(newZoneLng))
                      ? { lat: Number(newZoneLat), lng: Number(newZoneLng) }
                      : null
                  }
                  height={340}
                />
              </Suspense>
            </section>

            {isDirectorOrOp && (
              <form
                onSubmit={handleCreateZone}
                className="rounded-xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
              >
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-medium text-slate-300 mb-1.5 tracking-tight">Zone Name</label>
                  <input
                    type="text"
                    required
                    value={newZoneName}
                    onChange={(e) => setNewZoneName(e.target.value)}
                    placeholder="e.g., East Entry Gate"
                    className="h-10 px-3 text-sm rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-300 mb-1.5 tracking-tight">Type</label>
                  <select
                    value={newZoneType}
                    onChange={(e) => setNewZoneType(e.target.value)}
                    className="h-10 px-2.5 text-sm rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                  >
                    {ZoneTypes.map((zt) => (
                      <option key={zt} value={zt}>{humanizeEnum(zt)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-300 mb-1.5 tracking-tight">Capacity</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newZoneCap}
                    onChange={(e) => setNewZoneCap(e.target.value)}
                    className="h-10 px-3 text-sm font-mono rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-medium text-slate-300 mb-1.5 tracking-tight">Lat</label>
                    <input
                      type="number"
                      step="any"
                      value={newZoneLat}
                      onChange={(e) => setNewZoneLat(e.target.value)}
                      placeholder="20.29"
                      className="h-10 px-2.5 text-xs font-mono rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-300 mb-1.5 tracking-tight">Lng</label>
                    <input
                      type="number"
                      step="any"
                      value={newZoneLng}
                      onChange={(e) => setNewZoneLng(e.target.value)}
                      placeholder="85.82"
                      className="h-10 px-2.5 text-xs font-mono rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="h-10 px-4 rounded-lg bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0F172A] text-xs font-bold transition-all duration-150 ease-state-change cursor-pointer shadow-[0_0_10px_rgba(6,182,212,0.3)] active:scale-[0.99]"
                >
                  {en.plan.addZone}
                </button>
              </form>
            )}

            <section className="rounded-xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl overflow-x-auto p-4 sm:p-5">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] font-medium text-slate-400 tracking-wider uppercase bg-slate-800/30">
                    <th className="py-3 px-4">Zone</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Capacity</th>
                    <th className="py-3 px-4 text-right">Current Occupancy</th>
                    <th className="py-3 px-4 text-right">Coordinates</th>
                    {isDirectorOrOp && <th className="py-3 px-4 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {zones.map((z) => (
                    <tr key={z.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-100">{z.name}</td>
                      <td className="py-3 px-4 text-slate-400">{humanizeEnum(z.type)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">{z.capacity.toLocaleString()}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">{z.latestCount.toLocaleString()} ({z.occupancyPct}%)</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[10px] text-slate-400">
                        {z.lat !== null && z.lng !== null ? `${z.lat.toFixed(4)}, ${z.lng.toFixed(4)}` : '—'}
                      </td>
                      {isDirectorOrOp && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => void handleDeleteZone(z.id)}
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-[#EF4444] hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        ) : tab === 'staff' ? (
          <div className="space-y-6">
            <form
              onSubmit={handleAddStaff}
              className="rounded-xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
            >
              <div>
                <label className="block text-[10px] font-medium text-slate-300 mb-1.5 tracking-tight">Full Name</label>
                <input
                  type="text"
                  required
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder="Staff member name"
                  className="h-10 px-3 text-sm rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-300 mb-1.5 tracking-tight">Phone</label>
                <input
                  type="tel"
                  required
                  value={newStaffPhone}
                  onChange={(e) => setNewStaffPhone(e.target.value)}
                  placeholder="+919861000099"
                  className="h-10 px-3 text-sm font-mono rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-300 mb-1.5 tracking-tight">Role</label>
                <select
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value)}
                  className="h-10 px-2.5 text-sm rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                >
                  {Roles.map((r) => (
                    <option key={r} value={r}>{humanizeEnum(r)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-300 mb-1.5 tracking-tight">Zone</label>
                <select
                  value={newStaffZoneId}
                  onChange={(e) => setNewStaffZoneId(e.target.value)}
                  className="h-10 px-2.5 text-sm rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                >
                  <option value="">All Zones</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>{z.name}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0F172A] text-xs font-bold transition-all duration-150 ease-state-change cursor-pointer shadow-[0_0_10px_rgba(6,182,212,0.3)] active:scale-[0.99]"
              >
                {en.plan.addStaff}
              </button>
            </form>

            <section className="rounded-xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl overflow-x-auto p-4 sm:p-5">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] font-medium text-slate-400 tracking-wider uppercase bg-slate-800/30">
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Assigned Zone</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4 text-right">Duty Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {staff.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-100">{s.name}</td>
                      <td className="py-3 px-4 text-slate-400">{humanizeEnum(s.role)}</td>
                      <td className="py-3 px-4 text-slate-400">{s.zoneName ?? 'All Zones'}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-[10px] text-slate-400">{s.phone}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void handleToggleDuty(s)}
                          className={`px-3 py-1.5 rounded-md text-[10px] font-medium transition-all duration-150 ease-state-change cursor-pointer ${s.onDuty ? 'bg-[#10B981]/10 border border-[#10B981]/20 text-[#10B981]' : 'border border-white/10 bg-slate-800/50 text-slate-400 hover:text-slate-200'}`}
                        >
                          {s.onDuty ? 'On Duty' : 'Off Duty'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl p-6 sm:p-8 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-100 tracking-tight">Active Event Lifecycle</h2>
              {eventInfo && (
                <dl className="grid grid-cols-2 gap-4">
                  <div>
                    <dt className="font-body text-[10px] text-slate-400 tracking-tight">Event Name</dt>
                    <dd className="font-medium text-slate-100 mt-0.5">{eventInfo.name}</dd>
                  </div>
                  <div>
                    <dt className="font-body text-[10px] text-slate-400 tracking-tight">Type</dt>
                    <dd className="font-medium text-slate-200 mt-0.5">{humanizeEnum(eventInfo.type)}</dd>
                  </div>
                  <div>
                    <dt className="font-body text-[10px] text-slate-400 tracking-tight">Venue</dt>
                    <dd className="font-medium text-slate-200 mt-0.5">{eventInfo.venue}</dd>
                  </div>
                  <div>
                    <dt className="font-body text-[10px] text-slate-400 tracking-tight">Expected Attendance</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#06B6D4] mt-0.5">{eventInfo.expectedAttendance.toLocaleString()}</dd>
                  </div>
                </dl>
              )}

              {isDirectorOrOp && eventInfo && (
                <div className="pt-4 border-t border-white/10 flex flex-wrap gap-3">
                  {eventInfo.status === 'PLANNING' && (
                    <button
                      type="button"
                      onClick={() => void handleEventStatusChange('LIVE')}
                      className="px-4 py-2 rounded-lg bg-[#10B981] hover:bg-[#34D399] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150 ease-state-change active:scale-[0.99]"
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Transition to LIVE</span>
                    </button>
                  )}
                  {eventInfo.status === 'LIVE' && (
                    <button
                      type="button"
                      onClick={() => void handleEventStatusChange('CLOSED')}
                      className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      Close Event
                    </button>
                  )}
                  {eventInfo.status === 'CLOSED' && (
                    <span className="font-body text-[10px] text-slate-400">
                      Event is closed. Status transitions are finalized.
                    </span>
                  )}
                </div>
              )}
            </section>

            {isDirector && (
              <section className="rounded-xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl p-6 sm:p-8">
                <h2 className="font-display text-base font-semibold text-slate-100 tracking-tight mb-4">Create New Event</h2>
                <form onSubmit={handleCreateEvent} className="space-y-3">
                  <input
                    type="text"
                    required
                    value={newEventName}
                    onChange={(e) => setNewEventName(e.target.value)}
                    placeholder="Event name (e.g., Utkal University Convocation 2025)"
                    className="h-10 px-3 text-sm rounded-md border border-white/10 bg-slate-800/50 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={newEventType}
                      onChange={(e) => setNewEventType(e.target.value)}
                      className="h-10 px-2.5 text-sm rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                    >
                      {EventTypes.map((et) => (
                        <option key={et} value={et}>{humanizeEnum(et)}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      required
                      value={newEventAttendance}
                      onChange={(e) => setNewEventAttendance(e.target.value)}
                      placeholder="Expected attendance"
                      className="h-10 px-3 text-sm font-mono rounded-md border border-white/10 bg-slate-800/50 text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors tabular-nums"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    value={newEventVenue}
                    onChange={(e) => setNewEventVenue(e.target.value)}
                    placeholder="Venue address"
                    className="h-10 px-3 text-sm rounded-md border border-white/10 bg-slate-800/50 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-[#06B6D4] transition-colors"
                  />
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-lg bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0F172A] text-sm font-bold transition-all duration-150 ease-state-change cursor-pointer shadow-[0_0_10px_rgba(6,182,212,0.3)] active:scale-[0.99]"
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
