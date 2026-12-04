import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  AlertOctagon,
  Database,
  Radio,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  ActionMorphState,
  BentoCard,
  KINETIC_SPRING,
  KineticText,
  MorphingActionButton,
  SeverityBadge,
} from '../motion/MotionPrimitives';
import { apiRequest, ApiError } from '../../lib/api';
import uiStyles from '../../styles/ui.module.css';
import styles from './BentoSandboxSection.module.css';

interface SandboxPulseItem {
  id: string;
  zoneLabel: string;
  severity: 'INFO' | 'WARN' | 'CRITICAL';
  deltaCount: number;
  occupancy: number;
  message: string;
  createdAt: string;
}

interface OverviewPayload {
  summary: {
    eventsCount: number;
    zonesCount: number;
    openIncidentsCount: number;
    waitlistCount: number;
    sseSubscribers: number;
  };
  recentPulses: SandboxPulseItem[];
}

const SLA_RULES = {
  SEV1: {
    label: 'Critical Life / Crowd',
    ack: '2 min',
    resolve: '15 min',
    route: 'Zone Lead + Medical + Command',
    color: 'var(--sev-1)',
  },
  SEV2: {
    label: 'High Density / Security',
    ack: '5 min',
    resolve: '30 min',
    route: 'Security Team + Zone Lead',
    color: 'var(--sev-high)',
  },
  SEV3: {
    label: 'Logistics / Facilities',
    ack: '15 min',
    resolve: '90 min',
    route: 'Ops Support + Volunteer',
    color: 'var(--interactive-primary)',
  },
} as const;

export function BentoSandboxSection() {
  const shouldReduceMotion = useReducedMotion();

  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [pulses, setPulses] = useState<SandboxPulseItem[]>([]);
  const [sseLive, setSseLive] = useState(false);

  const [pulseZone, setPulseZone] = useState('Main Stage North');
  const [pulseSeverity, setPulseSeverity] = useState<'INFO' | 'WARN' | 'CRITICAL'>('WARN');
  const [pulseBtnState, setPulseBtnState] = useState<ActionMorphState>('idle');

  const [selectedSev, setSelectedSev] = useState<'SEV1' | 'SEV2' | 'SEV3'>('SEV1');

  const [waitlistName, setWaitlistName] = useState('');
  const [waitlistEmail, setWaitlistEmail] = useState('');
  const [waitlistOrg, setWaitlistOrg] = useState('');
  const [waitlistScale, setWaitlistScale] = useState('25K_TO_100K');
  const [waitlistState, setWaitlistState] = useState<ActionMorphState>('idle');
  const [waitlistMsg, setWaitlistMsg] = useState<string | null>(null);
  const [waitlistCount, setWaitlistCount] = useState<number>(0);

  useEffect(() => {
    let active = true;
    apiRequest<OverviewPayload>('/api/demo/overview')
      .then((res) => {
        if (!active) return;
        setOverview(res);
        setPulses(res.recentPulses ?? []);
        setWaitlistCount(res.summary.waitlistCount ?? 0);
      })
      .catch(() => undefined);

    const es = new EventSource('/api/demo/stream');
    es.addEventListener('demo.connected', () => {
      if (active) setSseLive(true);
    });
    es.addEventListener('demo.pulse', (evt: MessageEvent) => {
      if (!active) return;
      try {
        const incoming = JSON.parse(evt.data) as SandboxPulseItem;
        setPulses((prev) => {
          const filtered = prev.filter((p) => p.id !== incoming.id && !p.id.startsWith('optimistic-'));
          return [incoming, ...filtered].slice(0, 6);
        });
      } catch {
        // ignore malformed frame
      }
    });
    es.onerror = () => {
      if (active) setSseLive(false);
    };

    return () => {
      active = false;
      es.close();
    };
  }, []);

  const handleInjectPulse = async () => {
    const optimisticId = `optimistic-${Date.now()}`;
    const optimisticItem: SandboxPulseItem = {
      id: optimisticId,
      zoneLabel: pulseZone,
      severity: pulseSeverity,
      deltaCount: pulseSeverity === 'CRITICAL' ? 140 : pulseSeverity === 'WARN' ? 85 : -40,
      occupancy: pulseSeverity === 'CRITICAL' ? 94 : pulseSeverity === 'WARN' ? 81 : 56,
      message: `Dispatching ${pulseSeverity} telemetry pulse to ${pulseZone}...`,
      createdAt: new Date().toISOString(),
    };

    setPulseBtnState('loading');
    setPulses((prev) => [optimisticItem, ...prev].slice(0, 6));

    try {
      const res = await apiRequest<{ pulse: SandboxPulseItem }>('/api/demo/simulate-pulse', {
        method: 'POST',
        body: {
          zoneLabel: pulseZone,
          severity: pulseSeverity,
          deltaCount: optimisticItem.deltaCount,
        },
      });
      setPulses((prev) => {
        const cleaned = prev.filter((p) => p.id !== optimisticId && p.id !== res.pulse.id);
        return [res.pulse, ...cleaned].slice(0, 6);
      });
      setPulseBtnState('success');
      setTimeout(() => setPulseBtnState('idle'), 1400);
    } catch {
      setPulses((prev) => prev.filter((p) => p.id !== optimisticId));
      setPulseBtnState('error');
      setTimeout(() => setPulseBtnState('idle'), 1800);
    }
  };

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaitlistMsg(null);
    const prevCount = waitlistCount;

    setWaitlistState('loading');
    setWaitlistCount((c) => c + 1);

    try {
      const res = await apiRequest<{ totalWaitlist: number }>('/api/demo/waitlist', {
        method: 'POST',
        body: {
          name: waitlistName,
          email: waitlistEmail,
          organization: waitlistOrg,
          eventScale: waitlistScale,
        },
      });
      setWaitlistCount(res.totalWaitlist);
      setWaitlistState('success');
      setWaitlistMsg(`Deployment brief locked in SQLite for ${waitlistOrg}.`);
      setWaitlistName('');
      setWaitlistEmail('');
      setWaitlistOrg('');
      setTimeout(() => setWaitlistState('idle'), 2600);
    } catch (err) {
      setWaitlistCount(prevCount);
      setWaitlistState('error');
      setWaitlistMsg(err instanceof ApiError ? err.message : 'Unable to save request.');
      setTimeout(() => setWaitlistState('idle'), 2200);
    }
  };

  const activeSla = SLA_RULES[selectedSev];

  return (
    <section id="sandbox" className={styles.section}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={styles.pill}>
            <Sparkles size={14} style={{ color: 'var(--brand-accent)' }} aria-hidden="true" />
            <span>Live Express + SQLite Sandbox</span>
          </div>
          <KineticText
            as="h2"
            inView
            text="Interactive Bento Telemetry Matrix."
            className={styles.title}
          />
        </div>
        <div className={styles.sseBadge} role="status" aria-live="polite">
          <span
            className={`${styles.sseDot} ${sseLive ? styles.sseDotLive : styles.sseDotPending}`}
            aria-hidden="true"
          />
          <span>{sseLive ? 'SSE Stream Connected' : 'Connecting SSE...'}</span>
        </div>
      </div>

      <div className={styles.bentoGrid}>
        <BentoCard className={styles.span7}>
          <div className={styles.cardHeader}>
            <div className={styles.cardTitleGroup}>
              <Radio size={16} style={{ color: 'var(--interactive-primary)' }} aria-hidden="true" />
              <h3 className={styles.cardTitle}>Live Telemetry Pulse Sandbox</h3>
            </div>
            <span className={`${styles.cardMeta} tabular-nums`}>
              {overview
                ? `${overview.summary.eventsCount} Events · ${overview.summary.zonesCount} Zones`
                : 'Hydrating SQLite...'}
            </span>
          </div>

          <div className={styles.controlsRow}>
            <select
              aria-label="Sandbox target zone"
              value={pulseZone}
              onChange={(e) => setPulseZone(e.target.value)}
              className={uiStyles.fieldSelect}
            >
              <option value="Main Stage North">Main Stage North</option>
              <option value="Gate Alpha Overflow">Gate Alpha Overflow</option>
              <option value="Food Court West">Food Court West</option>
            </select>

            <select
              aria-label="Sandbox pulse severity"
              value={pulseSeverity}
              onChange={(e) => setPulseSeverity(e.target.value as 'INFO' | 'WARN' | 'CRITICAL')}
              className={uiStyles.fieldSelect}
            >
              <option value="INFO">Normal Stabilization</option>
              <option value="WARN">Warn Surge (+85)</option>
              <option value="CRITICAL">Critical Breach (+140)</option>
            </select>

            <MorphingActionButton
              type="button"
              state={pulseBtnState}
              onClick={() => void handleInjectPulse()}
              idleLabel="Inject Surge Pulse"
              loadingLabel="Persisting..."
              successLabel="Streamed!"
              errorLabel="Retry Pulse"
              idleIcon={<Activity size={14} aria-hidden="true" />}
              className={uiStyles.btnPrimary}
            />
          </div>

          <div className={styles.pulseList} aria-live="polite">
            <AnimatePresence initial={false} mode="popLayout">
              {pulses.length === 0 ? (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className={styles.pulseEmpty}
                >
                  Trigger a pulse above to persist to SQLite and stream via SSE in real time.
                </motion.div>
              ) : (
                pulses.map((p) => {
                  const sevColor =
                    p.severity === 'CRITICAL'
                      ? 'var(--sev-1)'
                      : p.severity === 'WARN'
                        ? 'var(--sev-high)'
                        : 'var(--status-ok)';
                  return (
                    <motion.div
                      key={p.id}
                      layout={!shouldReduceMotion}
                      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.98 }}
                      animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                      transition={KINETIC_SPRING}
                      className={styles.pulseItem}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div className={styles.pulseMeta}>
                          <SeverityBadge level={p.severity} />
                          <span>{p.zoneLabel}</span>
                        </div>
                        <p className={styles.pulseMsg}>{p.message}</p>
                      </div>
                      <div className={`${styles.pulseOcc} tabular-nums`}>
                        <div className={styles.pulseOccVal} style={{ color: sevColor }}>
                          {p.occupancy}%
                        </div>
                        <div className={styles.pulseOccLabel}>OCCUPANCY</div>
                      </div>
                    </motion.div>
                  );
                })
              )}
            </AnimatePresence>
          </div>
        </BentoCard>

        <BentoCard className={styles.span5}>
          <div>
            <div className={styles.cardHeader}>
              <div className={styles.cardTitleGroup}>
                <ShieldAlert size={16} style={{ color: 'var(--sev-high)' }} aria-hidden="true" />
                <h3 className={styles.cardTitle}>SLA Escalation Engine</h3>
              </div>
              <span className={styles.cardMeta}>layoutId morph</span>
            </div>

            <div className={styles.slaTabs}>
              {(['SEV1', 'SEV2', 'SEV3'] as const).map((sev) => {
                const active = selectedSev === sev;
                return (
                  <button
                    key={sev}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedSev(sev)}
                    className={`${styles.slaTabBtn} ${active ? styles.slaTabBtnActive : ''}`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sandbox-sla-pill"
                        transition={KINETIC_SPRING}
                        className={styles.slaPill}
                        style={{ backgroundColor: SLA_RULES[sev].color }}
                      />
                    )}
                    <span className={styles.slaLabel}>{sev}</span>
                  </button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={selectedSev}
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className={styles.slaPanel}
              >
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {activeSla.label}
                </div>
                <div className={styles.slaGrid}>
                  <div className={styles.statBox}>
                    <div className={styles.statLabel}>Ack SLA</div>
                    <div className={`${styles.statValue} tabular-nums`} style={{ color: activeSla.color }}>
                      {activeSla.ack}
                    </div>
                  </div>
                  <div className={styles.statBox}>
                    <div className={styles.statLabel}>Resolve SLA</div>
                    <div className={`${styles.statValue} tabular-nums`} style={{ color: activeSla.color }}>
                      {activeSla.resolve}
                    </div>
                  </div>
                </div>
                <div className={styles.routeBox}>
                  <span>Primary Route</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{activeSla.route}</strong>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className={styles.cardFooter}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <AlertOctagon size={14} style={{ color: 'var(--sev-1)' }} aria-hidden="true" />
              <span>Auto-escalates L1 → L2 on breach</span>
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--status-ok)' }}>Active</span>
          </div>
        </BentoCard>

        <BentoCard className={styles.span5} glowColor="rgba(255, 107, 122, 0.14)">
          <div>
            <div className={styles.cardHeader}>
              <div className={styles.cardTitleGroup}>
                <Database size={16} style={{ color: 'var(--brand-accent)' }} aria-hidden="true" />
                <h3 className={styles.cardTitle}>Zero-Dependency SQLite Core</h3>
              </div>
            </div>
            <p className={styles.bodyCopy}>
              Every incident, crowd reading, immutable audit record, and deployment request persists cleanly in local SQLite via parameterized Prisma queries—bootstrapped automatically on server startup.
            </p>
          </div>
          <div className={styles.slaGrid} style={{ marginTop: 20 }}>
            <div className={styles.statBox}>
              <Users size={16} style={{ color: 'var(--interactive-primary)' }} aria-hidden="true" />
              <div style={{ marginTop: 8, fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 700 }}>
                5 RBAC Roles
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Director to Volunteer</div>
            </div>
            <div className={styles.statBox}>
              <Activity size={16} style={{ color: 'var(--status-ok)' }} aria-hidden="true" />
              <div style={{ marginTop: 8, fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 700 }}>
                Offline Queue
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Resilient Field Sync</div>
            </div>
          </div>
        </BentoCard>

        <BentoCard className={styles.span7}>
          <div className={styles.cardHeader}>
            <div className={styles.cardTitleGroup}>
              <Send size={16} style={{ color: 'var(--interactive-primary)' }} aria-hidden="true" />
              <h3 className={styles.cardTitle}>Request Event Mesh Deployment</h3>
            </div>
            <span className={`${styles.cardMeta} tabular-nums`} style={{ color: 'var(--interactive-primary)' }}>
              {waitlistCount} teams queued in SQLite
            </span>
          </div>

          <form onSubmit={handleWaitlistSubmit} className={styles.waitlistForm}>
            <input
              type="text"
              required
              minLength={2}
              value={waitlistName}
              onChange={(e) => setWaitlistName(e.target.value)}
              placeholder="Operations Lead Name"
              className={uiStyles.fieldInput}
            />
            <input
              type="email"
              required
              value={waitlistEmail}
              onChange={(e) => setWaitlistEmail(e.target.value)}
              placeholder="work@organization.org"
              className={uiStyles.fieldInput}
            />
            <input
              type="text"
              required
              minLength={2}
              value={waitlistOrg}
              onChange={(e) => setWaitlistOrg(e.target.value)}
              placeholder="Venue / Institution Name"
              className={uiStyles.fieldInput}
            />
            <select
              aria-label="Expected attendance scale"
              value={waitlistScale}
              onChange={(e) => setWaitlistScale(e.target.value)}
              className={uiStyles.fieldSelect}
            >
              <option value="UP_TO_5K">Up to 5,000 attendees</option>
              <option value="5K_TO_25K">5,000 – 25,000 attendees</option>
              <option value="25K_TO_100K">25,000 – 100,000 attendees</option>
              <option value="100K_PLUS">100,000+ mega-event</option>
            </select>

            <div className={styles.waitlistFooter}>
              <div className={styles.waitlistFeedback} role="status" aria-live="polite">
                {waitlistMsg && (
                  <span style={{ color: waitlistState === 'error' ? 'var(--sev-1)' : 'var(--status-ok)' }}>
                    {waitlistMsg}
                  </span>
                )}
              </div>
              <MorphingActionButton
                type="submit"
                state={waitlistState}
                idleLabel="Reserve Sandbox Access"
                loadingLabel="Saving..."
                successLabel="Saved to SQLite"
                errorLabel="Check Fields"
                idleIcon={<Send size={14} aria-hidden="true" />}
                className={uiStyles.btnPrimary}
              />
            </div>
          </form>
        </BentoCard>
      </div>
    </section>
  );
}
