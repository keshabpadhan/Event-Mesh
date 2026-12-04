import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Grid2x2,
  LayoutPanelTop,
  Map as MapIcon,
  PhoneCall,
  Radio,
  Send,
  Settings2,
  Siren,
  Users,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../lib/theme';
import { apiRequest, ApiError } from '../lib/api';
import { useEventStream, RealtimeMessage } from '../hooks/useEventStream';
import { OccupancyBand, Roles } from '../lib/enums';
import {
  formatCountdown,
  formatEventName,
  formatISTTimeOnly,
  humanizeEnum,
} from '../lib/format';
import en from '../lib/i18n/en.json';
import {
  ActionMorphState,
  AnimatedNumber,
  KINETIC_SPRING,
  MorphingActionButton,
  SHAKE_ANIMATION,
  SeverityBadge,
  SpotlightCard,
} from '../components/motion/MotionPrimitives';
import {
  QRS_SERVICE_META,
  QRS_STATUS_META,
  QuickAlertDto,
  VenueEmergencySettingsDto,
  findEntryGateForZone,
  formatTelHref,
  getEmergencyDialNumber,
} from '../lib/qrs';
import { VerifiableTaskItem, VerificationQueue } from '../components/VerificationQueue';
import { useSmoothScroll } from '../components/motion/SmoothScrollProvider';
import uiStyles from '../styles/ui.module.css';
import styles from './CommandCentre.module.css';

const ZoneLeafletMap = lazy(() => import('../components/ZoneLeafletMap'));

interface EventInfo {
  id: string;
  name: string;
  venue: string;
  status: string;
  expectedAttendance: number;
}

interface ZoneCurrent {
  zoneId: string;
  zoneName: string;
  zoneType: string;
  capacity: number;
  lat: number | null;
  lng: number | null;
  count: number;
  occupancyPct: number;
  band: OccupancyBand;
  suspect: boolean;
  lastReadingAt: string | null;
}

interface IncidentItem {
  id: string;
  zoneId: string;
  zoneName: string;
  type: string;
  severity: 'SEV1' | 'SEV2' | 'SEV3';
  title: string;
  status: string;
  escalationLevel: number;
  escalated: boolean;
  assignedTeam: string;
  assigneeId: string | null;
  assigneeName: string | null;
  reportedAt: string;
  ackDueAt: string;
  ackedAt: string | null;
  resolveDueAt: string;
  resolvedAt: string | null;
}

interface AlertItem {
  id: string;
  zoneId: string | null;
  zoneName: string | null;
  incidentId: string | null;
  kind: string;
  severity: 'INFO' | 'WARN' | 'CRITICAL';
  message: string;
  repeatCount: number;
  ackedAt: string | null;
  createdAt: string;
}

interface BroadcastItem {
  id: string;
  audience: string;
  message: string;
  sentByName: string;
  sentAt: string;
  dispatches: Array<{
    id: string;
    userName: string;
    channel: string;
    payload: { url?: string; message?: string };
  }>;
}

interface StaffItem {
  id: string;
  userId: string;
  name: string;
  role: string;
  zoneName: string | null;
  onDuty: boolean;
}

interface HistoryPoint {
  recordedAt: string;
  occupancyPct: number;
  count: number;
}

type IncidentFilterKey = 'ALL' | 'OPEN' | 'SEV1' | 'BREACHED' | 'ESCALATED';

function upsertById<T extends { id: string }>(prev: T[], incoming: T): T[] {
  const idx = prev.findIndex((item) => item.id === incoming.id);
  if (idx === -1) return [incoming, ...prev];
  const next = [...prev];
  next[idx] = { ...next[idx], ...incoming };
  return next;
}

function resolveFilterFromSearchParams(params: URLSearchParams): IncidentFilterKey {
  const sev = params.get('severity')?.toLowerCase();
  const status = params.get('status')?.toLowerCase();
  const sla = params.get('sla')?.toLowerCase();
  const filter = params.get('filter')?.toLowerCase();
  if (sev === 'sev1') return 'SEV1';
  if (sla === 'breached') return 'BREACHED';
  if (status === 'open') return 'OPEN';
  if (filter === 'escalated') return 'ESCALATED';
  return 'ALL';
}

export default function CommandCenterPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { getEventRole } = useAuth();
  const { theme } = useTheme();
  const role = eventId ? getEventRole(eventId) : null;
  const canBroadcast = role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR';
  const shouldReduceMotion = useReducedMotion();
  const { scrollTo } = useSmoothScroll();
  const pageRef = useRef<HTMLDivElement | null>(null);
  const [failedAckId, setFailedAckId] = useState<string | null>(null);
  const [chartPalette, setChartPalette] = useState({
    stroke: '#2DD4BF',
    grid: '#242424',
    tick: '#A3A3A3',
    tooltipBg: '#181818',
    tooltipBorder: '#363636',
    tooltipText: '#F5F5F5',
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const cs = getComputedStyle(document.documentElement);
    setChartPalette({
      stroke: cs.getPropertyValue('--chart-1').trim() || '#2DD4BF',
      grid: cs.getPropertyValue('--chart-grid').trim() || '#242424',
      tick: cs.getPropertyValue('--chart-tick').trim() || '#A3A3A3',
      tooltipBg: cs.getPropertyValue('--bg-elevated').trim() || '#181818',
      tooltipBorder: cs.getPropertyValue('--border-strong').trim() || '#363636',
      tooltipText: cs.getPropertyValue('--text-primary').trim() || '#F5F5F5',
    });
  }, [theme]);

  useGSAP(
    () => {
      if (shouldReduceMotion) return;
      gsap.fromTo(
        '[data-command-panel]',
        { y: 12, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.36,
          stagger: 0.045,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    },
    { scope: pageRef, dependencies: [shouldReduceMotion] }
  );

  const [eventInfo, setEventInfo] = useState<EventInfo | null>(null);
  const [zones, setZones] = useState<ZoneCurrent[]>([]);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastItem[]>([]);
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [qrsAlerts, setQrsAlerts] = useState<QuickAlertDto[]>([]);
  const [pendingProofTasks, setPendingProofTasks] = useState<VerifiableTaskItem[]>([]);
  const [emergencySettings, setEmergencySettings] = useState<VenueEmergencySettingsDto | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsDraft, setSettingsDraft] = useState<VenueEmergencySettingsDto | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [overdueTasksCount, setOverdueTasksCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [zoneView, setZoneView] = useState<'map' | 'split' | 'grid'>('map');
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [selectedIncidentSheet, setSelectedIncidentSheet] = useState<IncidentItem | null>(null);
  const [zoneHistory, setZoneHistory] = useState<HistoryPoint[]>([]);
  const [incidentFilter, setIncidentFilter] = useState<IncidentFilterKey>(() =>
    resolveFilterFromSearchParams(searchParams)
  );
  const [alertsHighlighted, setAlertsHighlighted] = useState(false);

  const [audienceType, setAudienceType] = useState<'ALL' | 'ROLE' | 'ZONE'>('ALL');
  const [audienceValue, setAudienceValue] = useState<string>('SECURITY');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastBtnState, setBroadcastBtnState] = useState<ActionMorphState>('idle');
  const [broadcastError, setBroadcastError] = useState<string | null>(null);
  const [broadcastSuccess, setBroadcastSuccess] = useState<string | null>(null);

  useEffect(() => {
    setIncidentFilter(resolveFilterFromSearchParams(searchParams));
  }, [searchParams]);

  const applyIncidentFilter = (next: IncidentFilterKey) => {
    setIncidentFilter(next);
    const params = new URLSearchParams(searchParams);
    params.delete('status');
    params.delete('severity');
    params.delete('sla');
    params.delete('filter');
    if (next === 'OPEN') params.set('status', 'open');
    else if (next === 'SEV1') params.set('severity', 'sev1');
    else if (next === 'BREACHED') params.set('sla', 'breached');
    else if (next === 'ESCALATED') params.set('filter', 'escalated');
    setSearchParams(params, { replace: true });
  };

  const fetchAll = useCallback(async () => {
    if (!eventId) return;
    try {
      const [evRes, crowdRes, incRes, alertRes, taskRes, bcRes, staffRes, qrsRes, pendingRes] = await Promise.all([
        apiRequest<{ event: EventInfo }>(`/api/events/${eventId}`),
        apiRequest<{ zones: ZoneCurrent[] }>(`/api/events/${eventId}/crowd/current`),
        apiRequest<{ incidents: IncidentItem[] }>(`/api/events/${eventId}/incidents`),
        apiRequest<{ alerts: AlertItem[] }>(`/api/events/${eventId}/alerts?active=true`),
        apiRequest<{ tasks: Array<{ overdue: boolean }> }>(`/api/events/${eventId}/tasks`),
        apiRequest<{ broadcasts: BroadcastItem[] }>(`/api/events/${eventId}/broadcasts`),
        apiRequest<{ staff: StaffItem[] }>(`/api/events/${eventId}/staff`),
        apiRequest<{ alerts: QuickAlertDto[]; settings: VenueEmergencySettingsDto | null }>(
          `/api/events/${eventId}/qrs`
        ).catch(() => ({ alerts: [] as QuickAlertDto[], settings: null })),
        apiRequest<{ tasks: VerifiableTaskItem[] }>(
          `/api/tasks/pending-verification?eventId=${eventId}`
        ).catch(() => ({ tasks: [] as VerifiableTaskItem[] })),
      ]);
      setEventInfo(evRes.event);
      setZones(crowdRes.zones);
      setIncidents(incRes.incidents);
      setAlerts(alertRes.alerts);
      setOverdueTasksCount(taskRes.tasks.filter((t) => t.overdue).length);
      setBroadcasts(bcRes.broadcasts);
      setStaff(staffRes.staff);
      setQrsAlerts(qrsRes.alerts);
      setPendingProofTasks(pendingRes.tasks);
      if (qrsRes.settings) {
        setEmergencySettings(qrsRes.settings);
        setSettingsDraft((prev) => prev ?? qrsRes.settings);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : en.common.error);
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selectedZoneId) {
      setZoneHistory([]);
      return;
    }
    apiRequest<{ readings: HistoryPoint[] }>(`/api/zones/${selectedZoneId}/readings?minutes=60`)
      .then((res) => setZoneHistory(res.readings))
      .catch(() => setZoneHistory([]));
  }, [selectedZoneId]);

  const handleRealtimeEvent = useCallback(
    (msg: RealtimeMessage) => {
      if (msg.type === 'crowd.updated') {
        if (eventId) {
          apiRequest<{ zones: ZoneCurrent[] }>(`/api/events/${eventId}/crowd/current`)
            .then((r) => setZones(r.zones))
            .catch(() => undefined);
          if (selectedZoneId && msg.data?.zoneId === selectedZoneId) {
            apiRequest<{ readings: HistoryPoint[] }>(
              `/api/zones/${selectedZoneId}/readings?minutes=60`
            )
              .then((r) => setZoneHistory(r.readings))
              .catch(() => undefined);
          }
        }
      } else if (
        msg.type === 'incident.created' ||
        msg.type === 'incident.updated' ||
        msg.type === 'incident_created' ||
        msg.type === 'incident_updated'
      ) {
        const inc = msg.data as IncidentItem | undefined;
        if (inc?.id && inc?.title) {
          setIncidents((prev) => upsertById(prev, inc));
        } else if (eventId) {
          apiRequest<{ incidents: IncidentItem[] }>(`/api/events/${eventId}/incidents`)
            .then((r) => setIncidents(r.incidents))
            .catch(() => undefined);
        }
      } else if (msg.type === 'alert.created') {
        if (eventId) {
          apiRequest<{ alerts: AlertItem[] }>(`/api/events/${eventId}/alerts?active=true`)
            .then((r) => setAlerts(r.alerts))
            .catch(() => undefined);
        }
      } else if (msg.type === 'alert.acked' && msg.data?.alertId) {
        setAlerts((prev) => prev.filter((a) => a.id !== msg.data.alertId));
      } else if (
        msg.type === 'task.updated' ||
        msg.type === 'task_created' ||
        msg.type === 'task_updated' ||
        msg.type === 'task_proof_submitted' ||
        msg.type === 'task_verified' ||
        msg.type === 'task_rejected'
      ) {
        const incomingTask = msg.data as VerifiableTaskItem | undefined;
        if (incomingTask?.id) {
          setPendingProofTasks((prev) => {
            if (incomingTask.status === 'PENDING_VERIFICATION') {
              return upsertById(prev, incomingTask);
            }
            return prev.filter((t) => t.id !== incomingTask.id);
          });
        }
        if (eventId) {
          apiRequest<{ tasks: Array<{ overdue: boolean }> }>(`/api/events/${eventId}/tasks`)
            .then((r) => setOverdueTasksCount(r.tasks.filter((t) => t.overdue).length))
            .catch(() => undefined);
        }
      } else if (msg.type === 'broadcast.created') {
        if (eventId) {
          apiRequest<{ broadcasts: BroadcastItem[] }>(`/api/events/${eventId}/broadcasts`)
            .then((r) => setBroadcasts(r.broadcasts))
            .catch(() => undefined);
        }
      } else if (
        msg.type === 'qrs.created' ||
        msg.type === 'qrs.updated' ||
        msg.type === 'quick_alert_created' ||
        msg.type === 'quick_alert_updated' ||
        msg.type === 'quick_alert_escalated'
      ) {
        const incomingAlert = (msg.data?.alert ??
          (msg.data?.id && msg.data?.serviceType ? msg.data : null)) as QuickAlertDto | null;
        if (incomingAlert) {
          setQrsAlerts((prev) => upsertById(prev, incomingAlert));
        }
        if (msg.data?.settings) {
          setEmergencySettings(msg.data.settings as VenueEmergencySettingsDto);
          setSettingsDraft(msg.data.settings as VenueEmergencySettingsDto);
        } else if (!incomingAlert && eventId) {
          apiRequest<{ alerts: QuickAlertDto[]; settings: VenueEmergencySettingsDto | null }>(
            `/api/events/${eventId}/qrs`
          )
            .then((r) => {
              setQrsAlerts(r.alerts);
              if (r.settings) {
                setEmergencySettings(r.settings);
                setSettingsDraft(r.settings);
              }
            })
            .catch(() => undefined);
        }
      }
    },
    [eventId, selectedZoneId]
  );

  const { connected } = useEventStream(eventId, {
    onEvent: handleRealtimeEvent,
    onReconnect: fetchAll,
  });

  const kpis = useMemo(() => {
    const activeIncidents = incidents.filter(
      (i) => i.status !== 'RESOLVED' && i.status !== 'CLOSED'
    );
    const sev1Open = activeIncidents.filter((i) => i.severity === 'SEV1').length;
    const slaBreaches = activeIncidents.filter((i) => {
      const ackOverdue = !i.ackedAt && new Date(i.ackDueAt).getTime() < nowMs;
      const resolveOverdue = !i.resolvedAt && new Date(i.resolveDueAt).getTime() < nowMs;
      return ackOverdue || resolveOverdue;
    }).length;
    const criticalZones = zones.filter((z) => z.band === 'CRITICAL').length;
    return {
      openIncidents: activeIncidents.length,
      sev1Open,
      slaBreaches,
      overdueTasks: overdueTasksCount,
      criticalZones,
      activeAlerts: alerts.length,
    };
  }, [incidents, zones, alerts, overdueTasksCount, nowMs]);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      if (incidentFilter === 'OPEN') {
        return inc.status !== 'RESOLVED' && inc.status !== 'CLOSED';
      }
      if (incidentFilter === 'SEV1') {
        return inc.severity === 'SEV1' && inc.status !== 'CLOSED';
      }
      if (incidentFilter === 'BREACHED') {
        if (inc.status === 'RESOLVED' || inc.status === 'CLOSED') return false;
        const ackOverdue = !inc.ackedAt && new Date(inc.ackDueAt).getTime() < nowMs;
        const resolveOverdue = !inc.resolvedAt && new Date(inc.resolveDueAt).getTime() < nowMs;
        return ackOverdue || resolveOverdue;
      }
      if (incidentFilter === 'ESCALATED') {
        return inc.escalated && inc.status !== 'CLOSED';
      }
      return true;
    });
  }, [incidents, incidentFilter, nowMs]);

  const selectedZone = useMemo(
    () => zones.find((z) => z.zoneId === selectedZoneId) ?? null,
    [zones, selectedZoneId]
  );

  const selectedZoneIncidents = useMemo(
    () =>
      selectedZoneId
        ? incidents.filter((i) => i.zoneId === selectedZoneId).slice(0, 5)
        : [],
    [incidents, selectedZoneId]
  );

  const activeResponders = useMemo(
    () => staff.filter((s) => s.onDuty && s.role !== 'AUDITOR').slice(0, 6),
    [staff]
  );

  const activeQrsAlerts = useMemo(
    () => qrsAlerts.filter((a) => a.status === 'active' || a.status === 'escalated'),
    [qrsAlerts]
  );

  const handleQrsStatusUpdate = async (
    alertId: string,
    status: 'acknowledged' | 'escalated' | 'resolved' | 'cancelled'
  ) => {
    try {
      const res = await apiRequest<{ alert: QuickAlertDto }>(`/api/qrs/${alertId}`, {
        method: 'PATCH',
        body: { status },
      });
      setQrsAlerts((prev) => prev.map((a) => (a.id === alertId ? res.alert : a)));
    } catch {
      void fetchAll();
    }
  };

  const handleSaveEmergencySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId || !settingsDraft) return;
    setSettingsSaving(true);
    setSettingsMsg(null);
    try {
      const res = await apiRequest<{ settings: VenueEmergencySettingsDto }>(
        `/api/events/${eventId}/emergency-settings`,
        {
          method: 'PUT',
          body: {
            venueName: settingsDraft.venueName,
            venueAddress: settingsDraft.venueAddress,
            zones: settingsDraft.zones,
            unifiedNumber: settingsDraft.unifiedNumber,
            policeNumber: settingsDraft.policeNumber,
            ambulanceNumber: settingsDraft.ambulanceNumber,
            fireNumber: settingsDraft.fireNumber,
          },
        }
      );
      setEmergencySettings(res.settings);
      setSettingsDraft(res.settings);
      setSettingsMsg('Venue emergency gate & agency numbers saved.');
    } catch (err) {
      setSettingsMsg(err instanceof ApiError ? err.message : 'Unable to save settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleAckAlert = async (alertId: string) => {
    const snapshot = alerts;
    setAlerts((prev) => prev.filter((a) => a.id !== alertId));
    try {
      await apiRequest(`/api/alerts/${alertId}/ack`, { method: 'POST' });
    } catch {
      setAlerts(snapshot);
      void fetchAll();
    }
  };

  const handleQuickAckIncident = async (incidentId: string) => {
    const snapshot = incidents;
    const nowIso = new Date().toISOString();
    setIncidents((prev) =>
      prev.map((inc) =>
        inc.id === incidentId ? { ...inc, status: 'ACKNOWLEDGED', ackedAt: nowIso } : inc
      )
    );
    try {
      await apiRequest(`/api/incidents/${incidentId}/ack`, { method: 'POST' });
      if (eventId) {
        const r = await apiRequest<{ incidents: IncidentItem[] }>(
          `/api/events/${eventId}/incidents`
        );
        setIncidents(r.incidents);
      }
    } catch {
      setIncidents(snapshot);
      setFailedAckId(incidentId);
      setTimeout(() => setFailedAckId(null), 350);
      void fetchAll();
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId || !broadcastMessage.trim()) return;
    setBroadcastSending(true);
    setBroadcastBtnState('loading');
    setBroadcastError(null);
    setBroadcastSuccess(null);

    const audience =
      audienceType === 'ALL'
        ? 'ALL'
        : audienceType === 'ROLE'
          ? `ROLE:${audienceValue}`
          : `ZONE:${audienceValue || zones[0]?.zoneId || ''}`;

    try {
      const res = await apiRequest<{ broadcast: BroadcastItem }>(
        `/api/events/${eventId}/broadcasts`,
        {
          method: 'POST',
          body: { audience, message: broadcastMessage.trim() },
        }
      );
      setBroadcastMessage('');
      setBroadcastBtnState('success');
      setTimeout(() => setBroadcastBtnState('idle'), 1600);
      setBroadcastSuccess(`Broadcast sent to ${audience}.`);
      setBroadcasts((prev) => [res.broadcast, ...prev.filter((b) => b.id !== res.broadcast.id)]);
    } catch (err) {
      setBroadcastBtnState('error');
      setTimeout(() => setBroadcastBtnState('idle'), 1800);
      setBroadcastError(err instanceof ApiError ? err.message : 'Failed to send broadcast.');
    } finally {
      setBroadcastSending(false);
    }
  };

  const handleVerifyTask = async (
    taskId: string,
    decision: 'approve' | 'reject',
    reason?: string
  ) => {
    await apiRequest(`/api/tasks/${taskId}/verify`, {
      method: 'PATCH',
      body: { decision, ...(reason ? { reason } : {}) },
    });
    setPendingProofTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  if (!eventId) return null;

  const jumpToIncidentFilter = (filter: IncidentFilterKey) => {
    applyIncidentFilter(filter);
    scrollTo('#incident-feed', -24);
  };

  const jumpToCriticalZones = () => {
    const firstCritical = zones.find((z) => z.band === 'CRITICAL');
    if (zoneView === 'map') {
      setZoneView('split');
    }
    if (firstCritical) {
      setSelectedZoneId(firstCritical.zoneId);
    }
    scrollTo('#venue-zones', -24);
  };

  const jumpToAlerts = () => {
    setAlertsHighlighted(true);
    scrollTo('#active-alerts', -24);
    setTimeout(() => setAlertsHighlighted(false), 1600);
  };

  return (
    <AppShell eventId={eventId}>
      <div ref={pageRef} className={styles.page}>
        <header className={styles.header}>
          <div className={styles.headerLeft}>
            <h1 className={styles.title}>
              {eventInfo?.name ? formatEventName(eventInfo.name) : en.command.title}
            </h1>
            <div className={styles.subRow}>
              <span>{eventInfo?.venue ?? 'Live Operations'}</span>
              <span className={styles.sep} aria-hidden="true" />
              <button
                type="button"
                aria-live="polite"
                    onClick={() => (connected ? scrollTo('#incident-feed', -24) : void fetchAll())}
                    className={`${styles.streamBtn} ${!connected ? styles.streamBtnWarn : ''}`}
                    style={{ minHeight: 44 }}
                  >
                <span
                  className={`${styles.streamDot} ${connected ? styles.streamDotLive : styles.streamDotWarn}`}
                  aria-hidden="true"
                />
                <span>{connected ? 'Live stream active' : 'Reconnecting stream...'}</span>
              </button>
            </div>
          </div>

          <div className={styles.headerRight}>
            <nav aria-label="Workspace sections" className={styles.jumpNav}>
              {[
                { label: 'Zones', target: '#venue-zones' },
                { label: 'Incidents', target: '#incident-feed' },
                { label: 'QRS', target: '#qrs-dispatch' },
                { label: 'Alerts', target: '#active-alerts' },
                { label: 'Broadcast', target: '#broadcast-composer' },
              ].map((sec) => (
                <button
                  key={sec.target}
                  type="button"
                  onClick={() => scrollTo(sec.target, -24)}
                  className={styles.jumpBtn}
                >
                  {sec.label}
                </button>
              ))}
            </nav>

            <div className={`${styles.clockPill} tabular-nums`}>
              <span className={styles.clockTag}>IST</span>
              <span className={styles.clockVal}>{formatISTTimeOnly(new Date(nowMs))}</span>
            </div>
          </div>
        </header>

        {error && (
          <div className={uiStyles.bannerError}>
            <span>{error}</span>
            <button type="button" onClick={() => void fetchAll()} className={uiStyles.btnGhost}>
              {en.common.retry}
            </button>
          </div>
        )}

        {activeQrsAlerts.length > 0 && (
          <div className={styles.qrsUrgentBanner} role="alert" aria-live="assertive">
            <div className={styles.qrsUrgentLeft}>
              <Siren size={18} aria-hidden="true" />
              <span>
                {activeQrsAlerts.length} Active Quick Response Dispatch
                {activeQrsAlerts.length > 1 ? 'es' : ''} (
                {activeQrsAlerts
                  .slice(0, 2)
                  .map((q) => `${QRS_SERVICE_META[q.serviceType].shortLabel} @ ${q.zone}`)
                  .join(' · ')}
                )
              </span>
            </div>
            <div className={styles.qrsDialStrip}>
              {emergencySettings && (
                <a
                  href={formatTelHref(emergencySettings.unifiedNumber)}
                  className={styles.qrsDialPill}
                >
                  <PhoneCall size={13} aria-hidden="true" />
                  <span>Call {emergencySettings.unifiedNumber}</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => scrollTo('#qrs-dispatch', -24)}
                className={uiStyles.btnPrimary}
              >
                Open QRS Triage
              </button>
            </div>
          </div>
        )}

        {/* Interactive KPI Action Matrix */}
        <section aria-label="Key Performance Indicators" className={styles.kpiGrid}>
          {[
            {
              label: en.command.kpi.openIncidents,
              value: kpis.openIncidents,
              danger: kpis.openIncidents > 0,
              active: incidentFilter === 'OPEN',
              hint: 'Filter Open',
              onClick: () => jumpToIncidentFilter('OPEN'),
            },
            {
              label: en.command.kpi.sev1Open,
              value: kpis.sev1Open,
              danger: kpis.sev1Open > 0,
              active: incidentFilter === 'SEV1',
              hint: 'Filter Sev-1',
              onClick: () => jumpToIncidentFilter('SEV1'),
            },
            {
              label: en.command.kpi.slaBreaches,
              value: kpis.slaBreaches,
              danger: kpis.slaBreaches > 0,
              active: incidentFilter === 'BREACHED',
              hint: 'View Breaches',
              onClick: () => jumpToIncidentFilter('BREACHED'),
            },
            {
              label: en.command.kpi.overdueTasks,
              value: kpis.overdueTasks,
              warn: kpis.overdueTasks > 0,
              active: false,
              hint: 'Plan Board',
              to: `/plan/${eventId}?filter=overdue`,
            },
            {
              label: en.command.kpi.criticalZones,
              value: kpis.criticalZones,
              danger: kpis.criticalZones > 0,
              active: false,
              hint: 'Inspect Zones',
              onClick: jumpToCriticalZones,
            },
            {
              label: en.command.kpi.activeAlerts,
              value: kpis.activeAlerts,
              warn: kpis.activeAlerts > 0,
              active: false,
              hint: 'View Alerts',
              onClick: jumpToAlerts,
            },
          ].map((kpi) => {
            const valueColor = kpi.danger
              ? 'var(--sev-1-text)'
              : kpi.warn
                ? 'var(--sev-high-text)'
                : 'var(--text-primary)';
            const dotColor = kpi.danger
              ? 'var(--sev-1)'
              : kpi.warn
                ? 'var(--accent-coral)'
                : 'var(--accent-primary)';
            const kpiAccent = kpi.danger || kpi.warn ? 'coral' : 'teal';

            const inner = (
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>{kpi.label}</span>
                <span className={styles.kpiDot} style={{ background: dotColor }} aria-hidden="true" />
              </div>
            );

            const body = (
              <div className={styles.kpiBottom}>
                <span
                  aria-live="polite"
                  className={`${styles.kpiValue} tabular-nums`}
                  style={{ color: valueColor }}
                >
                  <AnimatedNumber value={loading ? '—' : kpi.value} />
                </span>
                <span className={styles.kpiHint}>
                  <span>{kpi.hint}</span>
                  <ArrowUpRight size={12} aria-hidden="true" />
                </span>
              </div>
            );

            return (
              <motion.div
                key={kpi.label}
                data-command-panel
                whileHover={shouldReduceMotion ? undefined : { y: -2 }}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
                transition={KINETIC_SPRING}
              >
                <SpotlightCard accent={kpiAccent} style={{ height: '100%' }}>
                  {kpi.to ? (
                    <Link
                      to={kpi.to}
                      aria-label={`${kpi.label}: ${loading ? 'loading' : kpi.value}. ${kpi.hint}`}
                      className={styles.kpiAction}
                    >
                      {inner}
                      {body}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={kpi.onClick}
                      aria-pressed={kpi.active}
                      aria-label={`${kpi.label}: ${loading ? 'loading' : kpi.value}. ${kpi.hint}`}
                      className={`${styles.kpiAction} ${kpi.active ? styles.kpiActionActive : ''}`}
                    >
                      {inner}
                      {body}
                    </button>
                  )}
                </SpotlightCard>
              </motion.div>
            );
          })}
        </section>

        {/* Wide Bento Operations & Comms Workspace */}
        <div className={styles.workspaceGrid}>
          {/* Primary Operations: Venue Zones + Live Incident Stream */}
          <div className={styles.leftColumn}>
            <SpotlightCard id="venue-zones" data-command-panel accent="teal" interactive={false} className={styles.panelCard}>
              <div className={styles.panelHeader}>
                <div>
                  <h2 className={styles.panelTitle}>{en.command.zonesTitle}</h2>
                  <p className={styles.panelSub}>
                    Click any zone to inspect occupancy trend and recent incidents
                  </p>
                </div>

                <div className={styles.segmented}>
                  {(
                    [
                      { key: 'map', label: en.command.mapView, Icon: MapIcon },
                      { key: 'split', label: 'Split', Icon: LayoutPanelTop },
                      { key: 'grid', label: en.command.gridView, Icon: Grid2x2 },
                    ] as const
                  ).map(({ key, label, Icon }) => {
                    const active = zoneView === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setZoneView(key)}
                        className={`${styles.segBtn} ${active ? styles.segBtnActive : ''}`}
                      >
                        {active && (
                          <motion.span
                            layoutId="command-zone-view-pill"
                            transition={KINETIC_SPRING}
                            className={styles.segPill}
                          />
                        )}
                        <span className={styles.segContent}>
                          <Icon size={14} aria-hidden="true" />
                          <span>{label}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.zonesBody}>
                {loading ? (
                  <div className={uiStyles.skeleton} style={{ height: 420 }} />
                ) : (
                  <>
                    {(zoneView === 'map' || zoneView === 'split') && (
                      <Suspense
                        fallback={
                          <div
                            className={styles.emptyChart}
                            style={{ height: zoneView === 'split' ? 320 : 420 }}
                          >
                            Loading tactical venue map...
                          </div>
                        }
                      >
                        <ZoneLeafletMap
                          zones={zones}
                          incidents={incidents}
                          selectedZoneId={selectedZoneId}
                          onSelectZone={(id) => setSelectedZoneId((prev) => (prev === id ? null : id))}
                          height={zoneView === 'split' ? 320 : 420}
                        />
                      </Suspense>
                    )}

                    {(zoneView === 'grid' || zoneView === 'split') && (
                      <div className={styles.zoneGrid}>
                        {zones.map((z) => {
                          const isSelected = z.zoneId === selectedZoneId;
                          const barColor =
                            z.band === 'CRITICAL'
                              ? 'var(--sev-1)'
                              : z.band === 'WARN'
                                ? 'var(--sev-high)'
                                : z.band === 'NORMAL'
                                  ? 'var(--status-ok)'
                                  : 'var(--status-stale)';
                          return (
                            <button
                              key={z.zoneId}
                              type="button"
                              onClick={() => setSelectedZoneId(isSelected ? null : z.zoneId)}
                              className={`${styles.zoneTile} ${isSelected ? styles.zoneTileSelected : ''}`}
                            >
                              <div className={styles.zoneTileTop}>
                                <span className={styles.zoneName}>{z.zoneName}</span>
                                <span className={`${styles.zonePct} tabular-nums`}>
                                  {z.band === 'STALE' ? '—' : `${Math.round(z.occupancyPct)}%`}
                                </span>
                              </div>

                              <div className={styles.barTrack}>
                                <div
                                  className={styles.barFill}
                                  style={{
                                    background: barColor,
                                    transform: `scaleX(${Math.min(100, Math.max(0, z.occupancyPct)) / 100})`,
                                  }}
                                />
                              </div>

                              <div className={styles.zoneTileFoot}>
                                <SeverityBadge level={z.band} label={humanizeEnum(z.band)} />
                                <span className={`${styles.zoneCount} tabular-nums`}>
                                  {z.count.toLocaleString()} / {z.capacity.toLocaleString()}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>

              <AnimatePresence>
                {selectedZone && (
                  <motion.div
                    key={selectedZone.zoneId}
                    initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                    animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    transition={KINETIC_SPRING}
                    className={styles.drawer}
                  >
                    <div className={styles.drawerHead}>
                      <div>
                        <h3 className={styles.panelTitle} style={{ fontSize: 14 }}>
                          {selectedZone.zoneName} — Occupancy Trend (60 min)
                        </h3>
                        <p className={`${styles.panelSub} tabular-nums`} style={{ fontFamily: 'var(--font-mono)' }}>
                          {selectedZone.count} / {selectedZone.capacity} ({selectedZone.occupancyPct}%) · Updated{' '}
                          {formatISTTimeOnly(selectedZone.lastReadingAt)} IST
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedZoneId(null)}
                        className={styles.drawerClose}
                        aria-label="Close zone details"
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    </div>

                    <div className={styles.chartBox}>
                      {zoneHistory.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={zoneHistory.map((h) => ({
                              time: formatISTTimeOnly(h.recordedAt),
                              pct: h.occupancyPct,
                            }))}
                          >
                            <XAxis dataKey="time" tick={{ fontSize: 10, fill: chartPalette.tick }} stroke={chartPalette.grid} />
                            <YAxis domain={[0, 110]} tick={{ fontSize: 10, fill: chartPalette.tick }} stroke={chartPalette.grid} unit="%" />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: chartPalette.tooltipBg,
                                borderColor: chartPalette.tooltipBorder,
                                color: chartPalette.tooltipText,
                                fontSize: '12px',
                              }}
                            />
                            <Area type="monotone" dataKey="pct" stroke={chartPalette.stroke} fill={chartPalette.stroke} fillOpacity={0.2} strokeWidth={2} />
                          </AreaChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className={styles.emptyChart}>
                          No readings recorded in the last 60 minutes.
                        </div>
                      )}
                    </div>

                    <div style={{ marginTop: 14 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                        Recent Incidents in {selectedZone.zoneName}
                      </div>
                      {selectedZoneIncidents.length === 0 ? (
                        <p className={styles.panelSub}>No incidents logged for this zone.</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {selectedZoneIncidents.map((inc) => (
                            <div
                              key={inc.id}
                              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 12 }}
                            >
                              <Link to={`/command/${eventId}/incidents/${inc.id}`} className={styles.openLink}>
                                {inc.severity} · {inc.title}
                              </Link>
                              <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                                {humanizeEnum(inc.status)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </SpotlightCard>

            {/* Live Incident Feed */}
            <SpotlightCard id="incident-feed" data-command-panel accent="teal" interactive={false} className={styles.panelCard}>
              <div className={styles.panelHeader}>
                <h2 className={styles.panelTitle}>{en.command.incidentFeedTitle}</h2>

                <div className={styles.segmented}>
                  {(['ALL', 'OPEN', 'SEV1', 'BREACHED', 'ESCALATED'] as const).map((tab) => {
                    const active = incidentFilter === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        aria-pressed={active}
                        onClick={() => applyIncidentFilter(tab)}
                        className={`${styles.segBtn} ${active ? styles.segBtnActive : ''}`}
                      >
                        {active && (
                          <motion.span
                            layoutId="command-incident-filter-pill"
                            transition={KINETIC_SPRING}
                            className={styles.segPill}
                          />
                        )}
                        <span className={styles.segContent}>
                          {tab === 'ALL'
                            ? 'All'
                            : tab === 'OPEN'
                              ? 'Open'
                              : tab === 'SEV1'
                                ? 'Sev-1'
                                : tab === 'BREACHED'
                                  ? 'SLA Breached'
                                  : 'Escalated'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {loading ? (
                <div style={{ padding: '20px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {[1, 2, 3].map((i) => (
                    <div key={i} className={uiStyles.skeleton} style={{ height: 48 }} />
                  ))}
                </div>
              ) : filteredIncidents.length === 0 ? (
                <div className={styles.emptyState}>
                  <CheckCircle2 size={28} style={{ color: 'var(--status-ok)' }} aria-hidden="true" />
                  <p>{en.command.noIncidents}</p>
                </div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Severity</th>
                        <th>Incident</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'right' }}>SLA Timer</th>
                        <th style={{ textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <LayoutGroup id="incident-feed-rows">
                      <tbody>
                        {filteredIncidents.map((inc) => {
                          const isResolved = inc.status === 'RESOLVED' || inc.status === 'CLOSED';
                          const targetIso = inc.ackedAt ? inc.resolveDueAt : inc.ackDueAt;
                          const countdown = isResolved
                            ? { label: 'Done', overdue: false }
                            : formatCountdown(targetIso, nowMs);

                          return (
                            <motion.tr
                              layout={!shouldReduceMotion}
                              key={inc.id}
                              animate={
                                !shouldReduceMotion && failedAckId === inc.id
                                  ? SHAKE_ANIMATION
                                  : undefined
                              }
                            >
                              <td>
                                <SeverityBadge level={inc.severity} />
                              </td>
                              <td>
                                <Link
                                  to={`/command/${eventId}/incidents/${inc.id}`}
                                  className={styles.incTitleLink}
                                >
                                  {inc.title}
                                </Link>
                                <div className={styles.incMeta}>
                                  {humanizeEnum(inc.type)} · {inc.zoneName} ·{' '}
                                  {inc.assigneeName ?? humanizeEnum(inc.assignedTeam)}
                                </div>
                              </td>
                              <td style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
                                <div
                                  style={{
                                    fontWeight: 600,
                                    color: isResolved
                                      ? 'var(--status-ok-text)'
                                      : inc.status === 'IN_PROGRESS'
                                        ? 'var(--accent)'
                                        : 'var(--text-primary)',
                                  }}
                                >
                                  {humanizeEnum(inc.status)}
                                </div>
                                {inc.escalated && (
                                  <div style={{ marginTop: 4 }}>
                                    <SeverityBadge level="BREACH" label={`Escalated L${inc.escalationLevel}`} />
                                  </div>
                                )}
                              </td>
                              <td className={`${styles.slaTimer} tabular-nums`}>
                                <div
                                  style={{
                                    fontWeight: 700,
                                    color:
                                      countdown.overdue && !isResolved
                                        ? 'var(--sev-1-text)'
                                        : isResolved
                                          ? 'var(--status-ok-text)'
                                          : 'var(--text-primary)',
                                  }}
                                >
                                  {countdown.label}
                                </div>
                                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                                  {isResolved ? 'Closed/Resolved' : inc.ackedAt ? 'Resolve SLA' : 'Ack SLA'}
                                </div>
                              </td>
                              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedIncidentSheet(inc)}
                                    className={styles.mobileInspectBtn}
                                    aria-label={`Quick view ${inc.title}`}
                                  >
                                    Sheet
                                  </button>
                                  {inc.status === 'OPEN' ? (
                                    <motion.button
                                      type="button"
                                      whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
                                      onClick={() => void handleQuickAckIncident(inc.id)}
                                      className={styles.ackBtn}
                                    >
                                      Ack
                                    </motion.button>
                                  ) : (
                                    <Link
                                      to={`/command/${eventId}/incidents/${inc.id}`}
                                      className={styles.openLink}
                                    >
                                      Open
                                    </Link>
                                  )}
                                </div>
                              </td>
                            </motion.tr>
                          );
                        })}
                      </tbody>
                    </LayoutGroup>
                  </table>
                </div>
              )}
            </SpotlightCard>
          </div>

          {/* Wide Operations & Comms Bento Grid: QRS Dispatch, Active Alerts, Active Responders & Broadcast */}
          <div className={styles.rightColumn}>
            <SpotlightCard
              id="qrs-dispatch"
              data-command-panel
              accent="coral"
              interactive={false}
              className={`${styles.panelCard} ${styles.qrsSpan}`}
            >
              <div className={styles.panelHeader}>
                <div>
                  <h2 className={styles.panelTitle}>
                    Quick Response System (QRS) · External Dispatch
                  </h2>
                  <p className={styles.panelSub}>
                    {emergencySettings
                      ? `${emergencySettings.venueName} — ${emergencySettings.venueAddress}`
                      : 'Police, Ambulance, and Fire emergency coordination'}
                  </p>
                </div>

                <div className={styles.qrsDialStrip}>
                  {emergencySettings && (
                    <>
                      <a href={formatTelHref(emergencySettings.unifiedNumber)} className={styles.qrsDialPill}>
                        <PhoneCall size={12} aria-hidden="true" />
                        <span>All {emergencySettings.unifiedNumber}</span>
                      </a>
                      <a href={formatTelHref(emergencySettings.policeNumber)} className={styles.qrsDialPill}>
                        <span>Police {emergencySettings.policeNumber}</span>
                      </a>
                      <a href={formatTelHref(emergencySettings.ambulanceNumber)} className={styles.qrsDialPill}>
                        <span>EMS {emergencySettings.ambulanceNumber}</span>
                      </a>
                      <a href={formatTelHref(emergencySettings.fireNumber)} className={styles.qrsDialPill}>
                        <span>Fire {emergencySettings.fireNumber}</span>
                      </a>
                    </>
                  )}
                  {canBroadcast && emergencySettings && (
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsDraft(emergencySettings);
                        setSettingsMsg(null);
                        setSettingsOpen((v) => !v);
                      }}
                      className={uiStyles.btnGhost}
                    >
                      <Settings2 size={14} aria-hidden="true" />
                      <span>{settingsOpen ? 'Hide Gate Settings' : 'Gate Settings'}</span>
                    </button>
                  )}
                </div>
              </div>

              {qrsAlerts.length === 0 ? (
                <div className={styles.emptyState}>
                  <CheckCircle2 size={26} style={{ color: 'var(--status-ok)' }} aria-hidden="true" />
                  <p>No active or historical QRS dispatches for this event.</p>
                </div>
              ) : (
                <div className={styles.qrsCardsGrid}>
                  {qrsAlerts.slice(0, 8).map((qa) => {
                    const sMeta = QRS_SERVICE_META[qa.serviceType];
                    const stMeta = QRS_STATUS_META[qa.status];
                    const gate = findEntryGateForZone(emergencySettings, qa.zone);
                    const dialNum = getEmergencyDialNumber(qa.serviceType, emergencySettings);
                    const isOpenQrs =
                      qa.status === 'active' || qa.status === 'escalated' || qa.status === 'acknowledged';

                    return (
                      <div
                        key={qa.id}
                        className={`${styles.qrsDispatchCard} ${
                          qa.status === 'active' || qa.status === 'escalated'
                            ? styles.qrsDispatchCardActive
                            : ''
                        }`}
                      >
                        <div className={styles.qrsCardTop}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <SeverityBadge level={stMeta.badgeLevel} label={stMeta.label} />
                            <strong style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                              {sMeta.label}
                            </strong>
                          </div>
                          <a href={formatTelHref(dialNum)} className={styles.qrsDialPill}>
                            <PhoneCall size={12} aria-hidden="true" />
                            <span>Dial {dialNum}</span>
                          </a>
                        </div>

                        <div style={{ fontSize: 12, color: 'var(--text-primary)', fontWeight: 600 }}>
                          Zone: {qa.zone}
                          {gate ? ` · Entry Gate: ${gate}` : ''}
                        </div>

                        <div className="tabular-nums" style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                          By {qa.reporterName} ({humanizeEnum(qa.reporterRole)}) · {formatISTTimeOnly(qa.createdAt)} IST
                          {qa.lat !== null && qa.lng !== null ? ` · ${qa.lat.toFixed(4)}, ${qa.lng.toFixed(4)}` : ''}
                          {qa.acknowledgedByName
                            ? ` · Ack by ${qa.acknowledgedByName} (${humanizeEnum(qa.acknowledgedByRole ?? 'STAFF')})`
                            : ''}
                        </div>

                        {qa.contextTags.length > 0 && (
                          <div className={styles.qrsTagRow}>
                            {qa.contextTags.map((tag) => (
                              <span key={tag} className={styles.qrsTagChip}>
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}

                        {qa.photoUrl && (
                          <img
                            src={qa.photoUrl}
                            alt={`Scene photo for ${sMeta.label} in ${qa.zone}`}
                            className={styles.qrsPhotoThumb}
                          />
                        )}

                        <div className={styles.qrsActionRow}>
                          {isOpenQrs && qa.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => void handleQrsStatusUpdate(qa.id, 'acknowledged')}
                              className={styles.ackBtn}
                            >
                              Acknowledge
                            </button>
                          )}
                          {isOpenQrs && qa.status !== 'escalated' && (
                            <button
                              type="button"
                              onClick={() => void handleQrsStatusUpdate(qa.id, 'escalated')}
                              className={styles.alertAckBtn}
                            >
                              Escalate External
                            </button>
                          )}
                          {isOpenQrs && (
                            <button
                              type="button"
                              onClick={() => void handleQrsStatusUpdate(qa.id, 'resolved')}
                              className={styles.openLink}
                            >
                              Resolve
                            </button>
                          )}
                          {qa.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => void handleQrsStatusUpdate(qa.id, 'cancelled')}
                              className={uiStyles.btnGhost}
                            >
                              Cancel
                            </button>
                          )}
                          {qa.incidentId && (
                            <Link
                              to={`/command/${eventId}/incidents/${qa.incidentId}`}
                              className={styles.openLink}
                            >
                              Linked Incident
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {settingsOpen && settingsDraft && canBroadcast && (
                <form onSubmit={handleSaveEmergencySettings} className={styles.qrsSettingsBox}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                    Venue Emergency Contacts & Nearest Vehicle Entry Gates
                  </div>

                  <div className={styles.qrsZoneGateList}>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-secondary)' }}>
                      <span>Venue Name</span>
                      <input
                        type="text"
                        required
                        value={settingsDraft.venueName}
                        onChange={(e) => setSettingsDraft({ ...settingsDraft, venueName: e.target.value })}
                        className={uiStyles.fieldInput}
                      />
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-secondary)' }}>
                      <span>Dispatch Address / Gate Landmark</span>
                      <input
                        type="text"
                        required
                        value={settingsDraft.venueAddress}
                        onChange={(e) => setSettingsDraft({ ...settingsDraft, venueAddress: e.target.value })}
                        className={uiStyles.fieldInput}
                      />
                    </label>
                  </div>

                  <div className={styles.qrsSettingsGrid}>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-secondary)' }}>
                      <span>Unified SOS</span>
                      <input
                        type="text"
                        required
                        value={settingsDraft.unifiedNumber}
                        onChange={(e) => setSettingsDraft({ ...settingsDraft, unifiedNumber: e.target.value })}
                        className={uiStyles.fieldInput}
                      />
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-secondary)' }}>
                      <span>Police Number</span>
                      <input
                        type="text"
                        required
                        value={settingsDraft.policeNumber}
                        onChange={(e) => setSettingsDraft({ ...settingsDraft, policeNumber: e.target.value })}
                        className={uiStyles.fieldInput}
                      />
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-secondary)' }}>
                      <span>Ambulance Number</span>
                      <input
                        type="text"
                        required
                        value={settingsDraft.ambulanceNumber}
                        onChange={(e) => setSettingsDraft({ ...settingsDraft, ambulanceNumber: e.target.value })}
                        className={uiStyles.fieldInput}
                      />
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-secondary)' }}>
                      <span>Fire Brigade Number</span>
                      <input
                        type="text"
                        required
                        value={settingsDraft.fireNumber}
                        onChange={(e) => setSettingsDraft({ ...settingsDraft, fireNumber: e.target.value })}
                        className={uiStyles.fieldInput}
                      />
                    </label>
                  </div>

                  {settingsDraft.zones.length > 0 && (
                    <div className={styles.qrsZoneGateList}>
                      {settingsDraft.zones.map((zg, idx) => (
                        <label
                          key={`${zg.zoneName}-${idx}`}
                          style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-secondary)' }}
                        >
                          <span>{zg.zoneName} — Vehicle Entry Gate</span>
                          <input
                            type="text"
                            required
                            value={zg.entryGate}
                            onChange={(e) => {
                              const nextZones = settingsDraft.zones.map((item, i) =>
                                i === idx ? { ...item, entryGate: e.target.value } : item
                              );
                              setSettingsDraft({ ...settingsDraft, zones: nextZones });
                            }}
                            className={uiStyles.fieldInput}
                          />
                        </label>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <span style={{ fontSize: 12, color: 'var(--status-ok-text)' }}>
                      {settingsMsg ?? ''}
                    </span>
                    <button
                      type="submit"
                      disabled={settingsSaving}
                      className={uiStyles.btnPrimary}
                    >
                      {settingsSaving ? 'Saving...' : 'Save Emergency Settings'}
                    </button>
                  </div>
                </form>
              )}
            </SpotlightCard>

            <SpotlightCard
              id="pending-verification"
              data-command-panel
              accent="teal"
              interactive={false}
              className={`${styles.panelCard} ${styles.qrsSpan}`}
            >
              <div className={styles.panelHeader}>
                <div>
                  <h2 className={styles.panelTitle}>
                    Task Proof Verification Gate ({pendingProofTasks.length})
                  </h2>
                  <p className={styles.panelSub}>
                    Zone Lead / Command review for Volunteer and Security completion proofs
                  </p>
                </div>
              </div>
              <div style={{ marginTop: 14 }}>
                <VerificationQueue
                  tasks={pendingProofTasks}
                  onVerify={handleVerifyTask}
                />
              </div>
            </SpotlightCard>

            <SpotlightCard
              id="active-alerts"
              data-command-panel
              accent="coral"
              interactive={false}
              className={`${styles.panelCard} ${styles.alertsSpan} ${alertsHighlighted ? styles.highlightRing : ''}`}
            >
              <div className={styles.panelHeader}>
                <h2 className={styles.panelTitle}>{en.command.alertsTitle}</h2>
                <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-secondary)' }}>
                  {alerts.length} active
                </span>
              </div>

              {loading ? (
                <div style={{ padding: '16px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className={uiStyles.skeleton} style={{ height: 52 }} />
                  <div className={uiStyles.skeleton} style={{ height: 52 }} />
                </div>
              ) : alerts.length === 0 ? (
                <div className={styles.emptyState}>
                  <CheckCircle2 size={28} style={{ color: 'var(--status-ok)' }} aria-hidden="true" />
                  <p>{en.command.noAlerts}</p>
                </div>
              ) : (
                <ul className={styles.alertList}>
                  <AnimatePresence initial={false}>
                    {alerts.map((alert) => (
                      <motion.li
                        key={alert.id}
                        layout={!shouldReduceMotion}
                        initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                        animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: 18 }}
                        transition={KINETIC_SPRING}
                        className={styles.alertItem}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <SeverityBadge
                              level={alert.severity === 'CRITICAL' ? 'CRITICAL' : 'WARN'}
                              label={humanizeEnum(alert.kind)}
                            />
                            {alert.repeatCount > 1 && (
                              <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-secondary)' }}>
                                ×{alert.repeatCount}
                              </span>
                            )}
                          </div>
                          <p style={{ marginTop: 6, fontSize: 13, lineHeight: 1.4, color: 'var(--text-primary)' }}>
                            {alert.message}
                          </p>
                          <div className="tabular-nums" style={{ marginTop: 4, fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-secondary)' }}>
                            {alert.zoneName ? `${alert.zoneName} · ` : ''}
                            {formatISTTimeOnly(alert.createdAt)} IST
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleAckAlert(alert.id)}
                          className={styles.alertAckBtn}
                        >
                          {en.command.acknowledge}
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </SpotlightCard>

            {/* Active Responders Roster */}
            <SpotlightCard data-command-panel accent="teal" interactive={false} className={`${styles.panelCard} ${styles.respondersSpan}`}>
              <div className={styles.panelHeader}>
                <h2 className={styles.panelTitle}>Active Responders</h2>
                <Users size={16} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
              </div>
              {activeResponders.length === 0 ? (
                <p className={styles.panelSub} style={{ marginTop: 12 }}>
                  No on-duty field responders found.
                </p>
              ) : (
                <div className={styles.responderList}>
                  {activeResponders.map((r) => (
                    <div key={r.id} className={styles.responderRow}>
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{r.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          {humanizeEnum(r.role)} · {r.zoneName ?? 'Venue-wide'}
                        </div>
                      </div>
                      <SeverityBadge level="NORMAL" label="On Duty" />
                    </div>
                  ))}
                </div>
              )}
            </SpotlightCard>

            {/* Broadcast Composer */}
            <SpotlightCard id="broadcast-composer" data-command-panel accent="coral" interactive={false} className={`${styles.panelCard} ${styles.broadcastSpan}`}>
              <div className={styles.panelHeader}>
                <h2 className={styles.panelTitle}>{en.command.broadcastTitle}</h2>
                <Radio size={16} style={{ color: 'var(--accent-coral)' }} aria-hidden="true" />
              </div>

              <div className={styles.broadcastSplit}>
                {canBroadcast ? (
                  <form onSubmit={handleSendBroadcast} className={styles.broadcastForm}>
                  <div className={styles.selectPair}>
                    <select
                      aria-label="Audience scope"
                      value={audienceType}
                      onChange={(e) => {
                        const val = e.target.value as 'ALL' | 'ROLE' | 'ZONE';
                        setAudienceType(val);
                        if (val === 'ROLE') setAudienceValue('SECURITY');
                        if (val === 'ZONE') setAudienceValue(zones[0]?.zoneId ?? '');
                      }}
                      className={uiStyles.fieldSelect}
                    >
                      <option value="ALL">All Event Staff</option>
                      <option value="ROLE">By Role</option>
                      <option value="ZONE">By Zone</option>
                    </select>

                    {audienceType === 'ROLE' && (
                      <select
                        aria-label="Target role"
                        value={audienceValue}
                        onChange={(e) => setAudienceValue(e.target.value)}
                        className={uiStyles.fieldSelect}
                      >
                        {Roles.map((r) => (
                          <option key={r} value={r}>
                            {humanizeEnum(r)}
                          </option>
                        ))}
                      </select>
                    )}

                    {audienceType === 'ZONE' && (
                      <select
                        aria-label="Target zone"
                        value={audienceValue}
                        onChange={(e) => setAudienceValue(e.target.value)}
                        className={uiStyles.fieldSelect}
                      >
                        {zones.map((z) => (
                          <option key={z.zoneId} value={z.zoneId}>
                            {z.zoneName}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div>
                    <textarea
                      rows={3}
                      maxLength={500}
                      required
                      value={broadcastMessage}
                      onChange={(e) => setBroadcastMessage(e.target.value)}
                      placeholder={en.command.broadcastPlaceholder}
                      className={uiStyles.fieldTextarea}
                    />
                    <div className={`${styles.broadcastFoot} tabular-nums`}>
                      <span>{broadcastMessage.length} / 500</span>
                      <MorphingActionButton
                        type="submit"
                        state={broadcastBtnState}
                        disabled={broadcastSending || !broadcastMessage.trim()}
                        idleLabel={en.command.sendBroadcast}
                        loadingLabel="Dispatching..."
                        successLabel="Dispatched"
                        errorLabel="Failed"
                        idleIcon={<Send size={13} aria-hidden="true" />}
                        className={uiStyles.btnPrimary}
                      />
                    </div>
                  </div>

                  {broadcastError && (
                    <p style={{ fontSize: 11, color: 'var(--sev-1)' }}>{broadcastError}</p>
                  )}
                  {broadcastSuccess && (
                    <p style={{ fontSize: 11, color: 'var(--status-ok)' }}>{broadcastSuccess}</p>
                  )}
                </form>
              ) : (
                  <p className={styles.panelSub}>
                    Broadcast sending is restricted to Event Directors and Command Operators.
                  </p>
                )}

                <div className={styles.dispatchList} data-lenis-prevent>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Recent Broadcast Dispatches
                  </div>
                  {broadcasts.length === 0 ? (
                    <p className={styles.panelSub}>No broadcasts sent yet.</p>
                  ) : (
                    broadcasts.slice(0, 6).map((b) => {
                      const waLinks = b.dispatches.filter(
                        (d) => d.channel === 'WHATSAPP_LINK' && d.payload?.url
                      );
                      return (
                        <div key={b.id} className={styles.dispatchItem}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-secondary)' }}>
                            <span style={{ fontWeight: 600 }}>
                              {b.audience} · {b.sentByName}
                            </span>
                            <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                              {formatISTTimeOnly(b.sentAt)} IST
                            </span>
                          </div>
                          <p style={{ marginTop: 4, color: 'var(--text-primary)' }}>{b.message}</p>
                          {waLinks.length > 0 && (
                            <div className={styles.waLinks}>
                              {waLinks.slice(0, 5).map((d) => (
                                <a
                                  key={d.id}
                                  href={d.payload.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={styles.waLink}
                                >
                                  <span>
                                    {en.command.whatsappOpen}: {d.userName}
                                  </span>
                                  <ExternalLink size={11} aria-hidden="true" />
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </SpotlightCard>
          </div>
        </div>

        {/* Swipeable Incident Detail Bottom Sheet */}
        <AnimatePresence>
          {selectedIncidentSheet && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedIncidentSheet(null)}
                className={styles.sheetBackdrop}
              />
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Incident quick detail"
                initial={shouldReduceMotion ? { opacity: 0 } : { y: '100%' }}
                animate={shouldReduceMotion ? { opacity: 1 } : { y: 0 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { y: '100%' }}
                transition={KINETIC_SPRING}
                drag={shouldReduceMotion ? false : 'y'}
                dragConstraints={{ top: 0 }}
                dragElastic={0.18}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 90 || info.velocity.y > 400) {
                    setSelectedIncidentSheet(null);
                  }
                }}
                className={styles.bottomSheet}
              >
                <div className={styles.dragHandle} aria-hidden="true" />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <SeverityBadge level={selectedIncidentSheet.severity} />
                  <button
                    type="button"
                    onClick={() => setSelectedIncidentSheet(null)}
                    aria-label="Close incident sheet"
                    className={uiStyles.btnGhost}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>

                <div>
                  <h3 className={styles.sheetTitle}>{selectedIncidentSheet.title}</h3>
                  <p className={styles.sheetMeta}>
                    {humanizeEnum(selectedIncidentSheet.type)} · {selectedIncidentSheet.zoneName} ·{' '}
                    {selectedIncidentSheet.assigneeName ?? humanizeEnum(selectedIncidentSheet.assignedTeam)}
                  </p>
                </div>

                <div className={`${styles.sheetMeta} tabular-nums`} style={{ fontFamily: 'var(--font-mono)' }}>
                  Status: {humanizeEnum(selectedIncidentSheet.status)} · SLA:{' '}
                  {selectedIncidentSheet.status === 'RESOLVED' || selectedIncidentSheet.status === 'CLOSED'
                    ? 'Done'
                    : formatCountdown(
                        selectedIncidentSheet.ackedAt
                          ? selectedIncidentSheet.resolveDueAt
                          : selectedIncidentSheet.ackDueAt,
                        nowMs
                      ).label}
                </div>

                <div className={styles.sheetActions}>
                  {selectedIncidentSheet.status === 'OPEN' && (
                    <button
                      type="button"
                      onClick={() => {
                        const id = selectedIncidentSheet.id;
                        setSelectedIncidentSheet(null);
                        void handleQuickAckIncident(id);
                      }}
                      className={uiStyles.btnPrimary}
                    >
                      Acknowledge
                    </button>
                  )}
                  <Link
                    to={`/command/${eventId}/incidents/${selectedIncidentSheet.id}`}
                    onClick={() => setSelectedIncidentSheet(null)}
                    className={uiStyles.btnGhost}
                  >
                    Open Full Case
                  </Link>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </AppShell>
  );
}
