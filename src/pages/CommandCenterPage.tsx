import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Grid2x2,
  LayoutPanelTop,
  Map as MapIcon,
  Radio,
  Send,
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
import { useThemeUI } from '../lib/theme-ui';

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

interface PendingTask {
  id: string;
  title: string;
  zoneName: string | null;
  phase: string;
  status: string;
  assigneeId: string | null;
  assigneeName: string | null;
  proofUrl: string | null;
  proofVerifiedAt: string | null;
  dueAt: string | null;
}

interface HistoryPoint {
  recordedAt: string;
  occupancyPct: number;
  count: number;
}

const BAND_META: Record<
  OccupancyBand,
  {
    label: string;
    textClass: string;
    barClass: string;
    borderClass: string;
    bgClass: string;
    Icon: any;
  }
> = {
  NORMAL: {
    label: 'Normal',
    textClass: 'text-[#10B981]',
    barClass: 'bg-[#10B981]',
    borderClass: 'border-[#26262c]',
    bgClass: 'bg-[#121215] hover:bg-[#1a1a1f]',
    Icon: CheckCircle2,
  },
  WARN: {
    label: 'Warn',
    textClass: 'text-[#F59E0B]',
    barClass: 'bg-[#F59E0B]',
    borderClass: 'border-[#F59E0B]/50',
    bgClass: 'bg-[#F59E0B]/10 hover:bg-[#F59E0B]/20',
    Icon: AlertTriangle,
  },
  CRITICAL: {
    label: 'Critical',
    textClass: 'text-[#EF4444]',
    barClass: 'bg-[#EF4444]',
    borderClass: 'border-[#EF4444]/60',
    bgClass: 'bg-[#EF4444]/10 hover:bg-[#EF4444]/20',
    Icon: AlertOctagon,
  },
  STALE: {
    label: en.command.staleLabel,
    textClass: 'text-slate-400',
    barClass: 'bg-slate-500',
    borderClass: 'border-[#26262c]',
    bgClass: 'bg-[#1a1a1f] hover:bg-[#26262c]/70',
    Icon: Clock,
  },
};

export default function CommandCenterPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user, getEventRole } = useAuth();
  const role = eventId ? getEventRole(eventId) : null;
  const canBroadcast = role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR';
  const canVerify =
    role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR' || role === 'ZONE_LEAD';
  const ui = useThemeUI();

  const [eventInfo, setEventInfo] = useState<EventInfo | null>(null);
  const [zones, setZones] = useState<ZoneCurrent[]>([]);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastItem[]>([]);
  const [pendingTasks, setPendingTasks] = useState<PendingTask[]>([]);
  const [overdueTasksCount, setOverdueTasksCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [zoneView, setZoneView] = useState<'map' | 'split' | 'grid'>('map');
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [zoneHistory, setZoneHistory] = useState<HistoryPoint[]>([]);
  const [incidentFilter, setIncidentFilter] = useState<'ALL' | 'OPEN' | 'SEV1' | 'ESCALATED'>('ALL');

  const [audienceType, setAudienceType] = useState<'ALL' | 'ROLE' | 'ZONE'>('ALL');
  const [audienceValue, setAudienceValue] = useState<string>('SECURITY');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);
  const [broadcastSuccess, setBroadcastSuccess] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    if (!eventId) return;
    try {
      const [evRes, crowdRes, incRes, alertRes, taskRes, bcRes] = await Promise.all([
        apiRequest<{ event: EventInfo }>(`/api/events/${eventId}`),
        apiRequest<{ zones: ZoneCurrent[] }>(`/api/events/${eventId}/crowd/current`),
        apiRequest<{ incidents: IncidentItem[] }>(`/api/events/${eventId}/incidents`),
        apiRequest<{ alerts: AlertItem[] }>(`/api/events/${eventId}/alerts?active=true`),
        apiRequest<{ tasks: PendingTask[] }>(`/api/events/${eventId}/tasks`),
        apiRequest<{ broadcasts: BroadcastItem[] }>(`/api/events/${eventId}/broadcasts`),
      ]);
      setEventInfo(evRes.event);
      setZones(crowdRes.zones);
      setIncidents(incRes.incidents);
      setAlerts(alertRes.alerts);
      setOverdueTasksCount(
        taskRes.tasks.filter(
          (t) =>
            Boolean(t.dueAt && new Date(t.dueAt).getTime() < Date.now() && t.status !== 'DONE')
        ).length
      );
      setPendingTasks(taskRes.tasks.filter((t) => t.status === 'PENDING_VERIFICATION'));
      setBroadcasts(bcRes.broadcasts);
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
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!eventId || !selectedZoneId) {
      setZoneHistory([]);
      return;
    }
    apiRequest<{ history: HistoryPoint[] }>(
      `/api/events/${eventId}/crowd/history?zoneId=${selectedZoneId}&minutes=60`
    )
      .then((res) => setZoneHistory(res.history))
      .catch(() => setZoneHistory([]));
  }, [eventId, selectedZoneId]);

  const handleRealtimeEvent = useCallback(
    (msg: RealtimeMessage) => {
      if (msg.type === 'crowd.updated') {
        const d = msg.data;
        setZones((prev) =>
          prev.map((z) =>
            z.zoneId === d.zoneId
              ? {
                ...z,
                count: d.count,
                occupancyPct: d.pct,
                band: d.band,
                suspect: Boolean(d.suspect),
                lastReadingAt: d.lastReadingAt ?? msg.at,
              }
              : z
          )
        );
        if (selectedZoneId && d.zoneId === selectedZoneId) {
          setZoneHistory((prev) => [
            ...prev.slice(-40),
            {
              recordedAt: d.lastReadingAt ?? msg.at,
              occupancyPct: d.pct,
              count: d.count,
            },
          ]);
        }
      } else if (msg.type === 'incident.created' || msg.type === 'incident.updated') {
        if (eventId) {
          apiRequest<{ incidents: IncidentItem[] }>(`/api/events/${eventId}/incidents`)
            .then((r) => setIncidents(r.incidents))
            .catch(() => undefined);
        }
      } else if (msg.type === 'alert.created') {
        const a = msg.data as AlertItem;
        setAlerts((prev) => {
          const exists = prev.some((item) => item.id === a.id);
          if (exists) {
            return prev.map((item) => (item.id === a.id ? { ...item, ...a } : item));
          }
          return [a, ...prev];
        });
      } else if (msg.type === 'alert.acked') {
        setAlerts((prev) => prev.filter((a) => a.id !== msg.data.alertId));
      } else if (msg.type === 'task.updated') {
        if (eventId) {
          apiRequest<{ tasks: PendingTask[] }>(`/api/events/${eventId}/tasks`)
            .then((r) => {
              setOverdueTasksCount(
                r.tasks.filter(
                  (t) =>
                    Boolean(
                      t.dueAt && new Date(t.dueAt).getTime() < Date.now() && t.status !== 'DONE'
                    )
                  ).length
              );
              setPendingTasks(r.tasks.filter((t) => t.status === 'PENDING_VERIFICATION'));
            })
            .catch(() => undefined);
        }
      } else if (msg.type === 'broadcast.created') {
        if (eventId) {
          apiRequest<{ broadcasts: BroadcastItem[] }>(`/api/events/${eventId}/broadcasts`)
            .then((r) => setBroadcasts(r.broadcasts))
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
      if (incidentFilter === 'ESCALATED') {
        return inc.escalated && inc.status !== 'CLOSED';
      }
      return true;
    });
  }, [incidents, incidentFilter]);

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

  const handleAckAlert = async (alertId: string) => {
    try {
      await apiRequest(`/api/alerts/${alertId}/ack`, { method: 'POST' });
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
    } catch {
      void fetchAll();
    }
  };

  const handleQuickAckIncident = async (incidentId: string) => {
    try {
      await apiRequest(`/api/incidents/${incidentId}/ack`, { method: 'POST' });
      if (eventId) {
        const r = await apiRequest<{ incidents: IncidentItem[] }>(
          `/api/events/${eventId}/incidents`
        );
        setIncidents(r.incidents);
      }
    } catch {
      void fetchAll();
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId || !broadcastMessage.trim()) return;
    setBroadcastSending(true);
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
      setBroadcastSuccess(`Broadcast sent to ${audience}.`);
      setBroadcasts((prev) => [res.broadcast, ...prev.filter((b) => b.id !== res.broadcast.id)]);
    } catch (err) {
      setBroadcastError(err instanceof ApiError ? err.message : 'Failed to send broadcast.');
    } finally {
      setBroadcastSending(false);
    }
  };

  const handleVerifyTask = async (taskId: string, action: 'verify' | 'reject') => {
    try {
      await apiRequest(`/api/tasks/${taskId}/verify`, {
        method: 'POST',
        body: { action },
      });
      setPendingTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch {
      void fetchAll();
    }
  };

  if (!eventId) return null;

  return (
    <AppShell eventId={eventId}>
      <div className="space-y-6">
        {/* Page Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className={`font-display text-2xl sm:text-[28px] font-bold ${ui.textPrimary} tracking-tight text-balance`}>
              {eventInfo?.name ? formatEventName(eventInfo.name) : en.command.title}
            </h1>
            <p className={`font-body text-sm ${ui.textMuted} mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1`}>
              <span>{eventInfo?.venue ?? 'Live Operations'}</span>
              <span className="w-px h-3.5 bg-[#CBD5E1]" aria-hidden="true" />
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${connected ? ui.dotLive : 'bg-[#F59E0B] animate-pulse'}`}
                  aria-hidden="true"
                />
                <span className={connected ? 'text-[#10B981] font-medium' : 'text-[#F59E0B] font-medium'}>
                  {connected ? 'Live stream active' : 'Reconnecting stream...'}
                </span>
              </span>
            </p>
          </div>
          <div className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl ${ui.surface} font-mono tabular-nums text-sm`}>
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">IST</span>
            <span className={`${ui.textPrimary} font-semibold`}>{formatISTTimeOnly(new Date(nowMs))}</span>
          </div>
        </header>

        {error && (
          <div className="p-4 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/20 text-sm text-rose-200 flex items-center justify-between gap-4">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void fetchAll()}
              className="px-3 py-1.5 rounded-md bg-[#121215] border border-[#EF4444]/30 text-xs font-medium text-rose-200 hover:bg-[#1a1a1f] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-rose-400"
            >
              {en.common.retry}
            </button>
          </div>
        )}

        {/* 6-Column KPI Strip */}
        <section
          aria-label="Key Performance Indicators"
          className={`rounded-2xl overflow-hidden grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 ${ui.kpiStrip}`}
        >
          {[
            {
              label: en.command.kpi.openIncidents,
              value: kpis.openIncidents,
              danger: kpis.openIncidents > 0,
              onClick: () => {
                setIncidentFilter('OPEN');
                document.getElementById('command-incidents')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              },
            },
            {
              label: en.command.kpi.sev1Open,
              value: kpis.sev1Open,
              danger: kpis.sev1Open > 0,
              onClick: () => {
                setIncidentFilter('SEV1');
                document.getElementById('command-incidents')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              },
            },
            {
              label: en.command.kpi.slaBreaches,
              value: kpis.slaBreaches,
              danger: kpis.slaBreaches > 0,
              onClick: () => {
                setIncidentFilter('OPEN');
                document.getElementById('command-incidents')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              },
            },
            {
              label: en.command.kpi.overdueTasks,
              value: kpis.overdueTasks,
              warn: kpis.overdueTasks > 0,
              to: `/plan/${eventId}`,
            },
            {
              label: en.command.kpi.criticalZones,
              value: kpis.criticalZones,
              danger: kpis.criticalZones > 0,
              onClick: () => {
                setZoneView('grid');
                document.getElementById('command-zones')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              },
            },
            {
              label: en.command.kpi.activeAlerts,
              value: kpis.activeAlerts,
              warn: kpis.activeAlerts > 0,
              onClick: () => {
                document.getElementById('command-alerts')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              },
            },
          ].map((kpi) => {
            const valueColor = kpi.danger
              ? 'text-[#EF4444]'
              : kpi.warn
                ? 'text-[#F59E0B]'
                : ui.kpiValue;
            const dotColor = kpi.danger
              ? ui.kpiDotDanger
              : kpi.warn
                ? ui.kpiDotWarn
                : ui.kpiDotNeutral;
            const tileClasses = `w-full text-left px-5 py-4 flex flex-col justify-between gap-2 ${ui.surfaceHover} transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset ${ui.isLight ? 'focus-visible:ring-[#219EBC]' : 'focus-visible:ring-[#f4f4f5]/40'}`;
            const content = (
              <>
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className={`font-body text-[11px] font-medium uppercase tracking-wider ${ui.kpiLabel}`}>
                    {kpi.label}
                  </span>
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} aria-hidden="true" />
                </div>
                <div className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight ${valueColor}`}>
                  {loading ? '—' : kpi.value}
                </div>
              </>
            );
            return kpi.to ? (
              <Link key={kpi.label} to={kpi.to} className={tileClasses}>
                {content}
              </Link>
            ) : (
              <button key={kpi.label} type="button" onClick={kpi.onClick} className={tileClasses}>
                {content}
              </button>
            );
          })}
        </section>

        {/* Pending Task Verification — seniors verify photo proof before tasks close */}
        {canVerify && pendingTasks.length > 0 && (
          <section className={`rounded-2xl p-6 sm:p-8 ${ui.surface}`}>
            <div className={`flex items-center justify-between gap-3 pb-4 border-b ${ui.border}`}>
              <div>
                <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>
                  Pending Task Verification
                </h2>
                <p className={`text-xs ${ui.textMuted} mt-0.5`}>
                  Review photo proof and verify or return to the assignee.
                </p>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FB8500]/10 border border-[#FB8500]/20 text-[#FB8500]`}
              >
                {pendingTasks.length} awaiting
              </span>
            </div>
            <ul className={`divide-y ${ui.divider}`}>
              {pendingTasks.map((t) => (
                <li key={t.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-semibold ${ui.textPrimary} truncate`}
                          title={t.title}
                        >
                          {t.title}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          ui.isLight
                            ? 'bg-[#FB8500]/20 border-[#FB8500]/40 text-[#92400E]'
                            : 'bg-[#FB8500]/20 border-[#FB8500]/40 text-[#FB8500]'
                        }`}>
                          Pending
                        </span>
                      </div>
                      <div className={`text-xs ${ui.textMuted}`}>
                        {t.assigneeName ?? 'Unassigned'} ·
                        {t.zoneName ?? 'Venue-wide'} · {humanizeEnum(t.phase)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 sm:shrink-0">
                      {t.proofUrl && (
                        <img
                          src={t.proofUrl}
                          alt="Proof"
                          className="w-12 h-12 rounded-lg object-cover border border-white/10"
                        />
                      )}
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleVerifyTask(t.id, 'verify')}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white bg-[#10B981] hover:bg-emerald-600 active:scale-[0.98] transition-all shrink-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Verify
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleVerifyTask(t.id, 'reject')}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#EF4444] border border-[#EF4444]/30 hover:bg-[#EF4444]/10 active:scale-[0.98] transition-all shrink-0"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          Reject
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Main 2-Column Operations Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Zones + Incident Feed */}
          <div className="lg:col-span-7 space-y-6">
            {/* Venue Zones */}
            <section id="command-zones" className={`scroll-mt-20 ${ui.surface} p-6 sm:p-8`}>
              <div className={`flex flex-wrap items-center justify-between gap-3 pb-4 border-b ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'}`}>
                <div>
                  <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>
                    {en.command.zonesTitle}
                  </h2>
                  <p className={`font-body text-xs ${ui.textMuted} mt-0.5`}>
                    Click any zone to inspect occupancy trend and recent incidents
                  </p>
                </div>

                <div className={`inline-flex items-center gap-1 p-1 rounded-xl border ${ui.isLight ? 'bg-[#8ECAE6]/15 border-[#023047]/15' : 'bg-[#1a1a1f] border-[#26262c]'}`}>
                  <button
                    type="button"
                    onClick={() => setZoneView('map')}
                    className={`inline-flex items-center gap-1.5 px-3 py-3 text-xs font-medium rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--color-kinetix-cyan)] ${
                      zoneView === 'map'
                        ? ui.isLight
                          ? 'bg-[#023047] kw-white font-semibold shadow-sm'
                          : 'bg-[#f4f4f5] text-[#0a0a0c] font-semibold'
                        : `${ui.textMuted} ${ui.hover}`
                    }`}
                  >
                    <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{en.command.mapView}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoneView('split')}
                    className={`inline-flex items-center gap-1.5 px-3 py-3 text-xs font-medium rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--color-kinetix-cyan)] ${
                      zoneView === 'split'
                        ? ui.isLight
                          ? 'bg-[#023047] kw-white font-semibold shadow-sm'
                          : 'bg-[#f4f4f5] text-[#0a0a0c] font-semibold'
                        : `${ui.textMuted} ${ui.hover}`
                    }`}
                  >
                    <LayoutPanelTop className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Split</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoneView('grid')}
                    className={`inline-flex items-center gap-1.5 px-3 py-3 text-xs font-medium rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--color-kinetix-cyan)] ${
                      zoneView === 'grid'
                        ? ui.isLight
                          ? 'bg-[#023047] kw-white font-semibold shadow-sm'
                          : 'bg-[#f4f4f5] text-[#0a0a0c] font-semibold'
                        : `${ui.textMuted} ${ui.hover}`
                    }`}
                  >
                    <Grid2x2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{en.command.gridView}</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-4">
                {loading ? (
                  <div style={{ height: '420px' }} className={`rounded-xl ${ui.skeleton}`} />
                ) : (
                  <>
                    {(zoneView === 'map' || zoneView === 'split') && (
                      <Suspense
                        fallback={
                          <div style={{ height: zoneView === 'split' ? '320px' : '420px' }} className={`rounded-xl ${ui.surfaceSoft} flex items-center justify-center text-sm ${ui.textMuted}`}>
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
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                        {zones.map((z) => {
                          const meta = BAND_META[z.band] ?? BAND_META.STALE;
                          const Icon = meta.Icon;
                          const isSelected = z.zoneId === selectedZoneId;
                          return (
                            <button
                              key={z.zoneId}
                              type="button"
                              onClick={() => setSelectedZoneId(isSelected ? null : z.zoneId)}
                              className={`text-left p-4 rounded-xl border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--color-kinetix-cyan)] ${
                                isSelected
                                  ? ui.isLight
                                    ? 'border-[#219EBC] bg-[#8ECAE6]/20 shadow-sm'
                                    : 'border-[#f4f4f5] bg-[#1a1a1f]'
                                  : `${meta.borderClass} ${meta.bgClass} ${ui.isLight ? 'hover:border-[#219EBC]/40' : 'hover:border-white/20'}`
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className={`font-body text-sm font-medium ${ui.textPrimary} truncate`}>
                                  {z.zoneName}
                                </span>
                                <span className="font-mono text-sm font-semibold text-slate-100 shrink-0 tabular-nums">
                                  {z.band === 'STALE' ? '—' : `${Math.round(z.occupancyPct)}%`}
                                </span>
                              </div>

                              <div className="mt-2.5 w-full h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                                <div className={`h-full ${meta.barClass}`} style={{ width: `${Math.min(100, Math.max(0, z.occupancyPct))}%` }} />
                              </div>

                              <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                                <span className={`inline-flex items-center gap-1 font-medium ${meta.textClass}`}>
                                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span>{meta.label}</span>
                                </span>
                                <span className="font-mono tabular-nums text-slate-400">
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

              {/* Zone Inspection Drawer */}
              {selectedZone && (
                <div className={`mt-4 pt-4 border-t ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'}`}>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div>
                      <h3 className={`font-body text-sm font-semibold ${ui.textPrimary}`}>
                        {selectedZone.zoneName} — Occupancy Trend (60 min)
                      </h3>
                      <p className={`font-mono text-[10px] ${ui.textMuted} tabular-nums`}>
                        {selectedZone.count} / {selectedZone.capacity} ({selectedZone.occupancyPct}%) · Updated {formatISTTimeOnly(selectedZone.lastReadingAt)} IST
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedZoneId(null)}
                      className={`p-1.5 ${ui.textMuted} ${ui.isLight ? 'hover:text-[#023047]' : 'hover:text-slate-100'} rounded-md cursor-pointer transition-colors`}
                      aria-label="Close zone details"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="h-36 w-full">
                    {zoneHistory.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={zoneHistory.map((h) => ({
                            time: formatISTTimeOnly(h.recordedAt),
                            pct: h.occupancyPct,
                          }))}
                        >
                          <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#71717a' }} stroke="#26262c" />
                          <YAxis domain={[0, 110]} tick={{ fontSize: 10, fill: '#71717a' }} stroke="#26262c" unit="%" />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#121215',
                              borderColor: '#26262c',
                              color: '#f4f4f5',
                              fontSize: '12px',
                            }}
                          />
                          <Area type="monotone" dataKey="pct" stroke="#e4e4e7" fill="#a1a1aa" fillOpacity={0.16} strokeWidth={2} />
                        </AreaChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className={`h-full flex items-center justify-center text-xs ${ui.textMuted} rounded-xl border ${ui.isLight ? 'bg-white border-[#E2E8F0]' : 'bg-[#1a1a1f] border-[#26262c]'}`}>
                        No readings recorded in the last 60 minutes.
                      </div>
                    )}
                  </div>

                  <div className="mt-4">
                    <div className={`font-body text-xs font-medium ${ui.textBody} mb-1.5`}>
                      Recent Incidents in {selectedZone.zoneName}
                    </div>
                    {selectedZoneIncidents.length === 0 ? (
                      <p className={`py-2 text-xs ${ui.textMuted}`}>No incidents logged for this zone.</p>
                    ) : (
                      <ul className={`divide-y ${ui.divider} text-xs`}>
                        {selectedZoneIncidents.map((inc) => (
                          <li key={inc.id} className="py-1.5 flex items-center justify-between gap-2">
                            <Link
                              to={`/command/${eventId}/incidents/${inc.id}`}
                              className={`${ui.isLight ? 'text-[#219EBC]' : 'text-[#f4f4f5]'} hover:underline font-medium truncate`}
                            >
                              {inc.severity} · {inc.title}
                            </Link>
                            <span className={`font-mono tabular-nums ${ui.textMuted}`}>{humanizeEnum(inc.status)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Incident Feed */}
            <section id="command-incidents" className={`scroll-mt-20 ${ui.surface} p-6 sm:p-8`}>
              <div className={`flex flex-wrap items-center justify-between gap-3 pb-4 border-b ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'}`}>
                <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>
                  {en.command.incidentFeedTitle}
                </h2>

                <div className={`inline-flex items-center gap-1 p-1 rounded-xl border ${ui.isLight ? 'bg-[#8ECAE6]/15 border-[#023047]/15' : 'bg-[#1a1a1f] border-[#26262c]'}`}>
                  {(['ALL', 'OPEN', 'SEV1', 'ESCALATED'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setIncidentFilter(tab)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--color-kinetix-cyan)] ${
                        incidentFilter === tab
                          ? ui.isLight
                            ? 'bg-[#023047] kw-white font-semibold shadow-sm'
                            : 'bg-[#f4f4f5] text-[#0a0a0c] font-semibold'
                          : `${ui.textMuted} ${ui.hover}`
                      }`}
                    >
                      {tab === 'ALL' ? 'All' : tab === 'OPEN' ? 'Active' : tab === 'SEV1' ? 'Sev-1' : 'Escalated'}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <div className="py-6 space-y-2.5">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className={`h-12 rounded-xl ${ui.skeleton}`} />
                  ))}
                </div>
              ) : filteredIncidents.length === 0 ? (
                <div className="py-10 flex flex-col items-center justify-center text-center">
                  <CheckCircle2 className="w-8 h-8 text-slate-600 mb-2" aria-hidden="true" />
                  <p className={`font-body text-sm ${ui.textMuted}`}>{en.command.noIncidents}</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className={`border-b ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'} text-[10px] font-medium ${ui.textMuted} tracking-wider uppercase`}>
                        <th className="py-3 pr-3">Severity</th>
                        <th className="py-3 pr-3">Incident</th>
                        <th className="py-3 pr-3">Status</th>
                        <th className="py-3 pr-3 text-right">SLA Timer</th>
                        <th className="py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${ui.divider}`}>
                      {filteredIncidents.map((inc) => {
                        const isResolved = inc.status === 'RESOLVED' || inc.status === 'CLOSED';
                        const targetIso = inc.ackedAt ? inc.resolveDueAt : inc.ackDueAt;
                        const countdown = isResolved ? { label: 'Done', overdue: false } : formatCountdown(targetIso, nowMs);

                        return (
                          <tr key={inc.id} className={`${ui.surfaceHover} transition-colors`}>
                            <td className="py-3 pr-3 align-top whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1 font-semibold text-[10px] font-mono ${inc.severity === 'SEV1' ? 'text-[#EF4444]' : inc.severity === 'SEV2' ? 'text-[#F59E0B]' : ui.textMuted}`}>
                                {inc.severity === 'SEV1' ? (
                                  <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span className="tabular-nums">{inc.severity}</span>
                              </span>
                            </td>

                            <td className="py-3 pr-3 align-top">
                              <Link
                                to={`/command/${eventId}/incidents/${inc.id}`}
                                className={`font-medium ${ui.textPrimary} ${ui.isLight ? 'hover:text-[#219EBC]' : 'hover:text-[#f4f4f5]'} hover:underline block`}
                              >
                                {inc.title}
                              </Link>
                              <div className={`mt-0.5 text-[10px] ${ui.textMuted} tabular-nums`}>
                                {humanizeEnum(inc.type)} · {inc.zoneName} · {inc.assigneeName ?? humanizeEnum(inc.assignedTeam)}
                              </div>
                            </td>

                            <td className="py-3 pr-3 align-top whitespace-nowrap text-[10px]">
                              <div className={`font-medium ${inc.status === 'RESOLVED' || inc.status === 'CLOSED' ? 'text-[#10B981]' : inc.status === 'IN_PROGRESS' ? (ui.isLight ? 'text-[#219EBC]' : 'text-[#f4f4f5]') : ui.textSecondary}`}>
                                {humanizeEnum(inc.status)}
                              </div>
                              {inc.escalated && (
                                <div className="text-[#EF4444] font-semibold mt-0.5 tabular-nums">Escalated L{inc.escalationLevel}</div>
                              )}
                            </td>

                            <td className="py-3 pr-3 align-top text-right whitespace-nowrap font-mono tabular-nums text-[10px]">
                              <div className={countdown.overdue && !isResolved ? 'text-[#EF4444] font-bold' : isResolved ? 'text-[#10B981] font-medium' : `${ui.textPrimary} font-medium`}>
                                {countdown.label}
                              </div>
                              <div className={`text-[9px] ${ui.textMuted}`}>
                                {isResolved ? 'Closed/Resolved' : inc.ackedAt ? 'Resolve SLA' : 'Ack SLA'}
                              </div>
                            </td>

                            <td className="py-3 align-top text-right whitespace-nowrap">
                              {inc.status === 'OPEN' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleQuickAckIncident(inc.id)}
                                  className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${ui.btnPrimary} transition-all duration-150 ease-state-change cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--color-kinetix-cyan)]`}
                                >
                                  Ack
                                </button>
                              ) : (
                                <Link
                                  to={`/command/${eventId}/incidents/${inc.id}`}
                                  className={`text-[10px] font-semibold hover:underline ${ui.isLight ? 'text-[#219EBC]' : 'text-[#f4f4f5]'}`}
                                >
                                  Open
                                </Link>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Active Alerts + Broadcast Composer */}
          <div className="lg:col-span-5 space-y-6">
            {/* Active Alerts */}
            <section id="command-alerts" className={`scroll-mt-20 ${ui.surface} p-6 sm:p-8`}>
              <div className={`flex items-center justify-between gap-2 pb-3 border-b ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'}`}>
                <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>{en.command.alertsTitle}</h2>
                <span className={`font-mono tabular-nums text-[10px] ${ui.textMuted}`}>{alerts.length} active</span>
              </div>

              {loading ? (
                <div className="py-4 space-y-2">
                  <div className={`h-14 rounded-xl ${ui.skeleton}`} />
                  <div className={`h-14 rounded-xl ${ui.skeleton}`} />
                </div>
              ) : alerts.length === 0 ? (
                <div className="py-10 flex flex-col items-center justify-center text-center">
                  <CheckCircle2 className="w-8 h-8 text-[#10B981] mb-2" aria-hidden="true" />
                  <p className={`font-body text-sm ${ui.textSecondary}`}>{en.command.noAlerts}</p>
                </div>
              ) : (
                <ul className={`divide-y ${ui.divider} mt-2`}>
                  {alerts.map((alert) => (
                    <li key={alert.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                          {alert.severity === 'CRITICAL' ? (
                            <AlertOctagon className="w-3.5 h-3.5 text-[#EF4444] shrink-0" aria-hidden="true" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
                          )}
                          <span className={alert.severity === 'CRITICAL' ? 'text-[#EF4444]' : 'text-[#F59E0B]'}>
                            {humanizeEnum(alert.kind)}
                          </span>
                          {alert.repeatCount > 1 && (
                            <span className={`font-mono tabular-nums ${ui.textMuted}`}>· ×{alert.repeatCount}</span>
                          )}
                        </div>
                        <p className={`mt-1 text-sm ${ui.textSecondary} leading-snug`}>{alert.message}</p>
                        <div className={`mt-1 text-[10px] ${ui.textMuted} font-mono tabular-nums`}>
                          {alert.zoneName ? `${alert.zoneName} · ` : ''}
                          {formatISTTimeOnly(alert.createdAt)} IST
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleAckAlert(alert.id)}
                        className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold tracking-tight transition-all duration-150 cursor-pointer shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--color-kinetix-cyan)] ${
                          ui.isLight
                            ? 'bg-[#FFFFFF] border-[#219EBC]/45 text-[#023047] shadow-sm hover:bg-[#023047] hover:text-[#FFFFFF] hover:border-[#023047]'
                            : 'bg-[#1a1a1f] border-[#26262c] text-[#e4e4e7] hover:bg-[#26262c] hover:border-[#3f3f46] hover:text-[#f4f4f5]'
                        }`}
                      >
                        {en.command.acknowledge}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Broadcast Composer & WhatsApp Deep-Links */}
            <section className={`${ui.surface} p-6 sm:p-8`}>
              <div className={`flex items-center justify-between gap-2 pb-3 border-b ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'}`}>
                <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>{en.command.broadcastTitle}</h2>
                <Radio className={`w-4 h-4 ${ui.isLight ? 'text-[#219EBC]' : 'text-[#f4f4f5]'}`} aria-hidden="true" />
              </div>

              {canBroadcast ? (
                <form onSubmit={handleSendBroadcast} className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      aria-label="Audience scope"
                      value={audienceType}
                      onChange={(e) => {
                        const val = e.target.value as 'ALL' | 'ROLE' | 'ZONE';
                        setAudienceType(val);
                        if (val === 'ROLE') setAudienceValue('SECURITY');
                        if (val === 'ZONE') setAudienceValue(zones[0]?.zoneId ?? '');
                      }}
                      className={`h-10 px-3 text-xs rounded-md ${ui.input} focus:outline-none transition-colors`}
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
                        className={`h-10 px-3 text-xs rounded-md ${ui.input} focus:outline-none transition-colors`}
                      >
                        {Roles.map((r) => (
                          <option key={r} value={r}>{humanizeEnum(r)}</option>
                        ))}
                      </select>
                    )}

                    {audienceType === 'ZONE' && (
                      <select
                        aria-label="Target zone"
                        value={audienceValue}
                        onChange={(e) => setAudienceValue(e.target.value)}
                        className={`h-10 px-3 text-xs rounded-md ${ui.input} focus:outline-none transition-colors`}
                      >
                        {zones.map((z) => (
                          <option key={z.zoneId} value={z.zoneId}>{z.zoneName}</option>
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
                      className={`w-full p-3 text-sm rounded-md ${ui.input} ${ui.inputPlaceholder} focus:outline-none transition-colors`}
                    />
                    <div className={`mt-1.5 flex items-center justify-between text-xs ${ui.textMuted} tabular-nums`}>
                      <span>{broadcastMessage.length} / 500</span>
                      <button
                        type="submit"
                        disabled={broadcastSending || !broadcastMessage.trim()}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md ${ui.btnPrimary} text-xs font-bold transition-all duration-150 ease-state-change disabled:opacity-60 disabled:cursor-not-allowed disabled:shadow-none cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--color-kinetix-cyan)]`}
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{en.command.sendBroadcast}</span>
                      </button>
                    </div>
                  </div>

                  {broadcastError && (
                    <p className="text-[10px] text-[#EF4444] font-medium tabular-nums">{broadcastError}</p>
                  )}
                  {broadcastSuccess && (
                    <p className="text-[10px] text-[#10B981] font-medium tabular-nums">{broadcastSuccess}</p>
                  )}
                </form>
              ) : (
                <p className={`mt-3 text-[10px] ${ui.textMuted} tabular-nums`}>
                  Broadcast sending is restricted to Event Directors and Command Operators.
                </p>
              )}

              {/* Recent Broadcasts & Manual WhatsApp Links */}
              <div className={`mt-5 pt-4 border-t ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'}`}>
                <h3 className={`font-body text-[10px] font-semibold ${ui.textBody} mb-2 tracking-tight`}>
                  Recent Broadcast Dispatches
                </h3>
                {broadcasts.length === 0 ? (
                  <p className={`text-[10px] ${ui.textMuted} tabular-nums`}>No broadcasts sent yet.</p>
                ) : (
                  <ul className="space-y-3 max-h-72 overflow-y-auto pr-1">
                    {broadcasts.slice(0, 6).map((b) => {
                      const waLinks = b.dispatches.filter((d) => d.channel === 'WHATSAPP_LINK' && d.payload?.url);
                      return (
                        <li key={b.id} className={`pb-3 border-b ${ui.isLight ? 'border-[#E2E8F0]/50' : 'border-white/10'} last:border-b-0`}>
                          <div className={`flex items-center justify-between gap-2 text-[10px] ${ui.textMuted}`}>
                            <span className={`font-medium ${ui.textSecondary}`}>{b.audience} · {b.sentByName}</span>
                            <span className="font-mono tabular-nums">{formatISTTimeOnly(b.sentAt)} IST</span>
                          </div>
                          <p className={`mt-1 text-sm ${ui.textPrimary}`}>{b.message}</p>
                          {waLinks.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                              {waLinks.slice(0, 5).map((d) => (
                                <a
                                  key={d.id}
                                  href={d.payload.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] font-medium text-[#10B981] hover:underline"
                                >
                                  <span>{en.command.whatsappOpen}: {d.userName}</span>
                                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                </a>
                              ))}
                              {waLinks.length > 5 && (
                                <span className={`text-[10px] ${ui.textMuted}`}>+{waLinks.length - 5} more</span>
                              )}
                            </div>
                          )}
                        </li>
                      )
                    })})
                  </ul>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
