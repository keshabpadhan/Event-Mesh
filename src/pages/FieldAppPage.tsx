import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  Ambulance,
  Bell,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Clock,
  Flame,
  HeartPulse,
  HelpCircle,
  MapPin,
  Radio,
  Shield,
  Square,
  Store,
  UserSearch,
  Users,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { useEventStream, RealtimeMessage } from '../hooks/useEventStream';
import { IncidentType, OccupancyBand, Severity } from '../lib/enums';
import { formatISTTimeOnly, humanizeEnum } from '../lib/format';
import en from '../lib/i18n/en.json';
import { useThemeUI } from '../lib/theme-ui';

const OFFLINE_QUEUE_KEY = 'ieoir_offline_incident_queue';

interface QueuedIncident {
  localId: string;
  eventId: string;
  type: IncidentType;
  severity: Severity;
  zoneId: string;
  title: string;
  description: string;
  createdAt: string;
}

interface ZoneStatus {
  zoneId: string;
  zoneName: string;
  capacity: number;
  count: number;
  occupancyPct: number;
  band: OccupancyBand;
  lat: number | null;
  lng: number | null;
  lastReadingAt: string | null;
}

interface FieldTask {
  id: string;
  title: string;
  phase: string;
  zoneName: string | null;
  status: string;
  assigneeId: string | null;
  overdue: boolean;
  proofUrl?: string;
  proofVerifiedAt?: string | null;
}

interface FieldIncident {
  id: string;
  title: string;
  type: string;
  severity: Severity;
  status: string;
  zoneName: string;
  assigneeId: string | null;
}

interface FieldBroadcast {
  id: string;
  audience: string;
  message: string;
  sentByName: string;
  sentAt: string;
  dispatches?: Array<{ userId: string }>;
}

const INCIDENT_TYPE_OPTIONS: Array<{
  type: IncidentType;
  label: string;
  Icon: any;
  activeCls: string;
  accentText: string;
}> = [
    {
      type: 'MEDICAL',
      label: 'Medical',
      Icon: HeartPulse,
      activeCls: 'bg-[#EF4444] kw-white border-[#EF4444]',
      accentText: 'text-[#EF4444]',
    },
    {
      type: 'CROWD_SURGE',
      label: 'Crowd Surge',
      Icon: Users,
      activeCls: 'bg-[#F59E0B] text-[#0a0a0c] border-[#F59E0B]',
      accentText: 'text-[#F59E0B]',
    },
    {
      type: 'STAMPEDE_RISK',
      label: 'Stampede Risk',
      Icon: AlertOctagon,
      activeCls: 'bg-[#EF4444] kw-white border-[#EF4444]',
      accentText: 'text-[#EF4444]',
    },
    {
      type: 'FIGHT_OR_SECURITY',
      label: 'Security',
      Icon: Shield,
      activeCls: 'bg-[#3B82F6] kw-white border-[#3B82F6]',
      accentText: 'text-[#3B82F6]',
    },
    {
      type: 'FIRE_OR_SMOKE',
      label: 'Fire / Smoke',
      Icon: Flame,
      activeCls: 'bg-[#F59E0B] text-[#0a0a0c] border-[#F59E0B]',
      accentText: 'text-[#F59E0B]',
    },
    {
      type: 'LOST_PERSON',
      label: 'Lost Person',
      Icon: UserSearch,
      activeCls: 'bg-[#1E3A8A] kw-white border-[#1E3A8A]',
      accentText: 'text-[#1E3A8A]',
    },
    {
      type: 'VENDOR_ISSUE',
      label: 'Vendor Issue',
      Icon: Store,
      activeCls: 'bg-[#8B5CF6] kw-white border-[#8B5CF6]',
      accentText: 'text-[#8B5CF6]',
    },
    {
      type: 'INFRASTRUCTURE',
      label: 'Infrastructure',
      Icon: Wrench,
      activeCls: 'bg-[#F59E0B] text-[#0a0a0c] border-[#F59E0B]',
      accentText: 'text-[#F59E0B]',
    },
    {
      type: 'OTHER',
      label: 'Other',
      Icon: HelpCircle,
      activeCls: 'bg-[#f4f4f5] text-[#0a0a0c] border-[#f4f4f5]',
      accentText: 'text-[#a1a1aa]',
    },
  ];

export default function FieldAppPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user, logout, getEventRole } = useAuth();
  const navigate = useNavigate();
  const role = eventId ? getEventRole(eventId) : null;

  const canSubmitCrowd =
    role === 'EVENT_DIRECTOR' ||
    role === 'COMMAND_OPERATOR' ||
    role === 'ZONE_LEAD' ||
    role === 'SECURITY';

  const canSeeEmergencyContacts =
    role === 'EVENT_DIRECTOR' ||
    role === 'COMMAND_OPERATOR' ||
    role === 'ZONE_LEAD' ||
    role === 'SECURITY' ||
    role === 'MEDICAL' ||
    role === 'VOLUNTEER';

  const [activeTab, setActiveTab] = useState<'board' | 'report' | 'crowd'>('board');
  const ui = useThemeUI();
  const [zones, setZones] = useState<ZoneStatus[]>([]);
  const [tasks, setTasks] = useState<FieldTask[]>([]);
  const [incidents, setIncidents] = useState<FieldIncident[]>([]);
  const [broadcasts, setBroadcasts] = useState<FieldBroadcast[]>([]);
  const [loading, setLoading] = useState(true);

  const [incType, setIncType] = useState<IncidentType>('MEDICAL');
  const [incSeverity, setIncSeverity] = useState<Severity>('SEV2');
  const [incZoneId, setIncZoneId] = useState<string>('');
  const [incTitle, setIncTitle] = useState('');
  const [incDesc, setIncDesc] = useState('');
  const [reportBanner, setReportBanner] = useState<{
    kind: 'ok' | 'offline' | 'err';
    text: string;
  } | null>(null);
  const [queuedCount, setQueuedCount] = useState<number>(() => readOfflineQueue().length);

  const [crowdZoneId, setCrowdZoneId] = useState<string>('');
  const [crowdCount, setCrowdCount] = useState<number>(0);
  const [crowdSavedAt, setCrowdSavedAt] = useState<string | null>(null);
  const [crowdStatusMsg, setCrowdStatusMsg] = useState<string | null>(null);

  const [quickZoneId, setQuickZoneId] = useState<string>('');
  const [quickSeverity, setQuickSeverity] = useState<Severity>('SEV2');
  const [quickSummary, setQuickSummary] = useState<string>('');
  const [quickBanner, setQuickBanner] = useState<string | null>(null);
  const [emergencyBanner, setEmergencyBanner] = useState<string | null>(null);

  // Proof-of-completion upload modal (task done → photo → senior verification)
  const [proofTaskId, setProofTaskId] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofUploading, setProofUploading] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);

  const assignedZoneIds = useMemo(() => {
    if (!user || !eventId) return new Set<string>();
    return new Set(
      user.assignments
        .filter((a) => a.eventId === eventId && a.zoneId)
        .map((a) => a.zoneId as string)
    );
  }, [user, eventId]);

  const userZoneId = useMemo(() => {
    if (!user || !eventId) return null;
    return user.assignments.find((a) => a.eventId === eventId && a.zoneId)?.zoneId ?? null;
  }, [user, eventId]);

  const isZoneScopedCrowdRole = role === 'SECURITY' || role === 'ZONE_LEAD';
  const editableCrowdZones = useMemo(() => {
    if (isZoneScopedCrowdRole && assignedZoneIds.size > 0) {
      return zones.filter((z) => assignedZoneIds.has(z.zoneId));
    }
    return zones;
  }, [zones, isZoneScopedCrowdRole, assignedZoneIds]);

  const fetchFieldData = useCallback(async () => {
    if (!eventId) return;
    try {
      const [crowdRes, taskRes, incRes, bcRes] = await Promise.all([
        apiRequest<{ zones: ZoneStatus[] }>(`/api/events/${eventId}/crowd/current`),
        apiRequest<{ tasks: FieldTask[] }>(`/api/events/${eventId}/tasks`),
        apiRequest<{ incidents: FieldIncident[] }>(`/api/events/${eventId}/incidents`),
        apiRequest<{ broadcasts: FieldBroadcast[] }>(`/api/events/${eventId}/broadcasts`),
      ]);
      setZones(crowdRes.zones);
      setTasks(taskRes.tasks);
      setIncidents(incRes.incidents);
      setBroadcasts(bcRes.broadcasts);

      const defaultZ =
        crowdRes.zones.find((z) => z.zoneId === userZoneId) ?? crowdRes.zones[0];
      if (defaultZ) {
        setIncZoneId((prev) => prev || defaultZ.zoneId);
        setQuickZoneId((prev) => prev || defaultZ.zoneId);
        setCrowdZoneId((prev) => {
          if (prev) return prev;
          setCrowdCount(defaultZ.count);
          setCrowdSavedAt(defaultZ.lastReadingAt);
          return defaultZ.zoneId;
        });
      }
    } finally {
      setLoading(false);
    }
  }, [eventId, userZoneId]);

  useEffect(() => {
    void fetchFieldData();
  }, [fetchFieldData]);

  const handleStreamMessage = useCallback(
    (msg: RealtimeMessage) => {
      if (!eventId) return;
      if (
        msg.type === 'broadcast.created' ||
        msg.type === 'incident.created' ||
        msg.type === 'incident.updated' ||
        msg.type === 'crowd.updated' ||
        msg.type === 'task.updated'
      ) {
        void fetchFieldData();
      }
    },
    [eventId, fetchFieldData]
  );

  useEventStream(eventId, { onEvent: handleStreamMessage, onReconnect: fetchFieldData });

  const flushOfflineQueue = useCallback(async () => {
    const queue = readOfflineQueue();
    if (queue.length === 0) return;

    const remaining: QueuedIncident[] = [];
    let sentAny = false;
    for (const item of queue) {
      try {
        await apiRequest(`/api/events/${item.eventId}/incidents`, {
          method: 'POST',
          body: {
            type: item.type,
            severity: item.severity,
            zoneId: item.zoneId,
            title: item.title,
            description: item.description,
          },
        });
        sentAny = true;
      } catch {
        remaining.push(item);
      }
    }
    writeOfflineQueue(remaining);
    setQueuedCount(remaining.length);
    if (sentAny) {
      setReportBanner({ kind: 'ok', text: 'Queued offline incident synced to Command Center.' });
      void fetchFieldData();
    }
  }, [fetchFieldData]);

  useEffect(() => {
    const id = setInterval(() => void flushOfflineQueue(), 10_000);
    const onOnline = () => void flushOfflineQueue();
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(id);
      window.removeEventListener('online', onOnline);
    };
  }, [flushOfflineQueue]);

  const handleDetectZone = () => {
    if (!navigator.geolocation || zones.length === 0) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        let bestId = incZoneId;
        let bestDist = Infinity;
        for (const z of zones) {
          if (z.lat === null || z.lng === null) continue;
          const d = Math.hypot(z.lat - pos.coords.latitude, z.lng - pos.coords.longitude);
          if (d < bestDist) {
            bestDist = d;
            bestId = z.zoneId;
          }
        }
        if (bestId) setIncZoneId(bestId);
      },
      () => undefined,
      { timeout: 4000 }
    );
  };

  const handleSubmitIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId || !incZoneId || !incTitle.trim()) return;

    const payload = {
      type: incType,
      severity: incSeverity,
      zoneId: incZoneId,
      title: incTitle.trim(),
      description: incDesc.trim(),
    };

    setReportBanner({ kind: 'ok', text: en.field.confirmed });
    setIncTitle('');
    setIncDesc('');

    try {
      await apiRequest(`/api/events/${eventId}/incidents`, {
        method: 'POST',
        body: payload,
      });
      void fetchFieldData();
    } catch {
      const nextQueue: QueuedIncident[] = [
        ...readOfflineQueue(),
        {
          localId: `${Date.now()}`,
          eventId,
          ...payload,
          createdAt: new Date().toISOString(),
        },
      ];
      writeOfflineQueue(nextQueue);
      setQueuedCount(nextQueue.length);
      setReportBanner({ kind: 'offline', text: en.field.offlineQueued });
    }
  };

  const handleToggleTask = async (task: FieldTask) => {
    const nextStatus = task.status === 'DONE' ? 'TODO' : 'DONE';
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t))
    );
    try {
      await apiRequest(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
    } catch {
      void fetchFieldData();
    }
  };

  const handleSaveCrowdReading = async () => {
    if (!crowdZoneId) return;
    setCrowdStatusMsg(null);
    try {
      const res = await apiRequest<{
        reading: { count: number; occupancyPct: number; band: string; recordedAt: string };
      }>(`/api/zones/${crowdZoneId}/readings`, {
        method: 'POST',
        body: { count: Math.max(0, Math.round(crowdCount)), source: 'MANUAL' },
      });
      setCrowdSavedAt(res.reading.recordedAt);
      setCrowdStatusMsg(
        `Saved ${res.reading.count} (${res.reading.occupancyPct}% · ${res.reading.band})`
      );
      void fetchFieldData();
    } catch (err) {
      setCrowdStatusMsg(err instanceof Error ? err.message : 'Unable to save reading.');
    }
  };

  const myTasks = useMemo(
    () => tasks.filter((t) => t.assigneeId === user?.id),
    [tasks, user]
  );

  const handleQuickReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId || !quickZoneId || !quickSummary.trim()) return;

    const text = quickSummary.trim();
    const payload = {
      type: 'OTHER' as IncidentType,
      severity: quickSeverity,
      zoneId: quickZoneId,
      title: text.slice(0, 120),
      description: text,
    };

    setQuickBanner('Field report submitted.');
    setQuickSummary('');

    try {
      await apiRequest(`/api/events/${eventId}/incidents`, {
        method: 'POST',
        body: payload,
      });
      void fetchFieldData();
    } catch {
      const nextQueue: QueuedIncident[] = [
        ...readOfflineQueue(),
        {
          localId: `${Date.now()}`,
          eventId,
          ...payload,
          createdAt: new Date().toISOString(),
        },
      ];
      writeOfflineQueue(nextQueue);
      setQueuedCount(nextQueue.length);
      setQuickBanner('Saved offline — will sync automatically when reconnected.');
    }
  };

  const EMERGENCY_STATIONS: Array<{
    id: 'AMBULANCE' | 'FIRE' | 'POLICE';
    label: string;
    number: string;
    Icon: any;
    type: IncidentType;
    title: string;
    bg: string;
    hover: string;
  }> = [
    {
      id: 'AMBULANCE',
      label: 'Ambulance',
      number: '108',
      Icon: Ambulance,
      type: 'MEDICAL',
      title: 'Ambulance requested',
      bg: 'bg-[#EF4444] border-[#EF4444] text-white',
      hover: 'hover:bg-rose-600 hover:border-rose-600',
    },
    {
      id: 'FIRE',
      label: 'Fire',
      number: '101',
      Icon: Flame,
      type: 'FIRE_OR_SMOKE',
      title: 'Fire requested',
      bg: 'bg-[#F59E0B] border-[#F59E0B] text-white',
      hover: 'hover:bg-amber-600 hover:border-amber-600',
    },
    {
      id: 'POLICE',
      label: 'Police',
      number: '100',
      Icon: Shield,
      type: 'FIGHT_OR_SECURITY',
      title: 'Police requested',
      bg: 'bg-[#3B82F6] border-[#3B82F6] text-white',
      hover: 'hover:bg-blue-600 hover:border-blue-600',
    },
  ];

  const handleEmergencyContact = useCallback(
    async (stationId: 'AMBULANCE' | 'FIRE' | 'POLICE') => {
      const station = EMERGENCY_STATIONS.find((s) => s.id === stationId);
      if (!station || !eventId) return;

      // Action A: open the device dialer to the station's command-center number.
      window.location.href = `tel:${station.number}`;

      // Action B: push an in-app notification — create a SEV1 incident routed to
      // command operators via the existing real-time stream + incidents list.
      const zoneId =
        incZoneId || userZoneId || (zones.length > 0 ? zones[0].zoneId : '');
      const zoneName =
        zoneId && zones.find((z) => z.zoneId === zoneId)?.zoneName;
      const title = `${station.title}${zoneName ? ` — ${zoneName}` : ''}`;

      const payload = {
        type: station.type,
        severity: 'SEV1' as Severity,
        zoneId,
        title,
        description: `Emergency contact requested for ${station.label.toLowerCase()} (${station.number}) via field app.`,
      };

      setEmergencyBanner(
        `${station.label} contacted (${station.number}) — alert sent to Command Center.`
      );
      setTimeout(() => setEmergencyBanner(null), 5000);

      try {
        await apiRequest(`/api/events/${eventId}/incidents`, {
          method: 'POST',
          body: payload,
        });
        void fetchFieldData();
      } catch {
        const nextQueue: QueuedIncident[] = [
          ...readOfflineQueue(),
          {
            localId: `${Date.now()}`,
            eventId,
            ...payload,
            createdAt: new Date().toISOString(),
          },
        ];
        writeOfflineQueue(nextQueue);
        setQueuedCount(nextQueue.length);
        setEmergencyBanner(
          `${station.label} alert saved offline — will sync to Command Center when reconnected.`
        );
      }
    },
    [eventId, userZoneId, incZoneId, zones]
  );

  const handleSubmitProof = useCallback(
    async (taskId: string, file: File) => {
      if (!eventId) return;
      setProofUploading(true);
      setProofError(null);
      try {
        // 1. Upload the proof photo first (with CSRF header & API base URL).
        const formData = new FormData();
        formData.append('proof', file);
        const baseUrl = import.meta.env.VITE_API_URL ?? '';
        const res = await fetch(`${baseUrl}/api/tasks/${taskId}/proof`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'X-Requested-With': 'Kinetix-Web',
          },
          body: formData,
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data?.error?.message || `Proof upload failed (${res.status}).`);
        }

        // 2. Mark task as pending verification once proof is uploaded.
        await apiRequest(`/api/tasks/${taskId}`, {
          method: 'PATCH',
          body: { status: 'PENDING_VERIFICATION' },
        });

        setProofTaskId(null);
        setProofFile(null);
        setProofError(null);
        setProofUploading(false);
        void fetchFieldData();
      } catch (err) {
        setProofUploading(false);
        setProofError(err instanceof Error ? err.message : 'Proof submission failed.');
        console.error('Proof submission failed:', err);
      }
    },
    [eventId, fetchFieldData]
  );

  const myIncidents = useMemo(() => {
    const rank: Record<Severity, number> = { SEV1: 0, SEV2: 1, SEV3: 2 };
    return incidents
      .filter((i) => i.assigneeId === user?.id && i.status !== 'RESOLVED' && i.status !== 'CLOSED')
      .sort((a, b) => (rank[a.severity] ?? 3) - (rank[b.severity] ?? 3));
  }, [incidents, user]);

  const myBroadcasts = useMemo(() => {
    const isCommand = role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR';
    return broadcasts.filter((b) => {
      if (isCommand) return true;
      if (b.audience === 'ALL') return true;
      if (role && b.audience === `ROLE:${role}`) return true;
      if (b.audience.startsWith('ZONE:') && assignedZoneIds.has(b.audience.slice(5))) {
        return true;
      }
      if (user?.id && b.dispatches?.some((d) => d.userId === user.id)) {
        return true;
      }
      return false;
    });
  }, [broadcasts, role, assignedZoneIds, user]);

  const currentZone = useMemo(
    () => zones.find((z) => z.zoneId === (userZoneId ?? zones[0]?.zoneId)) ?? null,
    [zones, userZoneId]
  );

  const activeCrowdZone = useMemo(
    () => zones.find((z) => z.zoneId === crowdZoneId) ?? null,
    [zones, crowdZoneId]
  );

  if (!eventId) return null;

  return (
    <div className={`min-h-screen ${ui.page}`}>
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Top Header + Mode Switcher + Report Incident CTA */}
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className={`font-display text-2xl sm:text-[28px] font-bold ${ui.textPrimary} tracking-tight`}>
              Field Operations
            </h1>
            <p className={`font-body text-xs sm:text-sm ${ui.textMuted} mt-0.5`}>
              Assigned triage, live zone telemetry, and rapid incident reporting
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="tablist"
              aria-label="Field sections"
              className={`inline-flex items-center gap-1 p-1 rounded-xl border shadow-sm ${
                ui.isLight
                  ? 'bg-[#FFFFFF] border-[#023047]/15'
                  : 'bg-[#121215] border-[#26262c]'
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'board'}
                onClick={() => setActiveTab('board')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'board'
                    ? ui.isLight
                      ? 'bg-[#8ECAE6]/25 text-[#023047] font-semibold'
                      : 'bg-[#1a1a1f] text-[#f4f4f5] font-semibold'
                    : `${ui.textMuted} ${ui.hover}`
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{en.field.tabs.board}</span>
              </button>

              {canSubmitCrowd && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'crowd'}
                  onClick={() => setActiveTab('crowd')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'crowd'
                      ? ui.isLight
                        ? 'bg-[#8ECAE6]/25 text-[#023047] font-semibold'
                        : 'bg-[#1a1a1f] text-[#f4f4f5] font-semibold'
                      : `${ui.textMuted} ${ui.hover}`
                  }`}
                >
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{en.field.tabs.crowd}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('report')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EF4444] hover:bg-rose-600 active:scale-[0.99] kw-white text-xs font-semibold shadow-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Report Incident</span>
            </button>
          </div>
        </header>

        {queuedCount > 0 && (
          <div className="p-3 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-xs text-amber-200 flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
            <span>
              {queuedCount} incident report(s) queued offline — retrying every 10s.
            </span>
          </div>
        )}

        {activeTab === 'board' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Assigned Incidents + My Tasks */}
            <div className="lg:col-span-8 space-y-6">
              {/* My Assigned Incidents */}
              <section className={`${ui.surface} p-5 sm:p-6`}>
                <div className={`flex items-center justify-between gap-2 pb-4 border-b ${ui.border}`}>
                  <div className="flex items-center gap-2.5">
                    <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>
                      My Assigned Incidents
                    </h2>
                    <span
                      className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-[11px] font-semibold tabular-nums ${
                        ui.isLight
                          ? 'bg-[#8ECAE6]/25 text-[#023047]'
                          : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      {myIncidents.length}
                    </span>
                  </div>
                  <span className={`text-xs ${ui.textMuted}`}>Ordered by severity</span>
                </div>

                {loading ? (
                  <div className={`py-6 text-xs ${ui.textMuted}`}>{en.common.loading}</div>
                ) : myIncidents.length === 0 ? (
                  <p className={`py-6 text-xs ${ui.textMuted}`}>
                    No open incidents currently assigned to you.
                  </p>
                ) : (
                  <ul className={`divide-y ${ui.divider}`}>
                    {myIncidents.map((inc) => {
                      const sevBadge =
                        inc.severity === 'SEV1'
                          ? ui.isLight
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          : inc.severity === 'SEV2'
                            ? ui.isLight
                              ? 'bg-[#FFB703]/20 text-[#92400E] border-[#FFB703]/45'
                              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : ui.isLight
                              ? 'bg-[#8ECAE6]/20 text-[#023047] border-[#023047]/15'
                              : 'bg-[#1a1a1f] text-[#e4e4e7] border-[#26262c]';

                      const statusCls =
                        inc.status === 'OPEN'
                          ? ui.isLight
                            ? 'text-rose-700 font-semibold'
                            : 'text-rose-400 font-semibold'
                          : inc.status === 'IN_PROGRESS'
                            ? ui.isLight
                              ? 'text-[#219EBC] font-semibold'
                              : 'text-[#f4f4f5] font-semibold'
                            : `${ui.textSecondary} font-medium`;

                      return (
                        <li
                          key={inc.id}
                          className="py-4 first:pt-4 last:pb-1 flex items-center justify-between gap-4"
                        >
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5">
                              <span
                                className={`inline-flex items-center gap-1 self-start px-2 py-0.5 rounded-md border text-[11px] font-bold tracking-tight shrink-0 ${sevBadge}`}
                              >
                                {inc.severity === 'SEV1' && (
                                  <AlertCircle className="w-3 h-3" aria-hidden="true" />
                                )}
                                {inc.severity === 'SEV2' && (
                                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                )}
                                <span>{inc.severity}</span>
                              </span>
                              <span className={`text-sm font-semibold ${ui.textPrimary} leading-snug`}>
                                {inc.title}
                              </span>
                            </div>
                            <div className={`text-xs ${ui.textMuted}`}>
                              <span>{inc.zoneName}</span>
                              <span className="mx-1.5">·</span>
                              <span className={statusCls}>{humanizeEnum(inc.status)}</span>
                            </div>
                          </div>

                          <Link
                            to={`/command/${eventId}/incidents/${inc.id}`}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold ${ui.btnGhost} transition-colors shrink-0`}
                          >
                            Details
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* My Tasks */}
              <section className={`${ui.surface} p-5 sm:p-6`}>
                <div className={`flex items-center justify-between gap-2 pb-4 border-b ${ui.border}`}>
                  <div className="flex items-center gap-2.5">
                    <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>
                      My Tasks
                    </h2>
                    <span
                      className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-[11px] font-semibold tabular-nums ${
                        ui.isLight
                          ? 'bg-[#8ECAE6]/25 text-[#023047]'
                          : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      {myTasks.length}
                    </span>
                  </div>
                </div>

                {myTasks.length === 0 ? (
                  <div className="pt-4 flex items-center gap-3.5">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        ui.isLight
                          ? 'bg-[#8ECAE6]/15 border-[#023047]/15 text-[#219EBC]'
                          : 'bg-[#1a1a1f] border-[#26262c] text-[#f4f4f5]'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <div className={`text-sm font-semibold ${ui.textPrimary}`}>
                        All clear for direct assignments
                      </div>
                      <p className={`text-xs ${ui.textMuted} mt-0.5`}>
                        No tasks assigned directly to you right now.
                      </p>
                    </div>
                  </div>
                ) : (
                  <ul className={`divide-y ${ui.divider} mt-1`}>
                    {myTasks.map((t) => {
                      const done = t.status === 'DONE';
                      const pending = t.status === 'PENDING_VERIFICATION';
                      return (
                        <li key={t.id}>
                          <button
                            type="button"
                            onClick={() => {
                              if (done) {
                                void handleToggleTask(t);
                              } else {
                                setProofTaskId(t.id);
                              }
                            }}
                            className="w-full min-h-[52px] py-3 text-left flex items-start gap-3 cursor-pointer"
                          >
                            {done ? (
                              <CheckSquare className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
                            ) : pending ? (
                              <Clock className="w-5 h-5 text-[#FB8500] shrink-0 mt-0.5" aria-hidden="true" />
                            ) : (
                              <Square className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                            )}
                            <div className="min-w-0">
                              <div className={`text-sm font-medium ${done ? 'line-through text-slate-500' : ui.textPrimary}`}>
                                {t.title}
                              </div>
                              <div className={`text-xs ${ui.textMuted} mt-0.5`}>
                                {humanizeEnum(t.phase)} · {t.zoneName ?? 'Venue-wide'}
                                {pending && (
                                  <span className="text-[#FB8500] font-medium"> · Pending verification</span>
                                )}
                                {t.overdue && !done && !pending ? (
                                  <span className="text-[#F59E0B] font-medium"> · Overdue</span>
                                ) : null}
                              </div>
                              {t.proofUrl && (
                                <img
                                  src={t.proofUrl}
                                  alt="Task proof"
                                  className="mt-2 h-16 w-16 rounded object-cover border border-white/10"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            {/* Right Column: Current Zone Telemetry + Quick Field Report */}
            <div className="lg:col-span-4 space-y-6">
              {currentZone && (
                <section className={`${ui.surface} p-5 sm:p-6 space-y-4`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className={`text-[10px] font-semibold uppercase tracking-wider ${ui.textMuted}`}>
                        Current Zone
                      </div>
                      <h2 className={`font-display text-base font-bold ${ui.textPrimary} mt-0.5`}>
                        {currentZone.zoneName}
                      </h2>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                        currentZone.band === 'CRITICAL'
                          ? 'bg-rose-500/15 text-rose-600 border border-rose-500/30'
                          : currentZone.band === 'WARN' || currentZone.band === 'STALE'
                            ? ui.isLight
                              ? 'bg-[#FFB703]/25 text-[#92400E] border border-[#FFB703]/45'
                              : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            : ui.isLight
                              ? 'bg-[#8ECAE6]/25 text-[#023047] border border-[#219EBC]/35'
                              : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {humanizeEnum(currentZone.band)}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className={ui.textMuted}>Zone Occupancy</span>
                      <span className={`font-mono font-semibold tabular-nums ${ui.textPrimary}`}>
                        {currentZone.count.toLocaleString()} / {currentZone.capacity.toLocaleString()} ({Math.round(currentZone.occupancyPct)}%)
                      </span>
                    </div>
                    <div className={`w-full h-2 rounded-full overflow-hidden ${ui.isLight ? 'bg-[#8ECAE6]/25' : 'bg-[#1a1a1f]'}`}>
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          currentZone.band === 'CRITICAL'
                            ? 'bg-[#EF4444]'
                            : currentZone.band === 'WARN' || currentZone.band === 'STALE'
                              ? 'bg-[#FB8500]'
                              : ui.isLight
                                ? 'bg-[#219EBC]'
                                : 'bg-[#f4f4f5]'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(4, Math.round(currentZone.occupancyPct)))}%` }}
                      />
                    </div>
                  </div>

                  <div className={`pt-2 border-t ${ui.border} flex items-center justify-between gap-2`}>
                    <span className={`text-xs ${ui.textMuted} font-mono tabular-nums`}>
                      Last ping {currentZone.lastReadingAt ? `${formatISTTimeOnly(currentZone.lastReadingAt)} IST` : '—'}
                    </span>
                    {canSubmitCrowd && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('crowd')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${ui.btnGhost} cursor-pointer transition-colors`}
                      >
                        Update Count
                      </button>
                    )}
                  </div>
                </section>
              )}

              {/* Command Broadcasts */}
              <section className={`${ui.surface} p-5 sm:p-6`}>
                <div className={`flex items-center justify-between gap-2 pb-3 border-b ${ui.border}`}>
                  <div className="flex items-center gap-2">
                    <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>
                      Command Broadcasts
                    </h2>
                    <span
                      className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-[11px] font-semibold tabular-nums ${
                        ui.isLight
                          ? 'bg-[#8ECAE6]/25 text-[#023047]'
                          : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      {myBroadcasts.length}
                    </span>
                  </div>
                  <Radio className={`w-4 h-4 ${ui.isLight ? 'text-[#219EBC]' : 'text-[#f4f4f5]'}`} aria-hidden="true" />
                </div>

                {myBroadcasts.length === 0 ? (
                  <p className={`pt-3 text-xs ${ui.textMuted}`}>
                    No command broadcasts for your role yet.
                  </p>
                ) : (
                  <ul className={`divide-y ${ui.divider} mt-1`}>
                    {myBroadcasts.slice(0, 5).map((b) => {
                      const audienceLabel =
                        b.audience === 'ALL'
                          ? 'All Staff'
                          : b.audience.startsWith('ROLE:')
                            ? humanizeEnum(b.audience.slice(5))
                            : b.audience.startsWith('ZONE:')
                              ? zones.find((z) => z.zoneId === b.audience.slice(5))?.zoneName ?? 'Zone'
                              : b.audience;
                      return (
                        <li key={b.id} className="py-3 first:pt-2.5 last:pb-0 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span
                              className={`px-2 py-0.5 rounded-full font-semibold uppercase tracking-wider ${
                                ui.isLight
                                  ? 'bg-[#8ECAE6]/25 text-[#023047]'
                                  : 'bg-[#1a1a1f] text-[#f4f4f5]'
                              }`}
                            >
                              {audienceLabel}
                            </span>
                            <span className={`font-mono tabular-nums ${ui.textMuted}`}>
                              {formatISTTimeOnly(b.sentAt)} IST
                            </span>
                          </div>
                          <p className={`text-xs sm:text-sm ${ui.textPrimary} leading-snug`}>
                            {b.message}
                          </p>
                          <div className={`text-[11px] ${ui.textMuted}`}>
                            From {b.sentByName}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Quick Field Report */}
              <section className={`${ui.surface} p-5 sm:p-6`}>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>
                    Quick Field Report
                  </h2>
                  <Bell className={`w-4 h-4 ${ui.textMuted}`} aria-hidden="true" />
                </div>

                <form onSubmit={handleQuickReport} className="space-y-3.5">
                  <div>
                    <label htmlFor="quick-zone" className={`block text-[10px] font-semibold uppercase tracking-wider ${ui.textMuted} mb-1.5`}>
                      Zone
                    </label>
                    <select
                      id="quick-zone"
                      value={quickZoneId}
                      onChange={(e) => setQuickZoneId(e.target.value)}
                      className={`w-full h-10 px-3 text-xs rounded-xl ${ui.input} focus:outline-none transition-colors`}
                    >
                      {zones.map((z) => (
                        <option key={z.zoneId} value={z.zoneId}>
                          {z.zoneName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="quick-severity" className={`block text-[10px] font-semibold uppercase tracking-wider ${ui.textMuted} mb-1.5`}>
                      Severity
                    </label>
                    <select
                      id="quick-severity"
                      value={quickSeverity}
                      onChange={(e) => setQuickSeverity(e.target.value as Severity)}
                      className={`w-full h-10 px-3 text-xs rounded-xl ${ui.input} focus:outline-none transition-colors`}
                    >
                      <option value="SEV1">SEV1 — Critical emergency</option>
                      <option value="SEV2">SEV2 — Urgent operational</option>
                      <option value="SEV3">SEV3 — Minor / routine</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="quick-summary" className={`block text-[10px] font-semibold uppercase tracking-wider ${ui.textMuted} mb-1.5`}>
                      Summary
                    </label>
                    <textarea
                      id="quick-summary"
                      rows={3}
                      required
                      value={quickSummary}
                      onChange={(e) => setQuickSummary(e.target.value)}
                      placeholder="Describe what is happening on the ground..."
                      className={`w-full p-3 text-xs rounded-xl ${ui.input} focus:outline-none transition-colors resize-none`}
                    />
                  </div>

                  <button
                    type="submit"
                    className={`w-full h-10 px-4 rounded-xl text-xs font-bold ${ui.btnPrimary} transition-all cursor-pointer active:scale-[0.99]`}
                  >
                    Submit Field Report
                  </button>

                  {quickBanner && (
                    <p className="text-xs font-medium text-[#10B981] text-center">{quickBanner}</p>
                  )}
                </form>
              </section>
            </div>
          </div>
        )}

        {activeTab === 'report' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Full Incident Report Form */}
            <section className={`lg:col-span-8 ${ui.surface} p-5 sm:p-6`}>
              <div className={`flex items-center justify-between gap-2 pb-4 border-b ${ui.border}`}>
                <div>
                  <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>
                    Report Incident
                  </h2>
                  <p className={`text-xs ${ui.textMuted} mt-0.5`}>
                    Select incident type, severity, and zone for immediate dispatch.
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                    ui.isLight
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  Live Dispatch
                </span>
              </div>

              {reportBanner && (
                <div
                  className={`mt-4 p-3 rounded-xl border text-xs sm:text-sm font-medium ${
                    reportBanner.kind === 'ok'
                      ? ui.isLight
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-[#10B981]/15 border-[#10B981]/40 text-emerald-200'
                      : reportBanner.kind === 'offline'
                        ? ui.isLight
                          ? 'bg-[#FFB703]/20 border-[#FFB703]/45 text-[#92400E]'
                          : 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-amber-200'
                        : ui.isLight
                          ? 'bg-rose-50 border-rose-200 text-rose-800'
                          : 'bg-[#EF4444]/15 border-[#EF4444]/40 text-rose-200'
                  }`}
                >
                  {reportBanner.text}
                </div>
              )}

              <form onSubmit={handleSubmitIncident} className="mt-5 space-y-5">
                {/* Incident Type Grid */}
                <div>
                  <label className={`block text-[10px] font-semibold uppercase tracking-wider ${ui.textMuted} mb-2`}>
                    Incident Type
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {INCIDENT_TYPE_OPTIONS.map(({ type, label, Icon, activeCls, accentText }) => {
                      const selected = incType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setIncType(type)}
                          className={`min-h-[64px] p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1.5 text-xs font-semibold transition-all cursor-pointer ${
                            selected
                              ? activeCls
                              : `${ui.btnGhost}`
                          }`}
                        >
                          <Icon className={`w-5 h-5 ${selected ? '' : accentText}`} aria-hidden="true" />
                          <span className="text-center leading-tight">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Severity Selector */}
                <div>
                  <label className={`block text-[10px] font-semibold uppercase tracking-wider ${ui.textMuted} mb-2`}>
                    Severity
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { value: 'SEV1', label: 'SEV-1 Critical', activeCls: 'bg-[#EF4444] kw-white border-[#EF4444] shadow-sm' },
                      { value: 'SEV2', label: 'SEV-2 High', activeCls: 'bg-[#FB8500] kw-white border-[#FB8500] shadow-sm' },
                      { value: 'SEV3', label: 'SEV-3 Minor', activeCls: ui.isLight ? 'bg-[#023047] kw-white border-[#023047] shadow-sm' : 'bg-[#f4f4f5] text-[#0a0a0c] border-[#f4f4f5]' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setIncSeverity(opt.value as Severity)}
                        className={`min-h-[46px] px-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          incSeverity === opt.value ? opt.activeCls : ui.btnGhost
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Zone Selector + GPS button */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="min-w-0">
                    <label htmlFor="field-zone" className={`block text-[10px] font-semibold uppercase tracking-wider ${ui.textMuted} mb-1.5`}>
                      Zone
                    </label>
                    <div className="flex items-center gap-2 min-w-0">
                      <select
                        id="field-zone"
                        required
                        value={incZoneId}
                        onChange={(e) => setIncZoneId(e.target.value)}
                        className={`flex-1 min-w-0 w-full h-11 px-3 text-xs sm:text-sm rounded-xl ${ui.input} focus:outline-none transition-colors truncate`}
                      >
                        {zones.map((z) => (
                          <option key={z.zoneId} value={z.zoneId}>{z.zoneName}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleDetectZone}
                        className={`h-11 px-3.5 ${ui.btnGhost} rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0`}
                      >
                        <MapPin className="w-4 h-4" aria-hidden="true" />
                        <span>GPS</span>
                      </button>
                    </div>
                  </div>

                  {/* Short Description */}
                  <div>
                    <label htmlFor="field-title" className={`block text-[10px] font-semibold uppercase tracking-wider ${ui.textMuted} mb-1.5`}>
                      Short Description
                    </label>
                    <input
                      id="field-title"
                      type="text"
                      required
                      value={incTitle}
                      onChange={(e) => setIncTitle(e.target.value)}
                      placeholder="e.g., Attendee fainted near north counter"
                      className={`w-full h-11 px-3 text-xs sm:text-sm rounded-xl ${ui.input} focus:outline-none transition-colors`}
                    />
                  </div>
                </div>

                {/* Additional Context */}
                <div>
                  <label htmlFor="field-desc" className={`block text-[10px] font-semibold uppercase tracking-wider ${ui.textMuted} mb-1.5`}>
                    Additional Details (Optional)
                  </label>
                  <textarea
                    id="field-desc"
                    rows={3}
                    value={incDesc}
                    onChange={(e) => setIncDesc(e.target.value)}
                    placeholder="Exact landmark, number of people affected, or immediate support needed..."
                    className={`w-full p-3 text-xs sm:text-sm rounded-xl ${ui.input} focus:outline-none transition-colors resize-none`}
                  />
                </div>

                <button
                  type="submit"
                  className="w-full h-11 px-4 bg-[#EF4444] hover:bg-rose-600 kw-white font-bold text-sm rounded-xl cursor-pointer transition-all active:scale-[0.99] shadow-sm"
                >
                  {en.field.submitIncident}
                </button>
              </form>
            </section>

            {/* Right Column: SLA Targets & Offline Status */}
            <div className="lg:col-span-4 space-y-6">
              <section className={`${ui.surface} p-5 sm:p-6 space-y-4`}>
                <div className={`pb-3 border-b ${ui.border}`}>
                  <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>
                    Severity & SLA Targets
                  </h2>
                  <p className={`text-xs ${ui.textMuted} mt-0.5`}>
                    Response commitments for command dispatch
                  </p>
                </div>

                <ul className={`divide-y ${ui.divider} text-xs`}>
                  <li className="py-3 first:pt-0">
                    <div className="font-semibold text-[#EF4444]">SEV-1 Critical</div>
                    <div className={`${ui.textMuted} mt-0.5`}>Life safety, crowd crush, fire</div>
                  </li>
                  <li className="py-3">
                    <div className={`font-semibold ${ui.isLight ? 'text-[#FB8500]' : 'text-[#F59E0B]'}`}>SEV-2 High</div>
                    <div className={`${ui.textMuted} mt-0.5`}>Queue buildup, power/AV fault</div>
                  </li>
                  <li className="py-3 last:pb-0">
                    <div className={`font-semibold ${ui.isLight ? 'text-[#219EBC]' : 'text-[#f4f4f5]'}`}>SEV-3 Minor</div>
                    <div className={`${ui.textMuted} mt-0.5`}>Routine support, lost & found</div>
                  </li>
                </ul>
              </section>

              <section className={`${ui.surface} p-5 sm:p-6 space-y-2`}>
                <div className={`text-[10px] font-semibold uppercase tracking-wider ${ui.textMuted}`}>
                  Offline Resilience
                </div>
                <p className={`text-xs ${ui.textBody} leading-relaxed`}>
                  If cellular signal drops in dense crowd zones, submitted reports are queued locally and synced automatically every 10 seconds.
                </p>
                <div className={`pt-2 text-xs font-mono tabular-nums ${ui.textMuted}`}>
                  Pending Queue: <span className={`font-semibold ${ui.textPrimary}`}>{queuedCount}</span>
                </div>
              </section>
            </div>
          </div>
        )}

        {activeTab === 'crowd' && canSubmitCrowd && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Manual Crowd Counter */}
            <section className={`lg:col-span-7 ${ui.surface} p-5 sm:p-6 space-y-5`}>
              <div className={`pb-4 border-b ${ui.border}`}>
                <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>
                  Manual Crowd Counter
                </h2>
                <p className={`text-xs ${ui.textMuted} mt-0.5`}>
                  Adjust headcount and save a MANUAL reading for live occupancy alerts.
                </p>
              </div>

              <div>
                <label htmlFor="crowd-zone-select" className={`block text-[10px] font-semibold uppercase tracking-wider ${ui.textMuted} mb-1.5`}>
                  {isZoneScopedCrowdRole ? 'Assigned Zone' : 'Zone'}
                </label>
                <select
                  id="crowd-zone-select"
                  value={crowdZoneId}
                  disabled={isZoneScopedCrowdRole && editableCrowdZones.length <= 1}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setCrowdZoneId(nextId);
                    const found = editableCrowdZones.find((z) => z.zoneId === nextId);
                    if (found) {
                      setCrowdCount(found.count);
                      setCrowdSavedAt(found.lastReadingAt);
                    }
                  }}
                  className={`w-full h-11 px-3 text-xs sm:text-sm rounded-xl ${ui.input} focus:outline-none transition-colors disabled:opacity-80 disabled:cursor-not-allowed`}
                >
                  {editableCrowdZones.map((z) => (
                    <option key={z.zoneId} value={z.zoneId}>{z.zoneName} (Cap: {z.capacity.toLocaleString()})</option>
                  ))}
                </select>
              </div>

              <div className={`p-6 ${ui.surfaceSoft} rounded-2xl text-center space-y-2`}>
                <div className={`text-4xl sm:text-5xl font-bold font-mono tabular-nums ${ui.isLight ? 'text-[#023047]' : 'text-[#f4f4f5]'}`}>
                  {crowdCount.toLocaleString()}
                </div>
                {activeCrowdZone && (
                  <>
                    <div className={`text-xs font-mono tabular-nums ${ui.textBody}`}>
                      {Math.round((crowdCount / activeCrowdZone.capacity) * 100)}% of{' '}
                      {activeCrowdZone.capacity.toLocaleString()} capacity
                    </div>
                    <div className={`max-w-xs mx-auto w-full h-2 rounded-full overflow-hidden ${ui.isLight ? 'bg-[#8ECAE6]/30' : 'bg-[#1a1a1f]'}`}>
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          (crowdCount / activeCrowdZone.capacity) * 100 >= 95
                            ? 'bg-[#EF4444]'
                            : (crowdCount / activeCrowdZone.capacity) * 100 >= 80
                              ? 'bg-[#FB8500]'
                              : ui.isLight
                                ? 'bg-[#219EBC]'
                                : 'bg-[#f4f4f5]'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(3, Math.round((crowdCount / activeCrowdZone.capacity) * 100)))}%` }}
                      />
                    </div>
                  </>
                )}
                <div className={`pt-1 text-xs ${ui.textMuted} font-mono tabular-nums`}>
                  Last updated: {crowdSavedAt ? `${formatISTTimeOnly(crowdSavedAt)} IST` : '—'}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2.5">
                {[-50, -10, 10, 50].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() => setCrowdCount((c) => Math.max(0, c + delta))}
                    className={`h-12 ${ui.btnGhost} rounded-xl font-mono font-bold text-sm sm:text-base cursor-pointer active:scale-95 transition-all`}
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void handleSaveCrowdReading()}
                className={`w-full h-11 ${ui.btnPrimary} font-bold text-sm rounded-xl cursor-pointer active:scale-[0.99] transition-all`}
              >
                {en.field.saveReading}
              </button>

              {crowdStatusMsg && (
                <p className="text-xs sm:text-sm font-medium text-[#10B981] text-center">{crowdStatusMsg}</p>
              )}
            </section>

            {/* Right Column: Live Zones Snapshot */}
            <section className={`lg:col-span-5 ${ui.surface} p-5 sm:p-6`}>
              <div className={`flex items-center justify-between gap-2 pb-4 border-b ${ui.border}`}>
                <h2 className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}>
                  Zone Occupancy Snapshot
                </h2>
                <span className={`text-xs font-mono tabular-nums ${ui.textMuted}`}>{zones.length} zones</span>
              </div>

              <ul className="mt-3 space-y-2">
                {zones.map((z) => {
                  const isAssigned = z.zoneId === crowdZoneId;
                  const canSwitchSnapshotZone =
                    role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR';
                  const rowClasses = `w-full py-2.5 px-3.5 rounded-xl border text-left flex items-center justify-between gap-3 ${
                    isAssigned
                      ? ui.isLight
                        ? 'bg-[#8ECAE6]/20 border-[#219EBC]/45 shadow-sm'
                        : 'bg-[#1a1a1f] border-[#3f3f46]'
                      : ui.isLight
                        ? 'bg-[#FFFFFF] border-[#023047]/10'
                        : 'bg-white/[0.02] border-white/[0.06]'
                  }`;
                  const rowContent = (
                    <>
                      <div className="min-w-0">
                        <div className={`text-xs sm:text-sm font-medium truncate ${ui.textPrimary}`}>
                          {z.zoneName}
                        </div>
                        <div className={`text-[11px] font-mono tabular-nums ${ui.textMuted}`}>
                          {z.count.toLocaleString()} / {z.capacity.toLocaleString()}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums shrink-0 ${
                          z.band === 'CRITICAL'
                            ? 'bg-rose-500/15 text-rose-600'
                            : z.band === 'WARN' || z.band === 'STALE'
                              ? ui.isLight
                                ? 'bg-[#FFB703]/25 text-[#92400E]'
                                : 'bg-amber-500/15 text-amber-300'
                              : ui.isLight
                                ? 'bg-[#8ECAE6]/25 text-[#023047]'
                                : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {Math.round(z.occupancyPct)}%
                      </span>
                    </>
                  );
                  return (
                    <li key={z.zoneId}>
                      {canSwitchSnapshotZone ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCrowdZoneId(z.zoneId);
                            setCrowdCount(z.count);
                            setCrowdSavedAt(z.lastReadingAt);
                            setCrowdStatusMsg(null);
                          }}
                          className={`${rowClasses} cursor-pointer transition-all ${
                            !isAssigned
                              ? ui.isLight
                                ? 'hover:bg-[#8ECAE6]/10 hover:border-[#219EBC]/25'
                                : 'hover:bg-white/[0.05] hover:border-white/15'
                              : ''
                          }`}
                        >
                          {rowContent}
                        </button>
                      ) : (
                        <div className={rowClasses}>{rowContent}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        )}
        {/* Emergency contact FABs — icon-only quick call + alert to Command Center */}
        {canSeeEmergencyContacts && (
          <div className="fixed right-5 bottom-5 z-50 flex flex-col items-end gap-2 no-print pointer-events-none">
            {EMERGENCY_STATIONS.map((station) => (
              <button
                key={station.id}
                type="button"
                onClick={() => void handleEmergencyContact(station.id)}
                title={`${station.label} (${station.number})`}
                aria-label={`Call ${station.label} (${station.number}) and alert Command Center`}
                className={`pointer-events-auto w-11 h-11 rounded-full inline-flex items-center justify-center border shadow-md cursor-pointer active:scale-95 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 ${
                  ui.isLight ? 'focus-visible:ring-[#219EBC]' : 'focus-visible:ring-[#f4f4f5]/50'
                } ${station.bg} ${station.hover}`}
              >
                <station.Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
              </button>
            ))}
            {emergencyBanner && (
              <span
                className={`text-[10px] font-medium text-center border px-2.5 py-1 rounded-lg whitespace-nowrap ${
                  ui.isLight
                    ? 'bg-[#FFFFFF] border-[#023047]/15 text-[#023047] shadow-sm'
                    : 'bg-[#121215] border-[#26262c] text-[#f4f4f5]'
                }`}
              >
                {emergencyBanner}
              </span>
            )}
          </div>
        )}

        {/* Proof-of-completion upload modal */}
        {proofTaskId && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center no-print"
            onClick={() => setProofTaskId(null)}
          >
            <div
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              onClick={(e) => e.stopPropagation()}
            />
            <div
              className="relative w-full max-w-md mx-auto p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className={`rounded-2xl p-5 shadow-2xl ${
                ui.isLight ? 'bg-[#FFFFFF] border border-[#023047]/15' : 'bg-[#121215] border border-white/10'
              }`}>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className={`font-display text-base font-semibold ${ui.textPrimary}`}>
                    Submit proof of completion
                  </h2>
                  <button
                    type="button"
                    onClick={() => setProofTaskId(null)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center ${ui.isLight ? 'bg-[#F4FAFD] text-[#023047]' : 'bg-white/10 text-slate-200 hover:bg-white/20'}`}
                    aria-label="Close"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                <p className={`text-xs ${ui.textMuted} mb-4`}>
                  Attach a photo of the completed work. A senior will verify it
                  before the task is closed.
                </p>
                <label className="block">
                  <input
                    type="file"
                    accept="image/*"
                    className="block w-full text-sm text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-[#FB8500]/10 file:text-[#FB8500] hover:file:bg-[#FB8500]/20"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      setProofFile(file);
                      setProofError(null);
                    }}
                    aria-label="Proof photo"
                  />
                  {proofFile && (
                    <div className="mt-3 flex items-center gap-2 px-3 py-2 rounded-lg border border-[#FB8500]/30 bg-[#FB8500]/10 text-[#FB8500] text-xs font-medium">
                      {proofFile.name} ({Math.round(proofFile.size / 1024)} KB)
                    </div>
                  )}
                </label>
                {proofError && (
                  <p className="mt-3 text-xs font-medium text-[#EF4444]">
                    {proofError}
                  </p>
                )}
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setProofTaskId(null)}
                    className={`px-4 py-2 rounded-xl text-xs font-medium ${ui.isLight ? 'text-[#023047]/70 hover:bg-[#8ECAE6]/15' : 'text-slate-300 hover:bg-white/10'}`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!proofFile || proofUploading}
                    onClick={() =>
                      proofFile && proofTaskId
                        ? void handleSubmitProof(proofTaskId, proofFile)
                        : null
                    }
                    className={`px-4 py-2 rounded-xl text-xs font-medium text-white bg-[#FB8500] hover:bg-[#FB8500]/90 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] transition-all`}
                  >
                    {proofUploading ? 'Submitting...' : 'Submit for verification'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function readOfflineQueue(): QueuedIncident[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as QueuedIncident[];
  } catch {
    return [];
  }
}

function writeOfflineQueue(items: QueuedIncident[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}
