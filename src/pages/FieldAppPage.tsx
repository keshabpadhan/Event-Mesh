import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  CheckSquare,
  ClipboardList,
  Flame,
  HeartPulse,
  HelpCircle,
  LogOut,
  MapPin,
  Shield,
  Square,
  Store,
  UserSearch,
  Users,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { IncidentType, OccupancyBand, Severity } from '../lib/enums';
import { formatISTTimeOnly, humanizeEnum } from '../lib/format';
import en from '../lib/i18n/en.json';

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
    activeCls: 'bg-[#EF4444] text-white border-[#EF4444]',
    accentText: 'text-[#EF4444]',
  },
  {
    type: 'CROWD_SURGE',
    label: 'Crowd Surge',
    Icon: Users,
    activeCls: 'bg-[#F97316] text-[#080C14] border-[#F97316]',
    accentText: 'text-[#F97316]',
  },
  {
    type: 'STAMPEDE_RISK',
    label: 'Stampede Risk',
    Icon: AlertOctagon,
    activeCls: 'bg-[#EF4444] text-white border-[#EF4444]',
    accentText: 'text-[#EF4444]',
  },
  {
    type: 'FIGHT_OR_SECURITY',
    label: 'Security',
    Icon: Shield,
    activeCls: 'bg-[#3B82F6] text-white border-[#3B82F6]',
    accentText: 'text-[#3B82F6]',
  },
  {
    type: 'FIRE_OR_SMOKE',
    label: 'Fire / Smoke',
    Icon: Flame,
    activeCls: 'bg-[#F97316] text-[#080C14] border-[#F97316]',
    accentText: 'text-[#F97316]',
  },
  {
    type: 'LOST_PERSON',
    label: 'Lost Person',
    Icon: UserSearch,
    activeCls: 'bg-[#00E5FF] text-[#080C14] border-[#00E5FF]',
    accentText: 'text-[#00E5FF]',
  },
  {
    type: 'VENDOR_ISSUE',
    label: 'Vendor Issue',
    Icon: Store,
    activeCls: 'bg-[#8B5CF6] text-white border-[#8B5CF6]',
    accentText: 'text-[#8B5CF6]',
  },
  {
    type: 'INFRASTRUCTURE',
    label: 'Infrastructure',
    Icon: Wrench,
    activeCls: 'bg-[#F59E0B] text-[#080C14] border-[#F59E0B]',
    accentText: 'text-[#F59E0B]',
  },
  {
    type: 'OTHER',
    label: 'Other',
    Icon: HelpCircle,
    activeCls: 'bg-slate-200 text-[#080C14] border-slate-200',
    accentText: 'text-slate-400',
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

  const [activeTab, setActiveTab] = useState<'board' | 'report' | 'crowd'>('board');
  const [zones, setZones] = useState<ZoneStatus[]>([]);
  const [tasks, setTasks] = useState<FieldTask[]>([]);
  const [incidents, setIncidents] = useState<FieldIncident[]>([]);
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

  const userZoneId = useMemo(() => {
    if (!user || !eventId) return null;
    return user.assignments.find((a) => a.eventId === eventId && a.zoneId)?.zoneId ?? null;
  }, [user, eventId]);

  const fetchFieldData = useCallback(async () => {
    if (!eventId) return;
    try {
      const [crowdRes, taskRes, incRes] = await Promise.all([
        apiRequest<{ zones: ZoneStatus[] }>(`/api/events/${eventId}/crowd/current`),
        apiRequest<{ tasks: FieldTask[] }>(`/api/events/${eventId}/tasks`),
        apiRequest<{ incidents: FieldIncident[] }>(`/api/events/${eventId}/incidents`),
      ]);
      setZones(crowdRes.zones);
      setTasks(taskRes.tasks);
      setIncidents(incRes.incidents);

      const defaultZ =
        crowdRes.zones.find((z) => z.zoneId === userZoneId) ?? crowdRes.zones[0];
      if (defaultZ) {
        setIncZoneId((prev) => prev || defaultZ.zoneId);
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

  const myIncidents = useMemo(
    () =>
      incidents.filter(
        (i) =>
          i.assigneeId === user?.id && i.status !== 'RESOLVED' && i.status !== 'CLOSED'
      ),
    [incidents, user]
  );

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
    <div className="min-h-screen bg-transparent text-slate-100 pb-20">
      {/* Compact Top App Bar (48px) */}
      <header className="sticky top-0 z-30 h-12 bg-[#0F172A]/85 backdrop-blur-md text-slate-100 px-4 flex items-center justify-between gap-4 border-b border-[#1E293B]">
        <span
          className="font-bold text-sm tracking-tight text-[#00E5FF] whitespace-nowrap truncate"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {en.brand}
        </span>

        <div className="flex items-center gap-3 shrink-0">
          {(role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR' || role === 'ZONE_LEAD') && (
            <Link
              to={`/command/${eventId}`}
              className="text-xs font-medium text-[#00E5FF] hover:text-cyan-200 whitespace-nowrap"
            >
              Command
            </Link>
          )}
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/login', { replace: true });
            }}
            aria-label="Sign out"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-4 space-y-4">
        {queuedCount > 0 && (
          <div className="p-3 bg-[#F59E0B]/15 border border-[#F59E0B]/40 rounded-lg text-xs text-amber-200 flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
            <span>
              {queuedCount} incident report(s) queued offline — retrying every 10s.
            </span>
          </div>
        )}

        {activeTab === 'board' && (
          <div className="space-y-4">
            {/* Tactical Emergency SOS Report CTA */}
            <button
              type="button"
              onClick={() => setActiveTab('report')}
              className="w-full min-h-[56px] px-4 py-3.5 bg-[#EF4444] hover:bg-rose-500 active:scale-[0.99] text-white font-bold text-base rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <AlertOctagon className="w-5 h-5" aria-hidden="true" />
              <span>{en.field.reportCta}</span>
            </button>

            {/* Current Zone Status */}
            {currentZone && (
              <section className="bg-[#0F172A]/80 backdrop-blur-md border border-[#1E293B] rounded-lg p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-400">Current Zone</div>
                    <h2 className="text-base font-semibold text-white">
                      {currentZone.zoneName}
                    </h2>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div
                      className={`text-xl font-bold ${
                        currentZone.band === 'CRITICAL'
                          ? 'text-[#EF4444]'
                          : currentZone.band === 'WARN'
                            ? 'text-[#F59E0B]'
                            : currentZone.band === 'STALE'
                              ? 'text-slate-400'
                              : 'text-[#10B981]'
                      }`}
                    >
                      {currentZone.band === 'STALE'
                        ? 'Stale'
                        : `${Math.round(currentZone.occupancyPct)}%`}
                    </div>
                    <div className="text-xs text-slate-400">
                      {currentZone.count} / {currentZone.capacity}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Open Incidents Assigned to Me */}
            <section className="bg-[#0F172A]/80 backdrop-blur-md border border-[#1E293B] rounded-lg p-4">
              <h2 className="text-sm font-semibold text-white pb-2 border-b border-[#1E293B]">
                My Assigned Incidents ({myIncidents.length})
              </h2>
              {loading ? (
                <p className="py-4 text-xs text-slate-400">{en.common.loading}</p>
              ) : myIncidents.length === 0 ? (
                <p className="py-4 text-xs text-slate-400">
                  No open incidents currently assigned to you.
                </p>
              ) : (
                <ul className="divide-y divide-[#1E293B] mt-1">
                  {myIncidents.map((inc) => (
                    <li key={inc.id} className="py-2.5">
                      <Link
                        to={`/command/${eventId}/incidents/${inc.id}`}
                        className="min-h-[44px] flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-sm font-medium text-slate-100">
                            {inc.title}
                          </div>
                          <div className="text-xs text-slate-400">
                            <span
                              className={
                                inc.severity === 'SEV1'
                                  ? 'text-[#EF4444] font-semibold'
                                  : inc.severity === 'SEV2'
                                    ? 'text-[#F59E0B] font-semibold'
                                    : 'text-slate-300'
                              }
                            >
                              {inc.severity}
                            </span>{' '}
                            · {inc.zoneName} · {humanizeEnum(inc.status)}
                          </div>
                        </div>
                        <span className="text-xs font-medium text-[#00E5FF] shrink-0">
                          Details
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Assigned Tasks */}
            <section className="bg-[#0F172A]/80 backdrop-blur-md border border-[#1E293B] rounded-lg p-4">
              <h2 className="text-sm font-semibold text-white pb-2 border-b border-[#1E293B]">
                My Tasks ({myTasks.length})
              </h2>
              {myTasks.length === 0 ? (
                <p className="py-4 text-xs text-slate-400">No tasks assigned directly to you.</p>
              ) : (
                <ul className="divide-y divide-[#1E293B] mt-1">
                  {myTasks.map((t) => {
                    const done = t.status === 'DONE';
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => void handleToggleTask(t)}
                          className="w-full min-h-[52px] py-2.5 text-left flex items-start gap-3 cursor-pointer"
                        >
                          {done ? (
                            <CheckSquare
                              className="w-6 h-6 text-[#10B981] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                          ) : (
                            <Square
                              className="w-6 h-6 text-slate-500 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0">
                            <div
                              className={`text-sm font-medium ${
                                done ? 'line-through text-slate-500' : 'text-slate-100'
                              }`}
                            >
                              {t.title}
                            </div>
                            <div className="text-xs text-slate-400 mt-0.5">
                              {humanizeEnum(t.phase)} · {t.zoneName ?? 'Venue-wide'}
                              {t.overdue && !done ? (
                                <span className="text-[#F59E0B] font-medium"> · Overdue</span>
                              ) : null}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}

        {activeTab === 'report' && (
          <section className="bg-[#0F172A]/80 backdrop-blur-md border border-[#1E293B] rounded-lg p-4 sm:p-6">
            <h1 className="text-lg font-bold text-white">Report Incident</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Select incident type, severity, and zone for immediate dispatch.
            </p>

            {reportBanner && (
              <div
                className={`mt-4 p-3 rounded-md border text-sm font-medium ${
                  reportBanner.kind === 'ok'
                    ? 'bg-[#10B981]/15 border-[#10B981]/40 text-emerald-200'
                    : reportBanner.kind === 'offline'
                      ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-amber-200'
                      : 'bg-[#EF4444]/15 border-[#EF4444]/40 text-rose-200'
                }`}
              >
                {reportBanner.text}
              </div>
            )}

            <form onSubmit={handleSubmitIncident} className="mt-4 space-y-5">
              {/* Tactical Color-Coded Type Grid */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Incident Type
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {INCIDENT_TYPE_OPTIONS.map(({ type, label, Icon, activeCls, accentText }) => {
                    const selected = incType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setIncType(type)}
                        className={`min-h-[60px] p-2 rounded-md border flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors cursor-pointer ${
                          selected
                            ? activeCls
                            : 'bg-[#080C14] text-slate-200 border-[#1E293B] hover:border-slate-600'
                        }`}
                      >
                        <Icon
                          className={`w-5 h-5 ${selected ? '' : accentText}`}
                          aria-hidden="true"
                        />
                        <span className="text-center leading-tight">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3 Large Severity Buttons */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Severity
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        value: 'SEV1',
                        label: 'SEV-1 Critical',
                        activeCls: 'bg-[#EF4444] text-white border-[#EF4444]',
                      },
                      {
                        value: 'SEV2',
                        label: 'SEV-2 High',
                        activeCls: 'bg-[#F59E0B] text-[#080C14] border-[#F59E0B]',
                      },
                      {
                        value: 'SEV3',
                        label: 'SEV-3 Minor',
                        activeCls: 'bg-[#3B82F6] text-white border-[#3B82F6]',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setIncSeverity(opt.value)}
                      className={`min-h-[48px] px-2 rounded-md border text-xs font-bold transition-colors cursor-pointer ${
                        incSeverity === opt.value
                          ? opt.activeCls
                          : 'bg-[#080C14] text-slate-300 border-[#1E293B] hover:border-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Zone Selector + GPS button */}
              <div>
                <label
                  htmlFor="field-zone"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Zone
                </label>
                <div className="flex gap-2">
                  <select
                    id="field-zone"
                    required
                    value={incZoneId}
                    onChange={(e) => setIncZoneId(e.target.value)}
                    className="flex-1 min-h-[44px] px-3 text-sm border border-[#1E293B] rounded-md bg-[#080C14] text-slate-100"
                  >
                    {zones.map((z) => (
                      <option key={z.zoneId} value={z.zoneId}>
                        {z.zoneName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleDetectZone}
                    className="min-h-[44px] px-3 bg-slate-800 hover:bg-slate-700 text-[#00E5FF] border border-[#1E293B] rounded-md inline-flex items-center gap-1 text-xs font-medium cursor-pointer shrink-0"
                  >
                    <MapPin className="w-4 h-4" aria-hidden="true" />
                    <span>GPS</span>
                  </button>
                </div>
              </div>

              {/* Short Description */}
              <div>
                <label
                  htmlFor="field-title"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Short Description
                </label>
                <input
                  id="field-title"
                  type="text"
                  required
                  value={incTitle}
                  onChange={(e) => setIncTitle(e.target.value)}
                  placeholder="e.g., Attendee fainted near north counter"
                  className="w-full min-h-[44px] px-3 text-sm bg-[#080C14] text-slate-100 placeholder:text-slate-500 border border-[#1E293B] rounded-md focus:outline-none focus:ring-2 focus:ring-[#00E5FF]"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[52px] bg-[#EF4444] hover:bg-rose-500 text-white font-bold text-sm rounded-md cursor-pointer"
              >
                {en.field.submitIncident}
              </button>
            </form>
          </section>
        )}

        {activeTab === 'crowd' && canSubmitCrowd && (
          <section className="bg-[#0F172A]/80 backdrop-blur-md border border-[#1E293B] rounded-lg p-5 space-y-5">
            <div>
              <h1 className="text-lg font-bold text-white">Manual Crowd Counter</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Adjust headcount and save a MANUAL reading for live occupancy alerts.
              </p>
            </div>

            <div>
              <label
                htmlFor="crowd-zone-select"
                className="block text-xs font-semibold text-slate-300 mb-1.5"
              >
                Zone
              </label>
              <select
                id="crowd-zone-select"
                value={crowdZoneId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setCrowdZoneId(nextId);
                  const found = zones.find((z) => z.zoneId === nextId);
                  if (found) {
                    setCrowdCount(found.count);
                    setCrowdSavedAt(found.lastReadingAt);
                  }
                }}
                className="w-full min-h-[44px] px-3 text-sm border border-[#1E293B] rounded-md bg-[#080C14] text-slate-100"
              >
                {zones.map((z) => (
                  <option key={z.zoneId} value={z.zoneId}>
                    {z.zoneName} (Cap: {z.capacity})
                  </option>
                ))}
              </select>
            </div>

            <div className="p-5 bg-[#080C14] border border-[#1E293B] rounded-lg text-center">
              <div className="text-4xl font-bold font-mono tabular-nums text-[#00E5FF]">
                {crowdCount.toLocaleString()}
              </div>
              {activeCrowdZone && (
                <div className="mt-1 text-xs font-mono tabular-nums text-slate-300">
                  {Math.round((crowdCount / activeCrowdZone.capacity) * 100)}% of{' '}
                  {activeCrowdZone.capacity.toLocaleString()} capacity
                </div>
              )}
              <div className="mt-1 text-xs text-slate-400">
                Last updated: {formatISTTimeOnly(crowdSavedAt)} IST
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[-50, -10, 10, 50].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => setCrowdCount((c) => Math.max(0, c + delta))}
                  className="min-h-[52px] bg-[#080C14] hover:bg-slate-800 border border-[#1E293B] rounded-md font-mono font-bold text-base text-slate-100 cursor-pointer"
                >
                  {delta > 0 ? `+${delta}` : delta}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleSaveCrowdReading()}
              className="w-full min-h-[52px] bg-[#00E5FF] hover:bg-cyan-300 text-[#080C14] font-bold text-sm rounded-md cursor-pointer"
            >
              {en.field.saveReading}
            </button>

            {crowdStatusMsg && (
              <p className="text-sm font-medium text-[#10B981] text-center">
                {crowdStatusMsg}
              </p>
            )}
          </section>
        )}
      </main>

      {/* Fixed Thumb-Zone Bottom Tab Bar (56px) */}
      <nav
        aria-label="Field navigation"
        className="fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#0F172A]/95 backdrop-blur-md border-t border-[#1E293B]"
      >
        <div
          className={`max-w-4xl mx-auto h-full grid ${
            canSubmitCrowd ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('board')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              activeTab === 'board' ? 'text-[#00E5FF]' : 'text-slate-400'
            }`}
          >
            <ClipboardList className="w-5 h-5" aria-hidden="true" />
            <span>{en.field.tabs.board}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('report')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              activeTab === 'report' ? 'text-[#EF4444]' : 'text-slate-400'
            }`}
          >
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            <span>{en.field.tabs.report}</span>
          </button>

          {canSubmitCrowd && (
            <button
              type="button"
              onClick={() => setActiveTab('crowd')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                activeTab === 'crowd' ? 'text-[#00E5FF]' : 'text-slate-400'
              }`}
            >
              <Users className="w-5 h-5" aria-hidden="true" />
              <span>{en.field.tabs.crowd}</span>
            </button>
          )}
        </div>
      </nav>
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
