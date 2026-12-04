import React, { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, Moon, Radio, Sparkles, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import {
  KineticText,
  MagneticButton,
  SMOOTH_EASE,
} from '../components/motion/MotionPrimitives';
import { useSmoothScroll } from '../components/motion/SmoothScrollProvider';
import { ScrollStorySection } from '../components/showcase/ScrollStorySection';
import { BentoSandboxSection } from '../components/showcase/BentoSandboxSection';
import { useTheme } from '../lib/theme';
import { useAuth } from '../context/AuthContext';
import styles from './ShowcasePage.module.css';

// Strict chunk boundary: Three.js + React Three Fiber are isolated to this lazy chunk
const Hero3DCanvas = lazy(() => import('../components/showcase/Hero3DCanvas'));

export default function ShowcasePage() {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';
  const { reducedMotion, scrollTo } = useSmoothScroll();
  const { user, landingRoute } = useAuth();

  const authCtaTo = user && landingRoute !== '/login' ? landingRoute : '/login';
  const authCtaLabel = user && landingRoute !== '/login' ? 'Open Workspace' : 'Command Sign-In';

  return (
    <div className={styles.page}>
      <a href="#showcase-hero" className="skip-link">
        Skip to showcase
      </a>

      {/* Floating Glassmorphic Showcase Dock */}
      <header className={styles.dockWrap}>
        <div className={styles.dock}>
          <Link to="/" className={styles.brand}>
            <span className={styles.brandDot} aria-hidden="true" />
            <span className={styles.brandText}>KINETIX</span>
          </Link>

          <nav aria-label="Showcase sections" className={styles.navLinks}>
            <button
              type="button"
              onClick={() => scrollTo('#architecture')}
              className={styles.navLinkBtn}
            >
              Architecture
            </button>
            <button
              type="button"
              onClick={() => scrollTo('#sandbox')}
              className={styles.navLinkBtn}
            >
              Live Sandbox
            </button>
          </nav>

          <div className={styles.dockActions}>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
              className={styles.themeBtn}
            >
              {isLight ? <Moon size={14} aria-hidden="true" /> : <Sun size={14} aria-hidden="true" />}
            </button>

            <Link to={authCtaTo} className={styles.dockCta}>
              <span>{authCtaLabel}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      {/* Act I: Full-Viewport Spatial Hero with Lazy Three.js Canvas */}
      <section id="showcase-hero" className={styles.hero}>
        <Suspense fallback={<div aria-hidden="true" className={`kinetix-shimmer ${styles.shimmerFallback}`} />}>
          <Hero3DCanvas isLight={isLight} reducedMotion={reducedMotion} />
        </Suspense>

        <div aria-hidden="true" className={styles.heroScrim} />

        <div className={styles.heroInner}>
          <motion.div
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: SMOOTH_EASE }}
            className={styles.badge}
          >
            <span className={styles.badgeDot} aria-hidden="true" />
            <Radio size={14} aria-hidden="true" />
            <span>Event-Mesh Operations Plane · Real-Time SSE</span>
          </motion.div>

          <KineticText
            as="h1"
            text="Command live events with spatial clarity and sub-second motion."
            className={styles.heroTitle}
          />

          <motion.p
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.28, ease: SMOOTH_EASE }}
            className={styles.heroSubtitle}
          >
            Unified crowd hysteresis telemetry, SLA-tracked incident escalation, field offline sync, and tamper-evident SQLite audit trails—engineered for 60–120 FPS situational awareness.
          </motion.p>

          <motion.div
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.38, ease: SMOOTH_EASE }}
            className={styles.heroCtas}
          >
            <Link to={authCtaTo}>
              <MagneticButton type="button" className={styles.ctaPrimary}>
                <span>{authCtaLabel}</span>
                <ArrowRight size={16} aria-hidden="true" />
              </MagneticButton>
            </Link>

            <MagneticButton
              type="button"
              onClick={() => scrollTo('#sandbox')}
              className={styles.ctaSecondary}
            >
              <Sparkles size={16} style={{ color: 'var(--brand-accent)' }} aria-hidden="true" />
              <span>Try Live Sandbox</span>
            </MagneticButton>
          </motion.div>
        </div>

        <button
          type="button"
          onClick={() => scrollTo('#architecture')}
          aria-label="Scroll to architecture story"
          className={styles.scrollPrompt}
        >
          <span>Scroll</span>
          <ArrowDown size={14} aria-hidden="true" />
        </button>
      </section>

      <ScrollStorySection reducedMotion={reducedMotion} />
      <BentoSandboxSection />

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span style={{ fontFamily: 'var(--font-mono)' }}>KINETIX · EVENT-MESH OPERATIONS</span>
          <div className={styles.footerLinks}>
            <Link to="/login" className={styles.footerLink}>
              Command Sign-In
            </Link>
            <button type="button" onClick={() => scrollTo(0)} className={styles.footerLink}>
              Back to Top
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
