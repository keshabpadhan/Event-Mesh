import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ArrowUpRight, Download, Printer, Siren } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../components/AppShell';
import { useTheme } from '../lib/theme';
import { apiRequest, ApiError } from '../lib/api';
import {
  formatDuration,
  formatIST,
  formatISTTimeOnly,
  humanizeEnum,
} from '../lib/format';
import en from '../lib/i18n/en.json';
import {
  MagneticButton,
  SeverityBadge,
  SpotlightCard,
} from '../components/motion/MotionPrimitives';
import { QRS_SERVICE_META, QRS_STATUS_META, QrsReportSummary } from '../lib/qrs';
import { useSmoothScroll } from '../components/motion/SmoothScrollProvider';
import uiStyles from '../styles/ui.module.css';
import styles from './Report.module.css';

gsap.registerPlugin(ScrollTrigger);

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
  qrsSummary?: QrsReportSummary;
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

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

export default function ReportsPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { scrollTo } = useSmoothScroll();
  const { theme } = useTheme();
  const shouldReduceMotion = useReducedMotion();
  const pageRef = useRef<HTMLDivElement | null>(null);
  const [chartPalette, setChartPalette] = useState({
    chart1: '#2DD4BF',
    chart2: '#8B5CF6',
    chart3: '#FF756B',
    chart4: '#B81D55',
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
      chart1: cs.getPropertyValue('--chart-1').trim() || '#2DD4BF',
      chart2: cs.getPropertyValue('--chart-2').trim() || '#8B5CF6',
      chart3: cs.getPropertyValue('--chart-3').trim() || '#FF756B',
      chart4: cs.getPropertyValue('--chart-4').trim() || '#B81D55',
      grid: cs.getPropertyValue('--chart-grid').trim() || '#242424',
      tick: cs.getPropertyValue('--chart-tick').trim() || '#A3A3A3',
      tooltipBg: cs.getPropertyValue('--bg-elevated').trim() || '#181818',
      tooltipBorder: cs.getPropertyValue('--border-strong').trim() || '#363636',
      tooltipText: cs.getPropertyValue('--text-primary').trim() || '#F5F5F5',
    });
  }, [theme]);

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
      setError(err instanceof ApiError ? err.message : 'Unable to load report.');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  const fetchAudit = useCallback(async () => {
    if (!eventId) return;
    try {
      const qs = new URLSearchParams({ page: String(auditPage) });
      if (entityFilter) qs.set('entity', entityFilter);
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

  const executiveSummary = useMemo(() => {
    if (!report) {
      return {
        mttrLabel: '—',
        slaComplianceLabel: '—',
        slaNum: null as number | null,
        resolvedVsOpened: '0 / 0',
        totalResolved: 0,
        totalOpened: 0,
        sev1Count: 0,
      };
    }

    const rows = report.metrics.bySeverity;
    const totalOpened = rows.reduce((sum, r) => sum + r.total, 0);
    const totalResolved = rows.reduce((sum, r) => sum + r.resolvedCount, 0);
    const sev1Count = rows.find((r) => r.severity === 'SEV1')?.total ?? 0;

    const mttrRows = rows.filter((r) => r.mttrSeconds !== null && r.resolvedCount > 0);
    const weightedMttr =
      mttrRows.length > 0
        ? Math.round(
            mttrRows.reduce((sum, r) => sum + (r.mttrSeconds ?? 0) * r.resolvedCount, 0) /
              mttrRows.reduce((sum, r) => sum + r.resolvedCount, 0)
          )
        : null;

    const slaRows = rows.filter((r) => r.slaCompliancePct !== null && r.total > 0);
    const weightedSla =
      slaRows.length > 0
        ? Math.round(
            slaRows.reduce((sum, r) => sum + (r.slaCompliancePct ?? 0) * r.total, 0) /
              slaRows.reduce((sum, r) => sum + r.total, 0)
          )
        : null;

    return {
      mttrLabel: formatDuration(weightedMttr),
      slaComplianceLabel: weightedSla !== null ? `${weightedSla}%` : '—',
      slaNum: weightedSla,
      resolvedVsOpened: `${totalResolved} / ${totalOpened}`,
      totalResolved,
      totalOpened,
      sev1Count,
    };
  }, [report]);

  useGSAP(
    () => {
      if (!report || shouldReduceMotion) return;

      // Refresh ScrollTrigger measurements once async SQLite report data settles
      ScrollTrigger.refresh();

      gsap.fromTo(
        '[data-kpi-card]',
        { y: 12, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.35,
          stagger: 0.045,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );

      gsap.utils.toArray<HTMLElement>('[data-report-reveal]').forEach((el) => {
        gsap.fromTo(
          el,
          { y: 14, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.38,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 92%',
              once: true,
            },
          }
        );
      });

      gsap.utils.toArray<HTMLElement>('[data-kpi-count]').forEach((el) => {
        const target = Number(el.dataset.target);
        if (!Number.isFinite(target)) return;
        const suffix = el.dataset.suffix ?? '';
        const counter = { val: 0 };
        gsap.to(counter, {
          val: target,
          duration: 0.65,
          ease: 'power2.out',
          onUpdate: () => {
            el.textContent = `${Math.round(counter.val)}${suffix}`;
          },
        });
      });
    },
    { scope: pageRef, dependencies: [report, shouldReduceMotion] }
  );

  const handleExportCsv = () => {
    if (!report) return;
    const lines: string[] = [
      ['Section', 'Metric / Severity', 'Opened / Peak', 'Resolved / Capacity', 'MTTA', 'MTTR', 'SLA %']
        .map(csvCell)
        .join(','),
    ];

    for (const r of report.metrics.bySeverity) {
      lines.push(
        [
          'Severity Metrics',
          r.severity,
          r.total,
          r.resolvedCount,
          formatDuration(r.mttaSeconds),
          formatDuration(r.mttrSeconds),
          r.slaCompliancePct ?? '',
        ]
          .map(csvCell)
          .join(',')
      );
    }

    for (const z of report.metrics.peakOccupancyByZone) {
      lines.push(
        ['Zone Peak', z.zoneName, z.peakCount, z.capacity, '', '', `${z.peakOccupancyPct}%`]
          .map(csvCell)
          .join(',')
      );
    }

    if (report.qrsSummary) {
      for (const qs of report.qrsSummary.byService) {
        lines.push(
          ['QRS Service', QRS_SERVICE_META[qs.serviceType].label, qs.total, qs.resolved, '', '', `${qs.escalated} escalated`]
            .map(csvCell)
            .join(',')
        );
      }
      for (const qa of report.qrsSummary.alerts) {
        lines.push(
          ['QRS Dispatch', `${QRS_SERVICE_META[qa.serviceType].label} (${qa.zone})`, qa.reporterName, qa.status, formatIST(qa.createdAt), qa.acknowledgedAt ? formatIST(qa.acknowledgedAt) : '', qa.contextTags.join(' | ')]
            .map(csvCell)
            .join(',')
        );
      }
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kinetix-report-${report.event.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!eventId) return null;

  return (
    <AppShell eventId={eventId}>
      <div ref={pageRef} className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>{en.reports.title}</h1>
            {report && (
              <p className={styles.sub}>
                {report.event.name} · {report.event.venue} · Generated {formatIST(report.generatedAt)} IST
              </p>
            )}
          </div>

          <div className={`${styles.headerActions} ${styles.noPrint}`}>
            {report && (
              <nav aria-label="Report sections" className={styles.jumpNav}>
                {[
                  { label: 'Metrics', target: '#report-metrics' },
                  { label: 'Zones & Tasks', target: '#report-zones-tasks' },
                  { label: 'QRS Log', target: '#report-qrs' },
                  { label: 'Timelines', target: '#report-timelines' },
                  { label: 'Audit Log', target: '#report-audit' },
                ].map((item) => (
                  <button
                    key={item.target}
                    type="button"
                    onClick={() => scrollTo(item.target, -24)}
                    className={styles.jumpBtn}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!report}
              className={uiStyles.btnGhost}
            >
              <Download size={14} aria-hidden="true" />
              <span>Export CSV</span>
            </button>

            <MagneticButton
              type="button"
              onClick={() => window.print()}
              className={uiStyles.btnPrimary}
            >
              <Printer size={14} aria-hidden="true" />
              <span>{en.reports.print}</span>
            </MagneticButton>
          </div>
        </header>

        {loading ? (
          <div className={`${uiStyles.surfaceCard} ${styles.card}`} style={{ color: 'var(--text-secondary)' }}>
            {en.common.loading}
          </div>
        ) : error || !report ? (
          <div className={uiStyles.bannerError}>{error ?? 'Report unavailable.'}</div>
        ) : (
          <>
            {/* Executive 4-Card KPI Summary Strip */}
            <section aria-label="Executive Report Summary" className={styles.kpiGrid}>
              <SpotlightCard data-kpi-card accent="teal">
                <button
                  type="button"
                  onClick={() => scrollTo('#report-metrics', -24)}
                  className={styles.kpiAction}
                >
                  <div className={styles.kpiTop}>
                    <span className={styles.kpiLabel}>Mean Time to Resolve (MTTR)</span>
                    <ArrowUpRight size={14} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
                  </div>
                  <div className={`${styles.kpiVal} tabular-nums`} style={{ color: 'var(--text-primary)' }}>
                    {executiveSummary.mttrLabel}
                  </div>
                  <div className={styles.kpiSub}>Weighted across resolved incidents</div>
                </button>
              </SpotlightCard>

              <SpotlightCard data-kpi-card accent="violet">
                <button
                  type="button"
                  onClick={() => scrollTo('#report-metrics', -24)}
                  className={styles.kpiAction}
                >
                  <div className={styles.kpiTop}>
                    <span className={styles.kpiLabel}>SLA Compliance</span>
                    <ArrowUpRight size={14} style={{ color: 'var(--accent-secondary)' }} aria-hidden="true" />
                  </div>
                  <div className={`${styles.kpiVal} tabular-nums`} style={{ color: 'var(--status-ok-text)' }}>
                    {executiveSummary.slaNum !== null ? (
                      <span
                        data-kpi-count
                        data-target={executiveSummary.slaNum}
                        data-suffix="%"
                      >
                        {executiveSummary.slaComplianceLabel}
                      </span>
                    ) : (
                      executiveSummary.slaComplianceLabel
                    )}
                  </div>
                  <div className={styles.kpiSub}>
                    Escalations resolved: {report.metrics.escalations.resolvedPct}%
                  </div>
                </button>
              </SpotlightCard>

              <SpotlightCard data-kpi-card accent="pink">
                <button
                  type="button"
                  onClick={() => scrollTo('#report-audit', -24)}
                  className={styles.kpiAction}
                >
                  <div className={styles.kpiTop}>
                    <span className={styles.kpiLabel}>Resolved vs. Opened</span>
                    <ArrowUpRight size={14} style={{ color: 'var(--accent-soft)' }} aria-hidden="true" />
                  </div>
                  <div className={`${styles.kpiVal} tabular-nums`} style={{ color: 'var(--text-primary)' }}>
                    <span data-kpi-count data-target={executiveSummary.totalResolved}>
                      {executiveSummary.totalResolved}
                    </span>{' '}
                    / {executiveSummary.totalOpened}
                  </div>
                  <div className={styles.kpiSub}>{report.totalAuditEvents} immutable audit rows</div>
                </button>
              </SpotlightCard>

              <SpotlightCard data-kpi-card accent="coral">
                <button
                  type="button"
                  onClick={() => scrollTo('#report-timelines', -24)}
                  className={styles.kpiAction}
                >
                  <div className={styles.kpiTop}>
                    <span className={styles.kpiLabel}>Sev-1 Count</span>
                    <ArrowUpRight size={14} style={{ color: 'var(--accent-coral)' }} aria-hidden="true" />
                  </div>
                  <div
                    className={`${styles.kpiVal} tabular-nums`}
                    style={{
                      color:
                        executiveSummary.sev1Count > 0 ? 'var(--sev-1-text)' : 'var(--status-ok-text)',
                    }}
                  >
                    <span data-kpi-count data-target={executiveSummary.sev1Count}>
                      {executiveSummary.sev1Count}
                    </span>
                  </div>
                  <div className={styles.kpiSub}>Critical safety incidents</div>
                </button>
              </SpotlightCard>
            </section>

            {/* Detailed Severity Metrics Table */}
            <section
              id="report-metrics"
              data-report-reveal
              className={`${uiStyles.surfaceCard} ${styles.card}`}
            >
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>{en.reports.metricsTitle}</h2>
                <span className={`${styles.cardMeta} tabular-nums`}>
                  Escalations: {report.metrics.escalations.totalEscalated} ({report.metrics.escalations.resolvedPct}% resolved) · Audit Rows: {report.totalAuditEvents}
                </span>
              </div>

              <div className={`${styles.tableScroll} ${styles.desktopTableOnly}`}>
                <table className={styles.stickyTable}>
                  <thead>
                    <tr>
                      <th>Severity</th>
                      <th style={{ textAlign: 'right' }}>Total</th>
                      <th style={{ textAlign: 'right' }}>Acknowledged</th>
                      <th style={{ textAlign: 'right' }}>Resolved</th>
                      <th style={{ textAlign: 'right' }}>MTTA</th>
                      <th style={{ textAlign: 'right' }}>MTTR</th>
                      <th style={{ textAlign: 'right' }}>SLA Compliance</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                    {report.metrics.bySeverity.map((row) => (
                      <tr key={row.severity}>
                        <td style={{ fontFamily: 'var(--font-sans)' }}>
                          <SeverityBadge
                            level={
                              row.severity === 'SEV1' || row.severity === 'SEV2' || row.severity === 'SEV3'
                                ? row.severity
                                : 'INFO'
                            }
                          />
                        </td>
                        <td style={{ textAlign: 'right' }}>{row.total}</td>
                        <td style={{ textAlign: 'right' }}>{row.ackedCount}</td>
                        <td style={{ textAlign: 'right' }}>{row.resolvedCount}</td>
                        <td style={{ textAlign: 'right' }}>{formatDuration(row.mttaSeconds)}</td>
                        <td style={{ textAlign: 'right' }}>{formatDuration(row.mttrSeconds)}</td>
                        <td
                          style={{
                            textAlign: 'right',
                            fontWeight: 700,
                            color:
                              row.slaCompliancePct === null
                                ? 'var(--text-secondary)'
                                : row.slaCompliancePct >= 80
                                  ? 'var(--status-ok-text)'
                                  : 'var(--sev-1-text)',
                          }}
                        >
                          {row.slaCompliancePct !== null ? `${row.slaCompliancePct}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Severity Summary Cards (< 640px) */}
              <div className={styles.mobileCardList}>
                {report.metrics.bySeverity.map((row) => (
                  <div key={row.severity} className={styles.mobileSummaryCard}>
                    <div className={styles.mobileCardTop}>
                      <SeverityBadge
                        level={
                          row.severity === 'SEV1' || row.severity === 'SEV2' || row.severity === 'SEV3'
                            ? row.severity
                            : 'INFO'
                        }
                      />
                      <span
                        className="tabular-nums"
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 12,
                          fontWeight: 700,
                          color:
                            row.slaCompliancePct === null
                              ? 'var(--text-secondary)'
                              : row.slaCompliancePct >= 80
                                ? 'var(--status-ok-text)'
                                : 'var(--sev-1-text)',
                        }}
                      >
                        SLA {row.slaCompliancePct !== null ? `${row.slaCompliancePct}%` : '—'}
                      </span>
                    </div>
                    <div className={styles.mobileMetricGrid}>
                      <div>
                        <span className={styles.mobileMetricLabel}>Resolved / Total</span>
                        <span className={`${styles.mobileMetricVal} tabular-nums`}>
                          {row.resolvedCount} / {row.total}
                        </span>
                      </div>
                      <div>
                        <span className={styles.mobileMetricLabel}>Acked</span>
                        <span className={`${styles.mobileMetricVal} tabular-nums`}>{row.ackedCount}</span>
                      </div>
                      <div>
                        <span className={styles.mobileMetricLabel}>MTTA</span>
                        <span className={`${styles.mobileMetricVal} tabular-nums`}>
                          {formatDuration(row.mttaSeconds)}
                        </span>
                      </div>
                      <div>
                        <span className={styles.mobileMetricLabel}>MTTR</span>
                        <span className={`${styles.mobileMetricVal} tabular-nums`}>
                          {formatDuration(row.mttrSeconds)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Peak Occupancy & Task Completion + Alert Chart */}
            <div id="report-zones-tasks" data-report-reveal className={styles.twoCol}>
              <section className={`${uiStyles.surfaceCard} ${styles.card} ${styles.col7}`}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>{en.reports.peakOccupancyTitle}</h2>
                </div>
                <div className={`${styles.tableScroll} ${styles.desktopTableOnly}`}>
                  <table className={styles.stickyTable}>
                    <thead>
                      <tr>
                        <th>Zone</th>
                        <th style={{ textAlign: 'right' }}>Peak Count</th>
                        <th style={{ textAlign: 'right' }}>Peak %</th>
                        <th style={{ textAlign: 'right' }}>Time (IST)</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                      {report.metrics.peakOccupancyByZone.map((z) => (
                        <tr key={z.zoneId}>
                          <td style={{ fontFamily: 'var(--font-sans)', fontWeight: 600 }}>{z.zoneName}</td>
                          <td style={{ textAlign: 'right' }}>
                            {z.peakCount.toLocaleString()} / {z.capacity.toLocaleString()}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <SeverityBadge
                              level={
                                z.peakOccupancyPct >= 95
                                  ? 'CRITICAL'
                                  : z.peakOccupancyPct >= 80
                                    ? 'WARN'
                                    : 'NORMAL'
                              }
                              label={`${z.peakOccupancyPct}%`}
                            />
                          </td>
                          <td style={{ textAlign: 'right', fontSize: 11, color: 'var(--text-secondary)' }}>
                            {z.peakAt ? formatIST(z.peakAt) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Zone Peak Cards (< 640px) */}
                <div className={styles.mobileCardList}>
                  {report.metrics.peakOccupancyByZone.map((z) => (
                    <div key={z.zoneId} className={styles.mobileSummaryCard}>
                      <div className={styles.mobileCardTop}>
                        <span className={styles.mobileCardTitle}>{z.zoneName}</span>
                        <SeverityBadge
                          level={
                            z.peakOccupancyPct >= 95
                              ? 'CRITICAL'
                              : z.peakOccupancyPct >= 80
                                ? 'WARN'
                                : 'NORMAL'
                          }
                          label={`${z.peakOccupancyPct}%`}
                        />
                      </div>
                      <div className={styles.mobileMetricGrid}>
                        <div>
                          <span className={styles.mobileMetricLabel}>Peak / Capacity</span>
                          <span className={`${styles.mobileMetricVal} tabular-nums`}>
                            {z.peakCount.toLocaleString()} / {z.capacity.toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className={styles.mobileMetricLabel}>Time (IST)</span>
                          <span className={`${styles.mobileMetricVal} tabular-nums`}>
                            {z.peakAt ? formatISTTimeOnly(z.peakAt) : '—'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className={`${uiStyles.surfaceCard} ${styles.card} ${styles.col5}`}>
                <div>
                  <div className={styles.cardHeader}>
                    <h2 className={styles.cardTitle}>{en.reports.taskCompletionTitle}</h2>
                  </div>
                  <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {report.metrics.taskCompletionByPhase.map((p) => (
                      <div key={p.phase} className={styles.phaseRow}>
                        <div className={styles.phaseHead}>
                          <span style={{ fontWeight: 600 }}>{humanizeEnum(p.phase)}</span>
                          <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                            {p.done}/{p.total} ({p.completionPct}%)
                          </span>
                        </div>
                        <div className={styles.barTrack}>
                          <div className={styles.barFill} style={{ width: `${p.completionPct}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
                    Alerts by 15-Minute Bucket
                  </h3>
                  {report.metrics.alertsByBucket15m.length === 0 ? (
                    <p className={styles.sub}>No alerts triggered during this event.</p>
                  ) : (
                    <div className={styles.chartWrap}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={report.metrics.alertsByBucket15m.map((b) => ({
                            time: formatISTTimeOnly(b.bucketStart),
                            total: b.total,
                          }))}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} vertical={false} />
                          <XAxis
                            dataKey="time"
                            interval="preserveStartEnd"
                            minTickGap={24}
                            tick={{ fontSize: 11, fill: chartPalette.tick }}
                            stroke={chartPalette.grid}
                          />
                          <YAxis allowDecimals={false} width={32} tick={{ fontSize: 11, fill: chartPalette.tick }} stroke={chartPalette.grid} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: chartPalette.tooltipBg,
                              borderColor: chartPalette.tooltipBorder,
                              color: chartPalette.tooltipText,
                              fontSize: '12px',
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '11px', color: chartPalette.tick }} />
                          <Bar name="Alerts Triggered" dataKey="total" fill={chartPalette.chart2} radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Quick Response System (QRS) Accountability Summary */}
            {report.qrsSummary && (
              <section id="report-qrs" data-report-reveal className={`${uiStyles.surfaceCard} ${styles.card}`}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Siren size={16} style={{ color: 'var(--sev-1)' }} aria-hidden="true" />
                    <span>Quick Response System (QRS) Accountability ({report.qrsSummary.total})</span>
                  </h2>
                  <span className={`${styles.cardMeta} tabular-nums`}>
                    Escalated: {report.qrsSummary.escalatedCount} · Resolved: {report.qrsSummary.resolvedCount} · Avg Ack: {formatDuration(report.qrsSummary.avgAckSeconds)}
                  </span>
                </div>

                <div className={styles.mobileMetricGrid} style={{ marginTop: 14 }}>
                  {report.qrsSummary.byService.map((svc) => (
                    <div key={svc.serviceType} className={styles.mobileSummaryCard}>
                      <span className={styles.mobileMetricLabel}>{QRS_SERVICE_META[svc.serviceType].label}</span>
                      <span className={`${styles.mobileMetricVal} tabular-nums`}>
                        {svc.total} total · {svc.escalated} ext
                      </span>
                    </div>
                  ))}
                </div>

                {report.qrsSummary.alerts.length === 0 ? (
                  <p className={styles.sub} style={{ marginTop: 14 }}>
                    No QRS emergency dispatches recorded during this event.
                  </p>
                ) : (
                  <div className={styles.tableScroll} data-lenis-prevent>
                    <table className={styles.stickyTable}>
                      <thead>
                        <tr>
                          <th>Service</th>
                          <th>Zone</th>
                          <th>Reporter</th>
                          <th>Status</th>
                          <th>Context Tags</th>
                          <th>Acknowledged By</th>
                          <th>Time (IST)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.qrsSummary.alerts.map((qa) => {
                          const sMeta = QRS_SERVICE_META[qa.serviceType];
                          const stMeta = QRS_STATUS_META[qa.status];
                          return (
                            <tr key={qa.id}>
                              <td style={{ fontWeight: 600 }}>{sMeta.label}</td>
                              <td>{qa.zone}</td>
                              <td>
                                {qa.reporterName}{' '}
                                <span style={{ color: 'var(--text-secondary)', fontSize: 11 }}>
                                  ({humanizeEnum(qa.reporterRole)})
                                </span>
                              </td>
                              <td>
                                <SeverityBadge level={stMeta.badgeLevel} label={stMeta.label} />
                              </td>
                              <td style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                {qa.contextTags.length > 0 ? qa.contextTags.join(', ') : '—'}
                              </td>
                              <td style={{ fontSize: 12 }}>
                                {qa.acknowledgedByName ?? '—'}
                              </td>
                              <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                                {formatIST(qa.createdAt)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* Chronological Sev-1 and Sev-2 Incident Timelines */}
            <section id="report-timelines" data-report-reveal className={`${uiStyles.surfaceCard} ${styles.card}`}>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>
                  {en.reports.timelineTitle} ({report.majorIncidents.length})
                </h2>
              </div>

              {report.majorIncidents.length === 0 ? (
                <p className={styles.sub} style={{ padding: '20px 0' }}>
                  No Sev-1 or Sev-2 incidents have been logged for this event.
                </p>
              ) : (
                <div className={styles.timelineList}>
                  {report.majorIncidents.map((inc) => (
                    <article key={inc.id} className={styles.incArticle}>
                      <div className={styles.incHead}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <SeverityBadge level={inc.severity === 'SEV1' ? 'SEV1' : 'SEV2'} />
                          <Link
                            to={`/command/${eventId}/incidents/${inc.id}`}
                            className={styles.incTitleLink}
                          >
                            {inc.title}
                          </Link>
                        </div>
                        <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-secondary)' }}>
                          {inc.zoneName} · {humanizeEnum(inc.status)}
                          {inc.escalated ? ` · Escalated L${inc.escalationLevel}` : ''}
                        </span>
                      </div>
                      <p className={styles.sub}>
                        Reported by {inc.reporterName} · Assignee: {inc.assigneeName ?? 'Unassigned'}
                        {inc.resolutionNote ? ` · Resolution: ${inc.resolutionNote}` : ''}
                      </p>

                      <ol className={styles.incEvents}>
                        {inc.timeline.map((ev) => (
                          <li key={ev.id} className={styles.incEventItem}>
                            <span>
                              <strong style={{ color: 'var(--accent-secondary)' }}>
                                {humanizeEnum(ev.kind)}
                              </strong>{' '}
                              ({ev.actorName})
                              {ev.payload?.reason ? ` — ${ev.payload.reason}` : ''}
                              {ev.payload?.text ? ` — ${ev.payload.text}` : ''}
                              {ev.payload?.resolutionNote ? ` — ${ev.payload.resolutionNote}` : ''}
                            </span>
                            <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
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

            {/* Paginated Immutable Audit Log with Sticky Header */}
            <section id="report-audit" data-report-reveal className={`${uiStyles.surfaceCard} ${styles.card} ${styles.noPrint}`}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.cardTitle}>{en.reports.auditTitle}</h2>
                  <p className={styles.sub}>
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
                  className={uiStyles.fieldSelect}
                  style={{ width: 'auto' }}
                >
                  <option value="">All Entities</option>
                  {[
                    'Event',
                    'Zone',
                    'StaffAssignment',
                    'Task',
                    'CrowdReading',
                    'Incident',
                    'IncidentEvent',
                    'Alert',
                    'Broadcast',
                    'QuickAlert',
                    'VenueEmergencySettings',
                  ].map((ent) => (
                    <option key={ent} value={ent}>
                      {ent}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.tableScroll} data-lenis-prevent>
                <table className={styles.stickyTable}>
                  <thead>
                    <tr>
                      <th>Timestamp (IST)</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Entity</th>
                      <th>Entity ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(audit?.items ?? []).map((row) => (
                      <tr key={row.id}>
                        <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {formatIST(row.at)}
                        </td>
                        <td style={{ fontWeight: 600 }}>{row.actorName}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--accent-primary)' }}>
                          {row.action}
                        </td>
                        <td>{row.entity}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-secondary)' }}>
                          {row.entityId}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {audit && audit.totalPages > 1 && (
                <div className={styles.pager}>
                  <span>
                    Page {audit.page} of {audit.totalPages}
                  </span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      disabled={auditPage <= 1}
                      onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                      className={uiStyles.btnGhost}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={auditPage >= audit.totalPages}
                      onClick={() => setAuditPage((p) => p + 1)}
                      className={uiStyles.btnGhost}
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
