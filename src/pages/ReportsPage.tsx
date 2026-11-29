import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../components/AppShell';
import { apiRequest, ApiError } from '../lib/api';
import {
  formatDuration,
  formatIST,
  formatISTTimeOnly,
  humanizeEnum,
} from '../lib/format';
import en from '../lib/i18n/en.json';

interface ReportPayload {
  generatedAt: string;
  event: {
    id: string;
    name: string;
    type: string;
    venue: string;
    status: string;
    startsAt: string;
    endsAt: string;
    expectedAttendance: number;
  };
  totalAuditEvents: number;
  metrics: {
    bySeverity: Array<{
      severity: string;
      total: number;
      ackedCount: number;
      resolvedCount: number;
      mttaSeconds: number | null;
      mttrSeconds: number | null;
      slaCompliancePct: number | null;
    }>;
    peakOccupancyByZone: Array<{
      zoneId: string;
      zoneName: string;
      capacity: number;
      peakCount: number;
      peakOccupancyPct: number;
      peakAt: string | null;
    }>;
    alertCountByKind: Record<string, number>;
    alertsByBucket15m: Array<{
      bucketStart: string;
      total: number;
    }>;
    taskCompletionByPhase: Array<{
      phase: string;
      total: number;
      done: number;
      completionPct: number;
    }>;
    escalations: {
      totalEscalated: number;
      resolvedAfterEscalation: number;
      resolvedPct: number;
    };
  };
  majorIncidents: Array<{
    id: string;
    title: string;
    type: string;
    severity: string;
    status: string;
    escalated: boolean;
    escalationLevel: number;
    zoneName: string;
    reporterName: string;
    assigneeName: string | null;
    reportedAt: string;
    ackedAt: string | null;
    resolvedAt: string | null;
    resolutionNote: string | null;
    timeline: Array<{
      id: string;
      kind: string;
      actorName: string;
      payload: Record<string, any>;
      at: string;
    }>;
  }>;
}

interface AuditPage {
  items: Array<{
    id: string;
    actorName: string;
    action: string;
    entity: string;
    entityId: string;
    at: string;
  }>;
  page: number;
  total: number;
  totalPages: number;
}

export default function ReportsPage() {
  const { eventId } = useParams<{ eventId: string }>();

  const [report, setReport] = useState<ReportPayload | null>(null);
  const [audit, setAudit] = useState<AuditPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [entityFilter, setEntityFilter] = useState('');
  const [auditPage, setAuditPage] = useState(1);

  const fetchReport = useCallback(async () => {
    if (!eventId) return;
    try {
      const res = await apiRequest<{ report: ReportPayload }>(`/api/events/${eventId}/report`);
      setReport(res.report);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load post-event report.');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  const fetchAudit = useCallback(async () => {
    if (!eventId) return;
    const qs = new URLSearchParams({ page: String(auditPage) });
    if (entityFilter) qs.set('entity', entityFilter);
    try {
      const res = await apiRequest<AuditPage>(`/api/events/${eventId}/audit?${qs.toString()}`);
      setAudit(res);
    } catch {
      // handled by report error state if forbidden
    }
  }, [eventId, auditPage, entityFilter]);

  useEffect(() => {
    void fetchReport();
  }, [fetchReport]);

  useEffect(() => {
    void fetchAudit();
  }, [fetchAudit]);

  if (!eventId) return null;

  return (
    <AppShell eventId={eventId}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {en.reports.title}
            </h1>
            {report && (
              <p className="text-xs text-slate-500 mt-0.5">
                {report.event.name} · {report.event.venue} · Generated {formatIST(report.generatedAt)} IST
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-2 px-4 py-2 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>{en.reports.print}</span>
          </button>
        </div>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-sm text-slate-500">
            {en.common.loading}
          </div>
        ) : error || !report ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-sm text-red-800">
            {error ?? 'Report unavailable.'}
          </div>
        ) : (
          <>
            {/* Executive Summary Metrics */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 print-break-inside-avoid">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">
                  {en.reports.metricsTitle}
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  Escalations: {report.metrics.escalations.totalEscalated} ({report.metrics.escalations.resolvedPct}% resolved) · Audit Rows: {report.totalAuditEvents}
                </span>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-2 pr-4">Severity</th>
                      <th className="py-2 pr-4 text-right">Total</th>
                      <th className="py-2 pr-4 text-right">Acknowledged</th>
                      <th className="py-2 pr-4 text-right">Resolved</th>
                      <th className="py-2 pr-4 text-right">MTTA</th>
                      <th className="py-2 pr-4 text-right">MTTR</th>
                      <th className="py-2 text-right">SLA Compliance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {report.metrics.bySeverity.map((row) => (
                      <tr key={row.severity}>
                        <td className="py-2.5 pr-4 font-sans font-semibold text-slate-900">
                          {row.severity}
                        </td>
                        <td className="py-2.5 pr-4 text-right">{row.total}</td>
                        <td className="py-2.5 pr-4 text-right">{row.ackedCount}</td>
                        <td className="py-2.5 pr-4 text-right">{row.resolvedCount}</td>
                        <td className="py-2.5 pr-4 text-right">
                          {formatDuration(row.mttaSeconds)}
                        </td>
                        <td className="py-2.5 pr-4 text-right">
                          {formatDuration(row.mttrSeconds)}
                        </td>
                        <td className="py-2.5 text-right">
                          {row.slaCompliancePct !== null ? `${row.slaCompliancePct}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Peak Occupancy & Task Completion */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 print-break-inside-avoid">
                <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
                  {en.reports.peakOccupancyTitle}
                </h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                        <th className="py-2 pr-3">Zone</th>
                        <th className="py-2 pr-3 text-right">Peak Count</th>
                        <th className="py-2 pr-3 text-right">Peak %</th>
                        <th className="py-2 text-right">Time (IST)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {report.metrics.peakOccupancyByZone.map((z) => (
                        <tr key={z.zoneId}>
                          <td className="py-2 pr-3 font-sans font-medium text-slate-900">
                            {z.zoneName}
                          </td>
                          <td className="py-2 pr-3 text-right">
                            {z.peakCount.toLocaleString()} / {z.capacity.toLocaleString()}
                          </td>
                          <td
                            className={`py-2 pr-3 text-right font-semibold ${
                              z.peakOccupancyPct >= 95
                                ? 'text-[#DC2626]'
                                : z.peakOccupancyPct >= 80
                                  ? 'text-[#D97706]'
                                  : 'text-slate-900'
                            }`}
                          >
                            {z.peakOccupancyPct}%
                          </td>
                          <td className="py-2 text-right text-xs text-slate-500">
                            {z.peakAt ? formatIST(z.peakAt) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-5 print-break-inside-avoid">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
                    {en.reports.taskCompletionTitle}
                  </h2>
                  <div className="mt-3 space-y-3">
                    {report.metrics.taskCompletionByPhase.map((p) => (
                      <div key={p.phase}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-medium text-slate-800">
                            {humanizeEnum(p.phase)}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600">
                            {p.done}/{p.total} ({p.completionPct}%)
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#1D4ED8]"
                            style={{ width: `${p.completionPct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    Alerts by 15-Minute Bucket
                  </h3>
                  {report.metrics.alertsByBucket15m.length === 0 ? (
                    <p className="text-xs text-slate-500">No alerts triggered during this event.</p>
                  ) : (
                    <div className="h-36 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={report.metrics.alertsByBucket15m.map((b) => ({
                            time: formatISTTimeOnly(b.bucketStart),
                            total: b.total,
                          }))}
                        >
                          <XAxis dataKey="time" tick={{ fontSize: 11 }} stroke="#64748B" />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#64748B" />
                          <Tooltip />
                          <Bar dataKey="total" fill="#DC2626" radius={[3, 3, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Chronological Sev-1 and Sev-2 Incident Timelines */}
            <section className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
                {en.reports.timelineTitle} ({report.majorIncidents.length})
              </h2>

              {report.majorIncidents.length === 0 ? (
                <p className="py-6 text-sm text-slate-500">
                  No Sev-1 or Sev-2 incidents have been logged for this event.
                </p>
              ) : (
                <div className="mt-4 space-y-5">
                  {report.majorIncidents.map((inc) => (
                    <article
                      key={inc.id}
                      className="pb-5 border-b border-slate-200 last:border-b-0 print-break-inside-avoid"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900">
                          {inc.severity} · {inc.title}
                        </h3>
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          {inc.zoneName} · {humanizeEnum(inc.status)}
                          {inc.escalated ? ` · Escalated L${inc.escalationLevel}` : ''}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Reported by {inc.reporterName} · Assignee: {inc.assigneeName ?? 'Unassigned'}
                        {inc.resolutionNote ? ` · Resolution: ${inc.resolutionNote}` : ''}
                      </p>

                      <ol className="mt-2.5 pl-4 border-l border-slate-200 space-y-1.5 text-xs">
                        {inc.timeline.map((ev) => (
                          <li key={ev.id} className="flex flex-wrap justify-between gap-2">
                            <span className="text-slate-800">
                              <strong className="font-semibold">{humanizeEnum(ev.kind)}</strong> ({ev.actorName})
                              {ev.payload?.reason ? ` — ${ev.payload.reason}` : ''}
                              {ev.payload?.text ? ` — ${ev.payload.text}` : ''}
                              {ev.payload?.resolutionNote ? ` — ${ev.payload.resolutionNote}` : ''}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500">
                              {formatIST(ev.at)} IST
                            </span>
                          </li>
                        ))}
                      </ol>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Paginated Immutable Audit Log (screen interactive) */}
            <section className="no-print bg-white border border-slate-200 rounded-lg p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {en.reports.auditTitle}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Append-only record of every state change ({audit?.total ?? 0} total entries)
                  </p>
                </div>
                <select
                  aria-label="Filter audit by entity"
                  value={entityFilter}
                  onChange={(e) => {
                    setEntityFilter(e.target.value);
                    setAuditPage(1);
                  }}
                  className="h-9 px-2.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="">All Entities</option>
                  {['Event', 'Zone', 'StaffAssignment', 'Task', 'CrowdReading', 'Incident', 'IncidentEvent', 'Alert', 'Broadcast'].map(
                    (ent) => (
                      <option key={ent} value={ent}>
                        {ent}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Timestamp (IST)</th>
                      <th className="py-2 pr-3">Actor</th>
                      <th className="py-2 pr-3">Action</th>
                      <th className="py-2 pr-3">Entity</th>
                      <th className="py-2">Entity ID</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(audit?.items ?? []).map((row) => (
                      <tr key={row.id}>
                        <td className="py-2 pr-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatIST(row.at)}
                        </td>
                        <td className="py-2 pr-3 font-medium text-slate-900">{row.actorName}</td>
                        <td className="py-2 pr-3 font-mono text-slate-800">{row.action}</td>
                        <td className="py-2 pr-3 text-slate-600">{row.entity}</td>
                        <td className="py-2 font-mono text-slate-500">{row.entityId}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {audit && audit.totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Page {audit.page} of {audit.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={auditPage <= 1}
                      onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 border border-slate-300 rounded disabled:opacity-40 cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={auditPage >= audit.totalPages}
                      onClick={() => setAuditPage((p) => p + 1)}
                      className="px-3 py-1.5 border border-slate-300 rounded disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
