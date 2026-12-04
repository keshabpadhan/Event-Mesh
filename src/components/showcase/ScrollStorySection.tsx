import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Activity, Radio, ShieldCheck, Zap } from 'lucide-react';
import { BentoCard, KineticText, SeverityBadge } from '../motion/MotionPrimitives';
import styles from './ScrollStorySection.module.css';

gsap.registerPlugin(ScrollTrigger);

interface StoryChapter {
  index: string;
  tag: string;
  title: string;
  description: string;
  metricLabel: string;
  metricValue: string;
  accent: string;
  zoneStatus: Array<{ name: string; pct: number; band: 'NORMAL' | 'WARN' | 'CRITICAL' }>;
}

const CHAPTERS: StoryChapter[] = [
  {
    index: '01',
    tag: 'SENSE · HYSTERESIS TELEMETRY',
    title: 'Detect crowd surges before thresholds fracture.',
    description:
      'Dual-threshold hysteresis bands absorb sensor jitter across entry gates, concourses, and stages—eliminating alert fatigue while isolating genuine inflow spikes.',
    metricLabel: 'ZONE INFLOW LATENCY',
    metricValue: '< 140 ms',
    accent: 'var(--interactive-primary)',
    zoneStatus: [
      { name: 'Gate Alpha North', pct: 62, band: 'NORMAL' },
      { name: 'Main Stage Bowl', pct: 74, band: 'NORMAL' },
      { name: 'Food Pavilion West', pct: 48, band: 'NORMAL' },
    ],
  },
  {
    index: '02',
    tag: 'ROUTE · DETERMINISTIC SLA',
    title: 'Auto-route incidents with live escalation clocks.',
    description:
      'SEV-1 medical and stampede risks dispatch directly to specialized zone teams with 2-minute acknowledgement SLAs and automatic L1/L2 escalation ladders.',
    metricLabel: 'SEV-1 ACK TARGET',
    metricValue: '02:00 MIN',
    accent: 'var(--sev-high)',
    zoneStatus: [
      { name: 'Gate Alpha North', pct: 86, band: 'WARN' },
      { name: 'Main Stage Bowl', pct: 94, band: 'CRITICAL' },
      { name: 'Food Pavilion West', pct: 66, band: 'NORMAL' },
    ],
  },
  {
    index: '03',
    tag: 'RESOLVE · IMMUTABLE AUDIT',
    title: 'Synchronize field units and lock tamper-evident logs.',
    description:
      'Server-Sent Events propagate acknowledgements, targeted WhatsApp/in-app broadcasts, and offline field reports into an append-only post-event ledger.',
    metricLabel: 'AUDIT INTEGRITY',
    metricValue: '100% APPEND-ONLY',
    accent: 'var(--status-ok)',
    zoneStatus: [
      { name: 'Gate Alpha North', pct: 68, band: 'NORMAL' },
      { name: 'Main Stage Bowl', pct: 71, band: 'NORMAL' },
      { name: 'Food Pavilion West', pct: 52, band: 'NORMAL' },
    ],
  },
];

export function ScrollStorySection({ reducedMotion }: { reducedMotion: boolean }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bgLayerRef = useRef<HTMLDivElement | null>(null);
  const fgCardRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (reducedMotion || !containerRef.current) return;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: containerRef.current,
        start: 'top top',
        end: '+=2100',
        pin: true,
        scrub: 0.6,
        onUpdate: (self) => {
          const p = self.progress;
          const idx = p < 0.33 ? 0 : p < 0.67 ? 1 : 2;
          setActiveIndex((prev) => (prev === idx ? prev : idx));

          if (bgLayerRef.current) {
            gsap.set(bgLayerRef.current, { y: -p * 48, scale: 1 + p * 0.04 });
          }
          if (fgCardRef.current) {
            gsap.set(fgCardRef.current, { y: -p * 28 });
          }
        },
      });
    }, containerRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const current = CHAPTERS[activeIndex] ?? CHAPTERS[0];

  if (reducedMotion) {
    return (
      <section id="architecture" className={styles.reducedSection}>
        <div className={styles.reducedHeader}>
          <p className={styles.reducedTag}>Operational Pipeline</p>
          <h2 className={styles.headline}>From crowd telemetry to verified resolution.</h2>
        </div>
        <div className={styles.reducedGrid}>
          {CHAPTERS.map((ch) => (
            <BentoCard key={ch.index} className={styles.rigCard}>
              <span className={styles.chapterTag} style={{ color: ch.accent }}>
                {ch.index} · {ch.tag}
              </span>
              <h3 className={styles.chapterTitle}>{ch.title}</h3>
              <p className={styles.chapterDesc}>{ch.description}</p>
            </BentoCard>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section id="architecture" ref={containerRef} className={styles.section}>
      <div ref={bgLayerRef} aria-hidden="true" className={styles.bgLayer}>
        <div className={styles.bgOrb} />
      </div>

      <div className={styles.grid}>
        <div className={styles.leftCol}>
          <div className={styles.pill}>
            <Activity size={14} style={{ color: 'var(--brand-accent)' }} aria-hidden="true" />
            <span>Scroll-Scrubbed Pipeline</span>
          </div>

          <KineticText
            as="h2"
            inView
            text="Three deterministic phases under live load."
            className={styles.headline}
          />

          <div className={styles.chapters}>
            {CHAPTERS.map((ch, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={ch.index}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`${styles.chapterBtn} ${active ? styles.chapterBtnActive : ''}`}
                >
                  <div className={styles.chapterTop}>
                    <span className={styles.chapterTag} style={{ color: ch.accent }}>
                      {ch.index} · {ch.tag}
                    </span>
                    <span className={`${styles.chapterMetric} tabular-nums`}>{ch.metricValue}</span>
                  </div>
                  <h3 className={styles.chapterTitle}>{ch.title}</h3>
                  {active && <p className={styles.chapterDesc}>{ch.description}</p>}
                </button>
              );
            })}
          </div>
        </div>

        <div ref={fgCardRef} className={styles.rightCol}>
          <BentoCard className={styles.rigCard}>
            <div className={styles.rigHeader}>
              <div className={styles.rigHeaderLeft}>
                <span
                  className={styles.rigDot}
                  style={{ backgroundColor: current.accent, boxShadow: `0 0 12px ${current.accent}` }}
                />
                <span className={styles.rigLabel}>Phase {current.index} Telemetry Rig</span>
              </div>
              <span className={`${styles.rigMetric} tabular-nums`}>
                {current.metricLabel}: {current.metricValue}
              </span>
            </div>

            <div className={styles.zoneList}>
              {current.zoneStatus.map((z) => {
                const barColor =
                  z.band === 'CRITICAL'
                    ? 'var(--sev-1)'
                    : z.band === 'WARN'
                      ? 'var(--sev-high)'
                      : 'var(--status-ok)';
                return (
                  <div key={z.name} className={styles.zoneRow}>
                    <div className={styles.zoneRowTop}>
                      <span>{z.name}</span>
                      <SeverityBadge level={z.band} label={`${z.pct}% · ${z.band}`} />
                    </div>
                    <div className={styles.barTrack}>
                      <div
                        className={styles.barFill}
                        style={{
                          backgroundColor: barColor,
                          transform: `scaleX(${z.pct / 100})`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className={styles.rigFooter}>
              <div className={styles.rigTile}>
                <Radio size={16} style={{ color: 'var(--interactive-primary)' }} aria-hidden="true" />
                <span>SSE Pub/Sub</span>
              </div>
              <div className={styles.rigTile}>
                <Zap size={16} style={{ color: 'var(--sev-high)' }} aria-hidden="true" />
                <span>SLA Escalator</span>
              </div>
              <div className={styles.rigTile}>
                <ShieldCheck size={16} style={{ color: 'var(--status-ok)' }} aria-hidden="true" />
                <span>SQLite Audit</span>
              </div>
            </div>
          </BentoCard>
        </div>
      </div>
    </section>
  );
}
