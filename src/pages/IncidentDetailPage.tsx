import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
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
import { formatCountdown, formatIST, humanizeEnum } from '../lib/format';
import { KINETIC_SPRING, SeverityBadge } from '../components/motion/MotionPrimitives';
import uiStyles from '../styles/ui.module.css';
import styles from './IncidentDetail.module.css';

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

  if (!eventId) return null;

  const isCommand = role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR';
  const canAck = isCommand || role === 'ZONE_LEAD' || incident?.assigneeId === user?.id;
  const canChangeStatus = isCommand || role === 'ZONE_LEAD' || incident?.assigneeId === user?.id;
  const canEscalate = isCommand || role === 'ZONE_LEAD';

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
      <div className={styles.page}>
        <div>
          <Link to={`/command/${eventId}`} className={styles.backLink}>
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to Command Center</span>
          </Link>
        </div>

        {loading ? (
          <div className={`${uiStyles.surfaceCard} ${styles.card}`} style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
            Loading incident details...
          </div>
        ) : error || !incident ? (
          <div className={uiStyles.bannerError}>{error ?? 'Incident not found.'}</div>
        ) : (
          <div className={styles.grid}>
            <div className={styles.leftCol}>
              <section className={`${uiStyles.surfaceCard} ${styles.card}`}>
                <div className={styles.metaRow}>
                  <SeverityBadge level={incident.severity} />
                  <span>·</span>
                  <span>{humanizeEnum(incident.type)}</span>
                  <span>·</span>
                  <span>{incident.zoneName}</span>
                  <span>·</span>
                  <span
                    style={{
                      color:
                        incident.status === 'RESOLVED' || incident.status === 'CLOSED'
                          ? 'var(--status-ok)'
                          : incident.status === 'IN_PROGRESS'
                            ? 'var(--interactive-primary)'
                            : 'var(--text-primary)',
                    }}
                  >
                    {humanizeEnum(incident.status)}
                  </span>
                  {incident.escalated && (
                    <>
                      <span>·</span>
                      <SeverityBadge level="BREACH" label={`Escalated L${incident.escalationLevel}`} />
                    </>
                  )}
                </div>

                <h1 className={styles.title}>{incident.title}</h1>
                {incident.description && <p className={styles.desc}>{incident.description}</p>}

                <dl className={styles.dlGrid}>
                  <div>
                    <dt className={styles.dlLabel}>Assigned Responder</dt>
                    <dd className={styles.dlValue}>
                      {incident.assigneeName ?? 'Unassigned'} ({humanizeEnum(incident.assignedTeam)})
                    </dd>
                  </div>
                  <div>
                    <dt className={styles.dlLabel}>Reported By</dt>
                    <dd className={styles.dlValue}>{incident.reporterName ?? 'Staff'}</dd>
                  </div>
                  <div>
                    <dt className={styles.dlLabel}>Ack SLA</dt>
                    <dd className={`${styles.dlValue} tabular-nums`} style={{ fontFamily: 'var(--font-mono)' }}>
                      {incident.ackedAt ? (
                        <span style={{ color: 'var(--status-ok)' }}>
                          Acked {formatIST(incident.ackedAt)}
                        </span>
                      ) : (
                        <span
                          style={{
                            color: formatCountdown(incident.ackDueAt, nowMs).overdue
                              ? 'var(--sev-1)'
                              : 'var(--text-primary)',
                          }}
                        >
                          {formatCountdown(incident.ackDueAt, nowMs).label}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className={styles.dlLabel}>Resolve SLA</dt>
                    <dd className={`${styles.dlValue} tabular-nums`} style={{ fontFamily: 'var(--font-mono)' }}>
                      {incident.resolvedAt ? (
                        <span style={{ color: 'var(--status-ok)' }}>
                          Resolved {formatIST(incident.resolvedAt)}
                        </span>
                      ) : (
                        <span
                          style={{
                            color: formatCountdown(incident.resolveDueAt, nowMs).overdue
                              ? 'var(--sev-1)'
                              : 'var(--text-primary)',
                          }}
                        >
                          {formatCountdown(incident.resolveDueAt, nowMs).label}
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                {incident.resolutionNote && (
                  <div className={styles.resNoteBox}>
                    <div className={styles.resNoteTitle}>Resolution Note</div>
                    {incident.resolutionNote}
                  </div>
                )}
              </section>

              <section className={`${uiStyles.surfaceCard} ${styles.card}`}>
                <h2 className={styles.sectionTitle}>
                  Incident Timeline ({incident.timeline.length})
                </h2>

                <ol className={styles.timelineList}>
                  {incident.timeline.map((entry, idx) => (
                    <motion.li
                      key={entry.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...KINETIC_SPRING, delay: Math.min(idx * 0.04, 0.25) }}
                      className={styles.timelineItem}
                    >
                      <div>
                        <div className={styles.timelineHead}>
                          <span
                            style={{
                              color:
                                entry.kind === 'ESCALATED'
                                  ? 'var(--sev-1)'
                                  : entry.kind === 'RESOLVED' || entry.kind === 'ACKED'
                                    ? 'var(--status-ok)'
                                    : 'var(--interactive-primary)',
                            }}
                          >
                            {humanizeEnum(entry.kind)}
                          </span>{' '}
                          · <span style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>{entry.actorName}</span>
                        </div>
                        <div className={styles.timelineBody}>{formatTimelineDescription(entry)}</div>
                      </div>
                      <time className={`${styles.timelineTime} tabular-nums`}>
                        {formatIST(entry.at)} IST
                      </time>
                    </motion.li>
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
                    className={styles.commentForm}
                  >
                    <label htmlFor="incident-comment" className={styles.dlLabel} style={{ fontWeight: 600 }}>
                      Add Immutable Timeline Comment
                    </label>
                    <textarea
                      id="incident-comment"
                      rows={2}
                      required
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Log field observation, responder update, or handover note..."
                      className={uiStyles.fieldTextarea}
                    />
                    <div>
                      <button
                        type="submit"
                        disabled={busy || !commentText.trim()}
                        className={uiStyles.btnPrimary}
                      >
                        <MessageSquare size={14} aria-hidden="true" />
                        <span>Post Comment</span>
                      </button>
                    </div>
                  </form>
                )}
              </section>
            </div>

            <aside className={styles.rightCol}>
              {actionError && <div className={uiStyles.bannerError}>{actionError}</div>}

              <section className={`${uiStyles.surfaceCard} ${styles.actionCard}`}>
                <h2 className={styles.sectionTitle}>Response Actions</h2>

                {incident.status === 'OPEN' && canAck && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(() =>
                        apiRequest(`/api/incidents/${incident.id}/ack`, { method: 'POST' })
                      )
                    }
                    className={`${uiStyles.btnPrimary} ${styles.fullBtn}`}
                  >
                    <CheckCircle2 size={16} aria-hidden="true" />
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
                    className={`${uiStyles.btnPrimary} ${styles.fullBtn}`}
                  >
                    Mark In Progress
                  </button>
                )}

                {(incident.status === 'ACKNOWLEDGED' || incident.status === 'IN_PROGRESS') &&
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
                      className={styles.commentForm}
                      style={{ marginTop: 4, paddingTop: 12 }}
                    >
                      <label htmlFor="resolution-note" className={styles.dlLabel} style={{ fontWeight: 600 }}>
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
                        className={uiStyles.fieldTextarea}
                      />
                      <button
                        type="submit"
                        disabled={busy || resolutionNote.trim().length < 10}
                        className={`${uiStyles.btnSuccess} ${styles.fullBtn}`}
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
                    className={`${uiStyles.btnPrimary} ${styles.fullBtn}`}
                  >
                    Close Resolved Incident
                  </button>
                )}

                {incident.status === 'CLOSED' && (
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    This incident is closed. The timeline remains permanently archived.
                  </p>
                )}
              </section>

              {isCommand && incident.status !== 'CLOSED' && (
                <section className={`${uiStyles.surfaceCard} ${styles.actionCard}`}>
                  <h2 className={styles.sectionTitle}>
                    <UserCheck size={16} style={{ color: 'var(--interactive-primary)' }} aria-hidden="true" />
                    <span>Reassign Responder</span>
                  </h2>
                  <select
                    aria-label="Select responder"
                    value={reassignUserId}
                    onChange={(e) => setReassignUserId(e.target.value)}
                    className={uiStyles.fieldSelect}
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
                    className={`${uiStyles.btnGhost} ${styles.fullBtn}`}
                  >
                    Save Reassignment
                  </button>
                </section>
              )}

              {canEscalate && incident.status !== 'RESOLVED' && incident.status !== 'CLOSED' && (
                <section className={`${uiStyles.surfaceCard} ${styles.actionCard} ${styles.escalationCard}`}>
                  <h2 className={styles.sectionTitle} style={{ color: 'var(--sev-1)' }}>
                    <ShieldAlert size={16} aria-hidden="true" />
                    <span>Manual Escalation</span>
                  </h2>
                  <input
                    type="text"
                    value={escalateReason}
                    onChange={(e) => setEscalateReason(e.target.value)}
                    placeholder="Reason for escalating to next level..."
                    className={uiStyles.fieldInput}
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
                    className={`${uiStyles.btnDanger} ${styles.fullBtn}`}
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
