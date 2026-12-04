import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../lib/api';
import { useEventStream, RealtimeMessage } from '../hooks/useEventStream';
import {
  EventTypes,
  OccupancyBand,
  Roles,
  RunOfShowPhases,
  TaskStatus,
  TaskStatuses,
  ZoneTypes,
} from '../lib/enums';
import { formatEventName, formatIST, humanizeEnum } from '../lib/format';
import en from '../lib/i18n/en.json';
import {
  AnimatedNumber,
  KINETIC_SPRING,
  MagneticButton,
  SHAKE_ANIMATION,
  SMOOTH_EASE,
  SeverityBadge,
  SpotlightCard,
} from '../components/motion/MotionPrimitives';
import { VerifiableTaskItem, VerificationQueue } from '../components/VerificationQueue';
import uiStyles from '../styles/ui.module.css';
import styles from './PlanBoard.module.css';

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

interface TaskRow extends VerifiableTaskItem {
  zoneId: string | null;
  description: string;
  dueAt: string | null;
  status: TaskStatus;
  assigneeId: string | null;
  assigneeName: string | null;
  assignedRole?: string | null;
  overdue: boolean;
}

interface AssignableUser {
  id: string;
  name: string;
  email: string;
  role: string;
  zoneId: string | null;
  zoneName: string | null;
}

const ASSIGNABLE_ROLE_OPTIONS = [
  { value: 'security', label: 'Role: Security Team' },
  { value: 'medical', label: 'Role: Medical Team' },
  { value: 'volunteer', label: 'Role: Volunteers' },
  { value: 'zone_lead', label: 'Role: Zone Leads' },
  { value: 'vendor_coord', label: 'Role: Vendor Coord' },
  { value: 'command', label: 'Role: Command' },
];

function upsertTaskById(prev: TaskRow[], incoming: TaskRow): TaskRow[] {
  const idx = prev.findIndex((t) => t.id === incoming.id);
  if (idx === -1) return [...prev, incoming];
  const next = [...prev];
  next[idx] = { ...next[idx], ...incoming };
  return next;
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

const STATUS_META: Record<TaskStatus, { color: string }> = {
  TODO: { color: 'var(--sev-low-text)' },
  IN_PROGRESS: { color: 'var(--accent-violet)' },
  PENDING_VERIFICATION: { color: 'var(--sev-medium-text)' },
  DONE: { color: 'var(--status-ok-text)' },
  BLOCKED: { color: 'var(--sev-high-text)' },
};

export default function PlanBoardPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { getEventRole } = useAuth();
  const role = eventId ? getEventRole(eventId) : null;
  const isDirector = role === 'EVENT_DIRECTOR';
  const isDirectorOrOp = role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR';
  const shouldReduceMotion = useReducedMotion();

  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<'tasks' | 'verification' | 'zones' | 'staff' | 'event'>(
    initialTab === 'verification' || initialTab === 'zones' || initialTab === 'staff' || initialTab === 'event'
      ? initialTab
      : 'tasks'
  );
  const [eventInfo, setEventInfo] = useState<EventRow | null>(null);
  const [zones, setZones] = useState<ZoneRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [assignableUsers, setAssignableUsers] = useState<AssignableUser[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);
  const [failedTaskId, setFailedTaskId] = useState<string | null>(null);
  const [mobileColumn, setMobileColumn] = useState<TaskStatus>('TODO');
  const [moveSheetTask, setMoveSheetTask] = useState<TaskRow | null>(null);

  const [phaseFilter, setPhaseFilter] = useState<string>('ALL');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [overdueOnly, setOverdueOnly] = useState<boolean>(
    () => searchParams.get('filter') === 'overdue'
  );

  useEffect(() => {
    setOverdueOnly(searchParams.get('filter') === 'overdue');
    const urlTab = searchParams.get('tab');
    if (urlTab === 'tasks' || urlTab === 'zones' || urlTab === 'staff' || urlTab === 'event') {
      setTab(urlTab);
    }
  }, [searchParams]);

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
      const [evRes, zRes, sRes, tRes, uRes] = await Promise.all([
        apiRequest<{ event: EventRow }>(`/api/events/${eventId}`),
        apiRequest<{ zones: ZoneRow[] }>(`/api/events/${eventId}/zones`),
        apiRequest<{ staff: StaffRow[] }>(`/api/events/${eventId}/staff`),
        apiRequest<{ tasks: TaskRow[] }>(`/api/events/${eventId}/tasks`),
        apiRequest<{ users: AssignableUser[] }>(`/api/users/assignable?eventId=${eventId}`).catch(
          () => ({ users: [] as AssignableUser[] })
        ),
      ]);
      setEventInfo(evRes.event);
      setZones(zRes.zones);
      setStaff(sRes.staff);
      setTasks(tRes.tasks);
      setAssignableUsers(uRes.users);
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

  const handlePlanStreamEvent = useCallback((msg: RealtimeMessage) => {
    if (
      msg.type === 'task.updated' ||
      msg.type === 'task_created' ||
      msg.type === 'task_updated' ||
      msg.type === 'task_proof_submitted' ||
      msg.type === 'task_verified' ||
      msg.type === 'task_rejected'
    ) {
      const incoming = msg.data as TaskRow | undefined;
      if (incoming?.id && incoming?.title) {
        setTasks((prev) => upsertTaskById(prev, incoming));
      }
    }
  }, []);

  useEventStream(eventId, {
    onEvent: handlePlanStreamEvent,
    onReconnect: fetchAll,
  });

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (phaseFilter !== 'ALL' && t.phase !== phaseFilter) return false;
      if (zoneFilter !== 'ALL' && t.zoneId !== zoneFilter) return false;
      return true;
    });
  }, [tasks, phaseFilter, zoneFilter]);

  const planSummary = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === 'DONE').length;
    const overdue = tasks.filter((t) => t.overdue).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const onDutyStaff = staff.filter((s) => s.onDuty).length;
    return { total, done, overdue, pct, onDutyStaff };
  }, [tasks, staff]);

  const toggleOverdueFilter = (next?: boolean) => {
    const target = next ?? !overdueOnly;
    setOverdueOnly(target);
    const nextParams = new URLSearchParams(searchParams);
    if (target) {
      nextParams.set('filter', 'overdue');
      setTab('tasks');
    } else {
      nextParams.delete('filter');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleTaskStatus = async (taskId: string, nextStatus: TaskStatus) => {
    setFeedback(null);
    const snapshot = tasks;
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t))
    );
    try {
      await apiRequest(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      await fetchAll();
    } catch (err) {
      setTasks(snapshot);
      setFailedTaskId(taskId);
      setTimeout(() => setFailedTaskId(null), 350);
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update task.',
      });
    }
  };

  const handleReassignTask = async (taskId: string, selection: string) => {
    setFeedback(null);
    const isRoleSelection = selection.startsWith('ROLE:');
    const body = isRoleSelection
      ? { assigneeId: null, assignedRole: selection.slice(5) }
      : selection
      ? { assigneeId: selection }
      : { assigneeId: null, assignedRole: null };

    try {
      const res = await apiRequest<{ task: TaskRow }>(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        body,
      });
      if (res.task) {
        setTasks((prev) => upsertTaskById(prev, res.task));
      }
      setFeedback({ type: 'ok', text: 'Task assignment updated.' });
    } catch (err) {
      setFailedTaskId(taskId);
      setTimeout(() => setFailedTaskId(null), 350);
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to reassign task.',
      });
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId || !newTaskTitle.trim()) return;
    setFeedback(null);
    const isRoleSelection = newTaskAssigneeId.startsWith('ROLE:');
    const assigneePayload = isRoleSelection
      ? { assigneeId: null, assignedRole: newTaskAssigneeId.slice(5) }
      : { assigneeId: newTaskAssigneeId || null };

    try {
      const res = await apiRequest<{ task: TaskRow }>(`/api/events/${eventId}/tasks`, {
        method: 'POST',
        body: {
          title: newTaskTitle.trim(),
          phase: newTaskPhase,
          zoneId: newTaskZoneId || null,
          ...assigneePayload,
        },
      });
      if (res.task) {
        setTasks((prev) => upsertTaskById(prev, res.task));
      }
      setNewTaskTitle('');
      setFeedback({ type: 'ok', text: 'Task created and logged to audit trail.' });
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

  const pendingVerificationTasks = useMemo(
    () => tasks.filter((t) => t.status === 'PENDING_VERIFICATION'),
    [tasks]
  );

  const handleVerifyTask = async (
    taskId: string,
    decision: 'approve' | 'reject',
    reason?: string
  ) => {
    setFeedback(null);
    try {
      const res = await apiRequest<{ task: TaskRow }>(`/api/tasks/${taskId}/verify`, {
        method: 'PATCH',
        body: { decision, ...(reason ? { reason } : {}) },
      });
      if (res.task) {
        setTasks((prev) => upsertTaskById(prev, res.task));
      }
      setFeedback({
        type: 'ok',
        text:
          decision === 'approve'
            ? 'Task proof verified and marked Done.'
            : 'Task proof rejected and returned to responder.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to verify task.',
      });
    }
  };

  if (!eventId) return null;

  const tabItems = [
    { id: 'tasks', label: en.plan.tabs.tasks },
    { id: 'verification', label: `Pending Verification (${pendingVerificationTasks.length})` },
    { id: 'zones', label: en.plan.tabs.zones },
    { id: 'staff', label: en.plan.tabs.staff },
    { id: 'event', label: en.plan.tabs.event },
  ] as const;

  return (
    <AppShell eventId={eventId}>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>{en.plan.title}</h1>
            <p className={styles.sub}>
              {eventInfo?.name ? formatEventName(eventInfo.name) : 'Event Setup'} · Status:{' '}
              <span
                style={{
                  fontWeight: 700,
                  color: eventInfo?.status === 'LIVE' ? 'var(--status-ok)' : 'var(--text-primary)',
                }}
              >
                {eventInfo?.status ?? '—'}
              </span>
            </p>
          </div>

          <div className={styles.tabBar}>
            {tabItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTab(item.id)}
                  className={`${styles.tabBtn} ${active ? styles.tabBtnActive : ''}`}
                >
                  {active && (
                    <motion.span
                      layoutId="plan-tab-pill"
                      transition={KINETIC_SPRING}
                      className={styles.tabPill}
                    />
                  )}
                  <span className={styles.tabLabel}>{item.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Plan Overview Bento Strip */}
        <section aria-label="Plan Board Summary" className={styles.summaryGrid}>
          <SpotlightCard accent="violet">
            <button
              type="button"
              onClick={() => {
                setTab('tasks');
                if (overdueOnly) toggleOverdueFilter(false);
              }}
              className={styles.summaryBtn}
            >
              <div className={styles.summaryLabel}>Total Tasks</div>
              <div className={`${styles.summaryVal} tabular-nums`}>
                <AnimatedNumber value={loading ? '—' : planSummary.total} />
              </div>
            </button>
          </SpotlightCard>

          <SpotlightCard accent="teal">
            <button type="button" onClick={() => setTab('tasks')} className={styles.summaryBtn}>
              <div className={styles.summaryLabel}>Completion</div>
              <div className={`${styles.summaryVal} tabular-nums`} style={{ color: 'var(--status-ok-text)' }}>
                <AnimatedNumber value={loading ? '—' : `${planSummary.pct}%`} />
              </div>
            </button>
          </SpotlightCard>

          <SpotlightCard accent="pink" glowColor={planSummary.overdue > 0 ? 'var(--sev-high-bg)' : undefined}>
            <button
              type="button"
              aria-pressed={overdueOnly}
              onClick={() => toggleOverdueFilter()}
              className={styles.summaryBtn}
            >
              <div className={styles.summaryTop}>
                <span className={styles.summaryLabel}>Overdue Tasks</span>
                {overdueOnly && <span className={styles.filterPillActive}>Highlighted</span>}
              </div>
              <div
                className={`${styles.summaryVal} tabular-nums`}
                style={{ color: planSummary.overdue > 0 ? 'var(--sev-high-text)' : 'var(--text-primary)' }}
              >
                <AnimatedNumber value={loading ? '—' : planSummary.overdue} />
              </div>
            </button>
          </SpotlightCard>

          <SpotlightCard accent="violet">
            <button type="button" onClick={() => setTab('staff')} className={styles.summaryBtn}>
              <div className={styles.summaryLabel}>Zones · On Duty</div>
              <div
                className={`${styles.summaryVal} tabular-nums`}
                style={{ color: 'var(--accent-violet-soft)' }}
              >
                {loading ? '—' : `${zones.length} · ${planSummary.onDutyStaff}`}
              </div>
            </button>
          </SpotlightCard>
        </section>

        {overdueOnly && (
          <div className={styles.urlFilterBanner} role="status" aria-live="polite">
            <span>URL Filter Active: Highlighting overdue tasks only</span>
            <button
              type="button"
              onClick={() => toggleOverdueFilter(false)}
              className={uiStyles.btnGhost}
            >
              Clear Filter
            </button>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className={feedback.type === 'error' ? uiStyles.bannerError : uiStyles.bannerOk}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <div className={`${uiStyles.surfaceCard} ${styles.sectionCard}`} style={{ color: 'var(--text-secondary)' }}>
            {en.common.loading}
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: SMOOTH_EASE }}
            >
              {tab === 'verification' ? (
                <section className={`${uiStyles.surfaceCard} ${styles.sectionCard}`} aria-label="Pending Verification Queue">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                    <div>
                      <h2 style={{ fontSize: 16, fontWeight: 700 }}>Pending Verification Queue</h2>
                      <p className={styles.sub}>
                        Inspect responder photo proofs before marking Volunteer or Security tasks Done.
                      </p>
                    </div>
                  </div>
                  <VerificationQueue
                    tasks={pendingVerificationTasks}
                    onVerify={handleVerifyTask}
                  />
                </section>
              ) : tab === 'tasks' ? (
                <div className={styles.stack}>
                  <section className={`${uiStyles.surfaceCard} ${styles.toolbarCard}`}>
                    <div className={styles.filterGroup}>
                      <select
                        aria-label="Filter by phase"
                        value={phaseFilter}
                        onChange={(e) => setPhaseFilter(e.target.value)}
                        className={uiStyles.fieldSelect}
                        style={{ width: 'auto' }}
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
                        className={uiStyles.fieldSelect}
                        style={{ width: 'auto' }}
                      >
                        <option value="ALL">All Zones</option>
                        {zones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        aria-pressed={overdueOnly}
                        onClick={() => toggleOverdueFilter()}
                        className={`${styles.overdueBtn} ${overdueOnly ? styles.overdueBtnActive : ''}`}
                      >
                        {overdueOnly ? 'Showing Overdue Focus' : 'Highlight Overdue'}
                      </button>

                      <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-secondary)' }}>
                        {filteredTasks.length} tasks ·{' '}
                        <span style={{ color: 'var(--sev-high)' }}>
                          {filteredTasks.filter((t) => t.overdue).length} overdue
                        </span>
                      </span>
                    </div>

                    <form onSubmit={handleCreateTask} className={styles.createGroup}>
                      <input
                        type="text"
                        required
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder="New task title..."
                        className={uiStyles.fieldInput}
                        style={{ width: 210 }}
                      />
                      <select
                        aria-label="New task phase"
                        value={newTaskPhase}
                        onChange={(e) => setNewTaskPhase(e.target.value)}
                        className={uiStyles.fieldSelect}
                        style={{ width: 'auto' }}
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
                        className={uiStyles.fieldSelect}
                        style={{ width: 'auto' }}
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
                        className={uiStyles.fieldSelect}
                        style={{ width: 'auto' }}
                      >
                        <option value="">Unassigned</option>
                        <optgroup label="Assign to Role / Team">
                          {ASSIGNABLE_ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={`ROLE:${opt.value}`}>
                              {opt.label}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Assign to Staff">
                          {(assignableUsers.length > 0 ? assignableUsers : staff.map((s) => ({ id: s.userId, name: s.name, role: s.role.toLowerCase() }))).map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name} ({u.role})
                            </option>
                          ))}
                        </optgroup>
                      </select>
                      <MagneticButton type="submit" className={uiStyles.btnPrimary}>
                        <Plus size={14} aria-hidden="true" />
                        <span>{en.plan.addTask}</span>
                      </MagneticButton>
                    </form>
                  </section>

                  {/* Sticky Mobile Horizontal Column Tab Switcher (< 768px) */}
                  <div className={styles.mobileColTabs} role="tablist" aria-label="Task columns">
                    {TaskStatuses.map((statusCol) => {
                      const active = mobileColumn === statusCol;
                      const colCount = filteredTasks.filter((t) => t.status === statusCol).length;
                      return (
                        <button
                          key={statusCol}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setMobileColumn(statusCol)}
                          className={`${styles.mobileColTab} ${active ? styles.mobileColTabActive : ''}`}
                        >
                          {active && (
                            <motion.span
                              layoutId="plan-mobile-col-pill"
                              transition={shouldReduceMotion ? { duration: 0.01 } : KINETIC_SPRING}
                              className={styles.mobileColPill}
                            />
                          )}
                          <span>
                            {statusCol === 'IN_PROGRESS' ? 'Active' : humanizeEnum(statusCol)} ({colCount})
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* 4 Independently Scrollable Kanban Columns with Sticky Headers + Swimlanes */}
                  <div className={styles.kanbanGrid}>
                    {TaskStatuses.map((statusCol) => {
                      const colTasks = filteredTasks.filter((t) => t.status === statusCol);
                      const phasesInCol = RunOfShowPhases.filter((ph) =>
                        colTasks.some((t) => t.phase === ph)
                      );
                      return (
                        <section
                          key={statusCol}
                          className={`${styles.kanbanCol} ${
                            statusCol === 'IN_PROGRESS' ? styles.kanbanColActive : ''
                          } ${mobileColumn !== statusCol ? styles.kanbanColMobileHidden : ''}`}
                          data-lenis-prevent
                          aria-label={`${humanizeEnum(statusCol)} tasks`}
                        >
                          <div className={styles.colHeaderSticky}>
                            <h2 className={styles.colTitle} style={{ color: STATUS_META[statusCol].color }}>
                              <span
                                className={styles.colDot}
                                style={{ background: STATUS_META[statusCol].color }}
                                aria-hidden="true"
                              />
                              <span>{humanizeEnum(statusCol)}</span>
                            </h2>
                            <span className={`${styles.colCount} tabular-nums`}>{colTasks.length}</span>
                          </div>

                          <div className={styles.colBody}>
                            {colTasks.length === 0 ? (
                              <div className={styles.emptyCol}>No tasks</div>
                            ) : (
                              phasesInCol.map((phase) => {
                                const laneTasks = colTasks.filter((t) => t.phase === phase);
                                return (
                                  <div key={phase} className={styles.swimlaneGroup}>
                                    <div className={styles.swimlaneLabel}>
                                      {humanizeEnum(phase)} ({laneTasks.length})
                                    </div>
                                    <AnimatePresence initial={false}>
                                      {laneTasks.map((t) => {
                                        const isHighlight = overdueOnly && t.overdue;
                                        const isDimmed = overdueOnly && !t.overdue;
                                        const isFailed = failedTaskId === t.id;

                                        return (
                                          <motion.div
                                            layout={!shouldReduceMotion}
                                            key={t.id}
                                            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                                            animate={
                                              shouldReduceMotion
                                                ? { opacity: isDimmed ? 0.35 : 1 }
                                                : isFailed
                                                  ? { opacity: isDimmed ? 0.35 : 1, ...SHAKE_ANIMATION }
                                                  : {
                                                      opacity: isDimmed ? 0.35 : 1,
                                                      scale: isDimmed ? 0.98 : isHighlight ? 1.01 : 1,
                                                    }
                                            }
                                            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                                            whileHover={
                                              shouldReduceMotion || isDimmed
                                                ? undefined
                                                : { y: -2 }
                                            }
                                            transition={KINETIC_SPRING}
                                            className={`${styles.taskCard} ${
                                              t.overdue ? styles.taskCardOverdue : ''
                                            } ${isHighlight ? styles.taskCardHighlight : ''} ${
                                              isDimmed ? styles.taskCardDimmed : ''
                                            }`}
                                          >
                                            <div className={styles.taskTitle}>{t.title}</div>
                                            <div className={styles.taskMeta}>
                                              {t.zoneName ?? 'Venue-wide'}
                                              {t.assigneeName
                                                ? ` · ${t.assigneeName}`
                                                : t.assignedRole
                                                ? ` · Team: ${humanizeEnum(t.assignedRole)}`
                                                : ' · Unassigned'}
                                            </div>
                                            {(isDirectorOrOp || role === 'ZONE_LEAD') && (
                                              <div style={{ marginTop: 8 }}>
                                                <select
                                                  aria-label={`Reassign ${t.title}`}
                                                  value={
                                                    t.assigneeId
                                                      ? t.assigneeId
                                                      : t.assignedRole
                                                      ? `ROLE:${t.assignedRole.toLowerCase()}`
                                                      : ''
                                                  }
                                                  onChange={(e) => void handleReassignTask(t.id, e.target.value)}
                                                  className={uiStyles.fieldSelect}
                                                  style={{ fontSize: 12, padding: '6px 8px', minHeight: 36 }}
                                                >
                                                  <option value="">Unassigned</option>
                                                  <optgroup label="Assign to Role / Team">
                                                    {ASSIGNABLE_ROLE_OPTIONS.map((opt) => (
                                                      <option key={opt.value} value={`ROLE:${opt.value}`}>
                                                        {opt.label}
                                                      </option>
                                                    ))}
                                                  </optgroup>
                                                  <optgroup label="Assign to Staff">
                                                    {(assignableUsers.length > 0
                                                      ? assignableUsers
                                                      : staff.map((s) => ({
                                                          id: s.userId,
                                                          name: s.name,
                                                          role: s.role.toLowerCase(),
                                                        }))
                                                    ).map((u) => (
                                                      <option key={u.id} value={u.id}>
                                                        {u.name} ({u.role})
                                                      </option>
                                                    ))}
                                                  </optgroup>
                                                </select>
                                              </div>
                                            )}
                                            {t.overdue && (
                                              <div style={{ marginTop: 8 }}>
                                                <SeverityBadge
                                                  level="WARN"
                                                  label={`Overdue (${formatIST(t.dueAt)})`}
                                                />
                                              </div>
                                            )}
                                            <div className={styles.taskActions}>
                                              {TaskStatuses.filter((s) => s !== t.status).map((nextS) => (
                                                <motion.button
                                                  key={nextS}
                                                  type="button"
                                                  whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
                                                  onClick={() => void handleTaskStatus(t.id, nextS)}
                                                  className={`${styles.taskBtn} ${
                                                    nextS === 'DONE' ? styles.taskBtnDone : ''
                                                  }`}
                                                >
                                                  {nextS === 'DONE' ? 'Mark Done' : humanizeEnum(nextS)}
                                                </motion.button>
                                              ))}
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() => setMoveSheetTask(t)}
                                              className={styles.mobileMoveBtn}
                                            >
                                              Move Status ({humanizeEnum(t.status)})
                                            </button>
                                          </motion.div>
                                        );
                                      })}
                                    </AnimatePresence>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                </div>
              ) : tab === 'zones' ? (
                <div className={styles.stack}>
                  <section className={`${uiStyles.surfaceCard} ${styles.sectionCard}`}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
                      <div>
                        <h2 style={{ fontSize: 15, fontWeight: 700 }}>Venue Zone Layout Map</h2>
                        <p className={styles.sub}>
                          {isDirectorOrOp
                            ? 'Click anywhere on the map to populate latitude and longitude for a new zone.'
                            : 'Live geographic layout of configured event zones.'}
                        </p>
                      </div>
                      {newZoneLat && newZoneLng && (
                        <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                          Pin: {newZoneLat}, {newZoneLng}
                        </span>
                      )}
                    </div>

                    <Suspense
                      fallback={
                        <div className={uiStyles.skeleton} style={{ height: 340 }} />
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
                          newZoneLat &&
                          newZoneLng &&
                          !Number.isNaN(Number(newZoneLat)) &&
                          !Number.isNaN(Number(newZoneLng))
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
                      className={`${uiStyles.surfaceCard} ${styles.sectionCard} ${styles.formGrid6}`}
                    >
                      <div>
                        <label className={styles.fieldLabel}>Zone Name</label>
                        <input
                          type="text"
                          required
                          value={newZoneName}
                          onChange={(e) => setNewZoneName(e.target.value)}
                          placeholder="e.g., East Entry Gate"
                          className={uiStyles.fieldInput}
                        />
                      </div>
                      <div>
                        <label className={styles.fieldLabel}>Type</label>
                        <select
                          value={newZoneType}
                          onChange={(e) => setNewZoneType(e.target.value)}
                          className={uiStyles.fieldSelect}
                        >
                          {ZoneTypes.map((zt) => (
                            <option key={zt} value={zt}>
                              {humanizeEnum(zt)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={styles.fieldLabel}>Capacity</label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={newZoneCap}
                          onChange={(e) => setNewZoneCap(e.target.value)}
                          className={`${uiStyles.fieldInput} tabular-nums`}
                        />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div>
                          <label className={styles.fieldLabel}>Lat</label>
                          <input
                            type="number"
                            step="any"
                            value={newZoneLat}
                            onChange={(e) => setNewZoneLat(e.target.value)}
                            placeholder="20.29"
                            className={uiStyles.fieldInput}
                          />
                        </div>
                        <div>
                          <label className={styles.fieldLabel}>Lng</label>
                          <input
                            type="number"
                            step="any"
                            value={newZoneLng}
                            onChange={(e) => setNewZoneLng(e.target.value)}
                            placeholder="85.82"
                            className={uiStyles.fieldInput}
                          />
                        </div>
                      </div>
                      <button type="submit" className={uiStyles.btnPrimary}>
                        {en.plan.addZone}
                      </button>
                    </form>
                  )}

                  <section className={`${uiStyles.surfaceCard} ${styles.tableCard}`}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Zone</th>
                          <th>Type</th>
                          <th style={{ textAlign: 'right' }}>Capacity</th>
                          <th style={{ textAlign: 'right' }}>Current Occupancy</th>
                          <th style={{ textAlign: 'right' }}>Coordinates</th>
                          {isDirectorOrOp && <th style={{ textAlign: 'right' }}>Actions</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {zones.map((z) => (
                          <tr key={z.id}>
                            <td style={{ fontWeight: 600 }}>{z.name}</td>
                            <td>{humanizeEnum(z.type)}</td>
                            <td className="tabular-nums" style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                              {z.capacity.toLocaleString()}
                            </td>
                            <td className="tabular-nums" style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                              {z.latestCount.toLocaleString()} ({z.occupancyPct}%)
                            </td>
                            <td className="tabular-nums" style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                              {z.lat !== null && z.lng !== null ? `${z.lat.toFixed(4)}, ${z.lng.toFixed(4)}` : '—'}
                            </td>
                            {isDirectorOrOp && (
                              <td style={{ textAlign: 'right' }}>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteZone(z.id)}
                                  className={uiStyles.btnGhost}
                                  style={{ color: 'var(--sev-1)' }}
                                >
                                  <Trash2 size={12} aria-hidden="true" />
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
                <div className={styles.stack}>
                  <form
                    onSubmit={handleAddStaff}
                    className={`${uiStyles.surfaceCard} ${styles.sectionCard} ${styles.formGrid5}`}
                  >
                    <div>
                      <label className={styles.fieldLabel}>Full Name</label>
                      <input
                        type="text"
                        required
                        value={newStaffName}
                        onChange={(e) => setNewStaffName(e.target.value)}
                        placeholder="Staff member name"
                        className={uiStyles.fieldInput}
                      />
                    </div>
                    <div>
                      <label className={styles.fieldLabel}>Phone</label>
                      <input
                        type="tel"
                        required
                        value={newStaffPhone}
                        onChange={(e) => setNewStaffPhone(e.target.value)}
                        placeholder="+919861000099"
                        className={uiStyles.fieldInput}
                      />
                    </div>
                    <div>
                      <label className={styles.fieldLabel}>Role</label>
                      <select
                        value={newStaffRole}
                        onChange={(e) => setNewStaffRole(e.target.value)}
                        className={uiStyles.fieldSelect}
                      >
                        {Roles.map((r) => (
                          <option key={r} value={r}>
                            {humanizeEnum(r)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={styles.fieldLabel}>Zone</label>
                      <select
                        value={newStaffZoneId}
                        onChange={(e) => setNewStaffZoneId(e.target.value)}
                        className={uiStyles.fieldSelect}
                      >
                        <option value="">All Zones</option>
                        {zones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button type="submit" className={uiStyles.btnPrimary}>
                      {en.plan.addStaff}
                    </button>
                  </form>

                  <section className={`${uiStyles.surfaceCard} ${styles.tableCard}`}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Role</th>
                          <th>Assigned Zone</th>
                          <th>Phone</th>
                          <th style={{ textAlign: 'right' }}>Duty Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {staff.map((s) => (
                          <tr key={s.id}>
                            <td style={{ fontWeight: 600 }}>{s.name}</td>
                            <td>{humanizeEnum(s.role)}</td>
                            <td>{s.zoneName ?? 'All Zones'}</td>
                            <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                              {s.phone}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <button
                                type="button"
                                onClick={() => void handleToggleDuty(s)}
                                className={uiStyles.btnGhost}
                                style={
                                  s.onDuty
                                    ? {
                                        background: 'var(--status-ok-bg)',
                                        borderColor: 'var(--status-ok-border)',
                                        color: 'var(--status-ok)',
                                      }
                                    : undefined
                                }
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
                <div className={styles.eventGrid}>
                  <section className={`${uiStyles.surfaceCard} ${styles.sectionCard}`}>
                    <h2 style={{ fontSize: 16, fontWeight: 700 }}>Active Event Lifecycle</h2>
                    {eventInfo && (
                      <dl className={styles.dlGrid}>
                        <div>
                          <dt className={styles.fieldLabel}>Event Name</dt>
                          <dd style={{ fontWeight: 600 }}>{eventInfo.name}</dd>
                        </div>
                        <div>
                          <dt className={styles.fieldLabel}>Type</dt>
                          <dd>{humanizeEnum(eventInfo.type)}</dd>
                        </div>
                        <div>
                          <dt className={styles.fieldLabel}>Venue</dt>
                          <dd>{eventInfo.venue}</dd>
                        </div>
                        <div>
                          <dt className={styles.fieldLabel}>Expected Attendance</dt>
                          <dd className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                            {eventInfo.expectedAttendance.toLocaleString()}
                          </dd>
                        </div>
                      </dl>
                    )}

                    {isDirectorOrOp && eventInfo && (
                      <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border-hairline)', display: 'flex', gap: 10 }}>
                        {eventInfo.status === 'PLANNING' && (
                          <button
                            type="button"
                            onClick={() => void handleEventStatusChange('LIVE')}
                            className={uiStyles.btnSuccess}
                          >
                            <CheckCircle2 size={15} aria-hidden="true" />
                            <span>Transition to LIVE</span>
                          </button>
                        )}
                        {eventInfo.status === 'LIVE' && (
                          <button
                            type="button"
                            onClick={() => void handleEventStatusChange('CLOSED')}
                            className={uiStyles.btnGhost}
                          >
                            Close Event
                          </button>
                        )}
                        {eventInfo.status === 'CLOSED' && (
                          <span className={styles.sub}>Event is closed. Status transitions are finalized.</span>
                        )}
                      </div>
                    )}
                  </section>

                  {isDirector && (
                    <section className={`${uiStyles.surfaceCard} ${styles.sectionCard}`}>
                      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>
                        Create New Event
                      </h2>
                      <form onSubmit={handleCreateEvent} className={styles.stack} style={{ gap: 12 }}>
                        <input
                          type="text"
                          required
                          value={newEventName}
                          onChange={(e) => setNewEventName(e.target.value)}
                          placeholder="Event name (e.g., Utkal University Convocation 2025)"
                          className={uiStyles.fieldInput}
                        />
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                          <select
                            value={newEventType}
                            onChange={(e) => setNewEventType(e.target.value)}
                            className={uiStyles.fieldSelect}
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
                            className={`${uiStyles.fieldInput} tabular-nums`}
                          />
                        </div>
                        <input
                          type="text"
                          required
                          value={newEventVenue}
                          onChange={(e) => setNewEventVenue(e.target.value)}
                          placeholder="Venue address"
                          className={uiStyles.fieldInput}
                        />
                        <div>
                          <button type="submit" className={uiStyles.btnPrimary}>
                            Create Event
                          </button>
                        </div>
                      </form>
                    </section>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}

        {/* 1-Tap Mobile Move Status Bottom Sheet */}
        <AnimatePresence>
          {moveSheetTask && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMoveSheetTask(null)}
                className={styles.sheetBackdrop}
              />
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Move task status"
                initial={shouldReduceMotion ? { opacity: 0 } : { y: '100%' }}
                animate={shouldReduceMotion ? { opacity: 1 } : { y: 0 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { y: '100%' }}
                transition={KINETIC_SPRING}
                drag={shouldReduceMotion ? false : 'y'}
                dragConstraints={{ top: 0 }}
                dragElastic={0.18}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 90 || info.velocity.y > 400) {
                    setMoveSheetTask(null);
                  }
                }}
                className={styles.moveSheet}
              >
                <div className={styles.dragHandle} aria-hidden="true" />
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
                  {moveSheetTask.title}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  Select target column status
                </div>
                {TaskStatuses.map((nextS) => {
                  const isCurrent = moveSheetTask.status === nextS;
                  return (
                    <button
                      key={nextS}
                      type="button"
                      disabled={isCurrent}
                      onClick={() => {
                        const targetTask = moveSheetTask;
                        setMoveSheetTask(null);
                        setMobileColumn(nextS);
                        void handleTaskStatus(targetTask.id, nextS);
                      }}
                      className={`${styles.sheetStatusBtn} ${
                        isCurrent ? styles.sheetStatusBtnActive : ''
                      }`}
                    >
                      <span>{humanizeEnum(nextS)}</span>
                      {isCurrent && (
                        <CheckCircle2 size={16} style={{ color: 'var(--accent-violet)' }} aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </AppShell>
  );
}
