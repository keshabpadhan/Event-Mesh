import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MessageSquare,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../lib/api';
import { useEventStream } from '../hooks/useEventStream';
import {
  formatCountdown,
  formatIST,
  humanizeEnum,
} from '../lib/format';
import { useThemeUI } from '../lib/theme-ui';

interface TimelineEntry {
  id: string;
  kind: string;
  actorId: string | null;
  actorName: string;
  payload: Record<string, any>;
  at: string;
}

interface IncidentDetail {
  id: string;
  eventId: string;
  zoneId: string;
  zoneName: string;
  type: string;
  severity: 'SEV1' | 'SEV2' | 'SEV3';
  title: string;
  description: string;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  escalationLevel: number;
  escalated: boolean;
  assignedTeam: string;
  assigneeId: string | null;
  assigneeName: string | null;
  reporterId: string;
  reporterName: string | null;
  reportedAt: string;
  ackDueAt: string;
  ackedAt: string | null;
  resolveDueAt: string;
  resolvedAt: string | null;
  resolutionNote: string | null;
  timeline: TimelineEntry[];
}

interface StaffItem {
  userId: string;
  name: string;
  role: string;
  zoneName: string | null;
  onDuty: boolean;
}

export default function IncidentDetailPage() {
  const { eventId, id } = useParams<{ eventId: string; id: string }>();
  const { user, getEventRole } = useAuth();
  const role = eventId ? getEventRole(eventId) : null;

  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [resolutionNote, setResolutionNote] = useState('');
  const [reassignUserId, setReassignUserId] = useState('');
  const [escalateReason, setEscalateReason] = useState('');
  const [commentText, setCommentText] = useState('');
  const ui = useThemeUI();

  const fetchDetail = useCallback(async () => {
    if (!id || !eventId) return;
    try {
      const [incRes, staffRes] = await Promise.all([
        apiRequest<{ incident: IncidentDetail }>(`/api/incidents/${id}`),
        apiRequest<{ staff: StaffItem[] }>(`/api/events/${eventId}/staff`),
      ]);
      setIncident(incRes.incident);
      setStaff(staffRes.staff);
      if (incRes.incident.assigneeId) {
        setReassignUserId(incRes.incident.assigneeId);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load incident.');
    } finally {
      setLoading(false);
    }
  }, [id, eventId]);

  useEffect(() => {
    void fetchDetail();
  }, [fetchDetail]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEventStream(eventId, {
    onEvent: (msg) => {
      if (msg.type === 'incident.updated' && msg.data?.id === id) {
        void fetchDetail();
      }
    },
    onReconnect: fetchDetail,
  });

  if (!eventId || !id) return null;

  const isCommand = role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR';
  const canAck = isCommand || role === 'ZONE_LEAD';
  const canEscalate = isCommand || role === 'ZONE_LEAD';
  const canChangeStatus =
    isCommand || role === 'ZONE_LEAD' || incident?.assigneeId === user?.id;

  const runAction = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await fetchDetail();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell eventId={eventId}>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <Link
            to={isCommand || role === 'ZONE_LEAD' ? `/command/${eventId}` : `/field/${eventId}`}
            className={`inline-flex items-center gap-1.5 text-sm font-medium ${ui.textMuted} hover:text-[#1E3A8A] transition-colors`}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Operations</span>
          </Link>
        </div>

        {loading ? (
          <div className={`bg-${ui.isLight ? 'white' : '#080C14'} border ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'} rounded-lg p-8 text-sm ${ui.textMuted}`}>
            Loading incident details...
          </div>
        ) : error || !incident ? (
          <div className="bg-[#EF4444]/15 border border-[#EF4444]/40 rounded-lg p-6 text-sm text-rose-200">
            {error ?? 'Incident not found.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Incident Summary & Timeline */}
            <div className="lg:col-span-8 space-y-5">
              <section className={`bg-${ui.isLight ? 'white' : '#080C14'} border ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'} rounded-lg p-6 ${ui.shadow}`}>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span
                    className={`inline-flex items-center gap-1 font-mono ${incident.severity === 'SEV1'
                      ? 'text-[#EF4444]'
                      : incident.severity === 'SEV2'
                        ? 'text-[#F59E0B]'
                        : 'text-slate-300'
                      }`}
                  >
                    {incident.severity === 'SEV1' ? (
                      <AlertOctagon className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{incident.severity}</span>
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-300">{humanizeEnum(incident.type)}</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-300">{incident.zoneName}</span>
                  <span className="text-slate-600">·</span>
                  <span
                    className={
                      incident.status === 'RESOLVED' || incident.status === 'CLOSED'
                        ? 'text-[#10B981]'
                        : incident.status === 'IN_PROGRESS'
                          ? 'text-[#3B82F6]'
                          : ui.isLight ? ui.textPrimary : 'text-white'
                    }
                  >
                    {humanizeEnum(incident.status)}
                  </span>
                  {incident.escalated && (
                    <>
                      <span className="text-slate-600">·</span>
                      <span className="text-[#EF4444]">
                        Escalated L{incident.escalationLevel}
                      </span>
                    </>
                  )}
                </div>

                <h1 className={`mt-2 text-xl font-bold ${ui.textPrimary}`}>{incident.title}</h1>
                {incident.description && (
                  <p className={`mt-2 text-sm ${ui.textSecondary} leading-relaxed`}>
                    {incident.description}
                  </p>
                )}

                <dl className={`mt-5 pt-4 border-t ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'} grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs`}>
                  <div>
                    <dt className={`text-slate-500`}>Assigned Responder</dt>
                    <dd className={`mt-0.5 font-medium ${ui.textPrimary}`}>
                      {incident.assigneeName ?? 'Unassigned'} ({humanizeEnum(incident.assignedTeam)})
                    </dd>
                  </div>
                  <div>
                    <dt className={`text-slate-500`}>Reported By</dt>
                    <dd className={`mt-0.5 font-medium ${ui.textPrimary}`}>
                      {incident.reporterName ?? 'Staff'}
                    </dd>
                  </div>
                  <div>
                    <dt className={`text-slate-500`}>Ack SLA</dt>
                    <dd className="mt-0.5 font-mono tabular-nums font-medium">
                      {incident.ackedAt ? (
                        <span className="text-[#10B981]">
                          Acked {formatIST(incident.ackedAt)}
                        </span>
                      ) : (
                        <span
                          className={
                            formatCountdown(incident.ackDueAt, nowMs).overdue
                              ? 'text-[#EF4444] font-bold'
                              : `${ui.textPrimary}`
                          }
                        >
                          {formatCountdown(incident.ackDueAt, nowMs).label}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Resolve SLA</dt>
                    <dd className="mt-0.5 font-mono tabular-nums font-medium">
                      {incident.resolvedAt ? (
                        <span className="text-[#10B981]">
                          Resolved {formatIST(incident.resolvedAt)}
                        </span>
                      ) : (
                        <span
                          className={
                            formatCountdown(incident.resolveDueAt, nowMs).overdue
                              ? 'text-[#EF4444] font-bold'
                              : `${ui.textPrimary}`
                          }
                        >
                          {formatCountdown(incident.resolveDueAt, nowMs).label}
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                {incident.resolutionNote && (
                  <div className="mt-4 p-3.5 rounded-md bg-[#10B981]/15 border border-[#10B981]/40 text-sm text-emerald-700">
                    <div className="text-xs font-semibold text-[#10B981] mb-1">
                      Resolution Note
                    </div>
                    {incident.resolutionNote}
                  </div>
                )}
              </section>

              {/* Chronological Timeline */}
              <section className={`bg-${ui.isLight ? 'white' : '#080C14'} border ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'} rounded-lg p-6`}>
                <h2 className={`text-base font-semibold ${ui.textPrimary} pb-3 border-b ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'}`}>
                  Incident Timeline ({incident.timeline.length})
                </h2>

                <ol className="mt-4 space-y-4">
                  {incident.timeline.map((entry) => (
                    <li
                      key={entry.id}
                      className={`pb-4 border-b ${ui.isLight ? 'border-[#E2E8F0]/50' : 'border-white/10'} last:border-b-0 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2`}
                    >
                      <div>
                        <div className={`text-xs font-semibold ${ui.textPrimary}`}>
                          <span
                            className={
                              entry.kind === 'ESCALATED'
                                ? 'text-[#EF4444]'
                                : entry.kind === 'RESOLVED' || entry.kind === 'ACKED'
                                  ? 'text-[#10B981]'
                                  : 'text-[#1E3A8A]'
                            }
                          >
                            {humanizeEnum(entry.kind)}
                          </span>{' '}
                          · <span className={`font-normal ${ui.textMuted}`}>{entry.actorName}</span>
                        </div>
                        <div className={`mt-1 text-sm ${ui.textSecondary}`}>
                          {formatTimelineDescription(entry)}
                        </div>
                      </div>
                      <time className={`text-xs font-mono tabular-nums ${ui.textMuted} shrink-0`}>
                        {formatIST(entry.at)} IST
                      </time>
                    </li>
                  ))}
                </ol>

                {role !== 'AUDITOR' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!commentText.trim()) return;
                      void runAction(async () => {
                        await apiRequest(`/api/incidents/${incident.id}/comments`, {
                          method: 'POST',
                          body: { text: commentText.trim() },
                        });
                        setCommentText('');
                      });
                    }}
                    className={`mt-5 pt-4 border-t ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'} space-y-2.5`}
                  >
                    <label
                      htmlFor="incident-comment"
                      className={`block text-xs font-semibold ${ui.textBody}`}
                    >
                      Add Immutable Timeline Comment
                    </label>
                    <textarea
                      id="incident-comment"
                      rows={2}
                      required
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Log field observation, responder update, or handover note..."
                      className={`w-full p-2.5 text-sm bg-${ui.isLight ? 'white' : '#080C14'} ${ui.input} placeholder:${ui.inputPlaceholder} border border-${ui.isLight ? '#E2E8F0' : 'white/10'} rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]`}
                    />
                    <button
                      type="submit"
                      disabled={busy || !commentText.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1E3A8A] hover:bg-[#1E40AF] border border-[#1E3A8A] disabled:opacity-50 kw-white text-xs font-semibold rounded-md cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
                      <span>Post Comment</span>
                    </button>
                  </form>
                )}
              </section>
            </div>

            {/* Right: Operational Actions */}
            <aside className="lg:col-span-4 space-y-4">
              {actionError && (
                <div className="p-3.5 rounded-md bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs text-rose-200">
                  {actionError}
                </div>
              )}

              {/* Workflow Actions */}
              <section className={`bg-${ui.isLight ? 'white' : '#080C14'} border ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'} rounded-lg p-5 space-y-4`}>
                <h2 className={`text-sm font-semibold ${ui.textPrimary} pb-2 border-b ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'}`}>
                  Response Actions
                </h2>

                {incident.status === 'OPEN' && canAck && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(() =>
                        apiRequest(`/api/incidents/${incident.id}/ack`, { method: 'POST' })
                      )
                    }
                    className="w-full h-10 px-4 bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-60 kw-white text-sm font-bold rounded-md inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>Acknowledge Incident</span>
                  </button>
                )}

                {incident.status === 'ACKNOWLEDGED' && canChangeStatus && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(() =>
                        apiRequest(`/api/incidents/${incident.id}/status`, {
                          method: 'POST',
                          body: { status: 'IN_PROGRESS' },
                        })
                      )
                    }
                    className="w-full h-10 px-4 bg-[#3B82F6] hover:bg-blue-600 disabled:opacity-60 kw-white text-sm font-semibold rounded-md cursor-pointer"
                  >
                    Mark In Progress
                  </button>
                )}

                {(incident.status === 'ACKNOWLEDGED' ||
                  incident.status === 'IN_PROGRESS') &&
                  canChangeStatus && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void runAction(() =>
                          apiRequest(`/api/incidents/${incident.id}/status`, {
                            method: 'POST',
                            body: {
                              status: 'RESOLVED',
                              resolutionNote: resolutionNote.trim(),
                            },
                          })
                        );
                      }}
                      className={`space-y-2 pt-2 border-t ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'}`}
                    >
                      <label
                        htmlFor="resolution-note"
                        className={`block text-xs font-semibold ${ui.textBody}`}
                      >
                        Resolve Incident (note min 10 chars)
                      </label>
                      <textarea
                        id="resolution-note"
                        rows={3}
                        required
                        minLength={10}
                        value={resolutionNote}
                        onChange={(e) => setResolutionNote(e.target.value)}
                        placeholder="Describe root cause and resolution steps taken..."
                        className={`w-full p-2.5 text-sm bg-${ui.isLight ? 'white' : '#080C14'} ${ui.input} placeholder:${ui.inputPlaceholder} border border-${ui.isLight ? '#E2E8F0' : 'white/10'} rounded-md focus:outline-none focus:ring-2 focus:ring-[#10B981]`}
                      />
                      <button
                        type="submit"
                        disabled={busy || resolutionNote.trim().length < 10}
                        className="w-full h-10 px-4 bg-[#10B981] hover:bg-emerald-400 disabled:opacity-50 text-[#080C14] text-sm font-bold rounded-md cursor-pointer"
                      >
                        Resolve Incident
                      </button>
                    </form>
                  )}

                {incident.status === 'RESOLVED' && canChangeStatus && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(() =>
                        apiRequest(`/api/incidents/${incident.id}/status`, {
                          method: 'POST',
                          body: { status: 'CLOSED' },
                        })
                      )
                    }
                    className="w-full h-10 px-4 bg-[#1E3A8A] hover:bg-[#1E40AF] border border-[#1E3A8A] disabled:opacity-60 kw-white text-sm font-semibold rounded-md cursor-pointer"
                  >
                    Close Resolved Incident
                  </button>
                )}

                {incident.status === 'CLOSED' && (
                  <p className={`text-xs ${ui.textMuted}`}>
                    This incident is closed. The timeline remains permanently archived.
                  </p>
                )}
              </section>

              {/* Reassign */}
              {isCommand && incident.status !== 'CLOSED' && (
                <section className={`bg-${ui.isLight ? 'white' : '#080C14'} border ${ui.isLight ? 'border-[#E2E8F0]' : 'border-white/10'} rounded-lg p-5 space-y-3`}>
                  <h2 className={`text-sm font-semibold ${ui.textPrimary} flex items-center gap-1.5`}>
                    <UserCheck className="w-4 h-4 text-[#1E3A8A]" aria-hidden="true" />
                    <span>Reassign Responder</span>
                  </h2>
                  <select
                    aria-label="Select responder"
                    value={reassignUserId}
                    onChange={(e) => setReassignUserId(e.target.value)}
                    className={`w-full h-10 px-2.5 text-sm ${ui.input} focus:outline-none transition-colors`}
                  >
                    <option value="">Choose staff member...</option>
                    {staff.map((s) => (
                      <option key={s.userId} value={s.userId}>
                        {s.name} — {humanizeEnum(s.role)} {s.onDuty ? '' : '(Off Duty)'}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy || !reassignUserId}
                    onClick={() =>
                      void runAction(() =>
                        apiRequest(`/api/incidents/${incident.id}/assign`, {
                          method: 'POST',
                          body: { assigneeId: reassignUserId },
                        })
                      )
                    }
                    className={`w-full h-9 px-3 bg-${ui.isLight ? '#F8FAFC' : '#1E293B'} border border-${ui.isLight ? '#E2E8F0' : 'white/10'} ${ui.textPrimary} text-xs font-semibold rounded-md cursor-pointer`}
                  >
                    Save Reassignment
                  </button>
                </section>
              )}

              {/* Manual Escalation */}
              {canEscalate &&
                incident.status !== 'RESOLVED' &&
                incident.status !== 'CLOSED' && (
                  <section className={`bg-${ui.isLight ? 'white' : '#080C14'} border border-[#EF4444]/40 rounded-lg p-5 space-y-3`}>
                    <h2 className="text-sm font-semibold text-[#EF4444] flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                      <span>Manual Escalation</span>
                    </h2>
                    <input
                      type="text"
                      value={escalateReason}
                      onChange={(e) => setEscalateReason(e.target.value)}
                      placeholder="Reason for escalating to next level..."
                      className={`w-full h-9 px-3 text-sm ${ui.input} focus:outline-none transition-colors`}
                    />
                    <button
                      type="button"
                      disabled={busy || escalateReason.trim().length < 3}
                      onClick={() =>
                        void runAction(async () => {
                          await apiRequest(`/api/incidents/${incident.id}/escalate`, {
                            method: 'POST',
                            body: { reason: escalateReason.trim() },
                          });
                          setEscalateReason('');
                        })
                      }
                      className="w-full h-9 px-3 bg-[#EF4444] hover:bg-rose-500 disabled:opacity-50 kw-white text-xs font-bold rounded-md cursor-pointer"
                    >
                      Escalate Now
                    </button>
                  </section>
                )}
            </aside>
          </div>
        )}
      </div>
    </AppShell>
  );
}

function formatTimelineDescription(entry: TimelineEntry): string {
  const p = entry.payload ?? {};
  switch (entry.kind) {
    case 'CREATED':
      return `Reported ${p.severity ?? ''} ${p.type ? humanizeEnum(p.type) : ''} incident in ${p.zoneName ?? 'zone'}.`;
    case 'ROUTED':
      return `${p.reason ?? 'Routed'} → ${p.assigneeName ?? humanizeEnum(p.assignedTeam ?? 'TEAM')}`;
    case 'ACKED':
      return `Acknowledged by ${p.ackedBy ?? entry.actorName}${p.withinSla === false ? ' (after Ack SLA)' : ' (within Ack SLA)'}.`;
    case 'ASSIGNED':
      return `Reassigned from ${p.oldAssigneeName ?? 'Unassigned'} to ${p.newAssigneeName ?? 'responder'}.`;
    case 'STATUS_CHANGED':
      return `Status changed from ${humanizeEnum(p.from ?? '')} to ${humanizeEnum(p.to ?? '')}.`;
    case 'RESOLVED':
      return `Resolved: ${p.resolutionNote ?? ''}`;
    case 'ESCALATED':
      return `Escalated L${p.fromLevel ?? 0} → L${p.toLevel ?? 1} (${humanizeEnum(p.targetRole ?? '')}): ${p.reason ?? ''}`;
    case 'NOTIFIED':
      return p.message ?? `Reminder notification #${p.notifyCount ?? 1} dispatched.`;
    case 'COMMENT':
      return p.text ?? '';
    default:
      return JSON.stringify(p);
  }
}
