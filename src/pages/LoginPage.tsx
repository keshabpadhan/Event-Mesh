import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  Moon,
  Phone,
  Sun,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../lib/api';
import en from '../lib/i18n/en.json';
import { formatEventName } from '../lib/format';
import { useTheme } from '../lib/theme';
import {
  BentoCard,
  KINETIC_SPRING,
  MagneticButton,
  SMOOTH_EASE,
} from '../components/motion/MotionPrimitives';
import uiStyles from '../styles/ui.module.css';
import styles from './LoginPage.module.css';

interface DemoAccount {
  name: string;
  phone: string;
  role: string;
  zoneName: string | null;
}

interface DemoEventOption {
  id: string;
  name: string;
  venue: string;
}

const SHORT_EVENT_NAMES: Record<string, string> = {
  evt_bhubaneswar_2025: 'Cultural Fest',
  evt_soa_iter_fest_2025: 'SOA ITER Fest',
  evt_puri_rath_yatra_2025: 'Puri Rath Yatra',
  evt_dhanu_yatra_bargarh_2025: 'Dhanu Yatra',
};

function resolveLoginCanvasPalette(isLight: boolean) {
  if (isLight) {
    return {
      mode: 'light' as const,
      bg: '#FAF8F4',
      primary: '#9E4757',
      secondary: '#C26675',
      crimson: '#B91C3C',
      sand: '#D3C9B8',
      lineColor: 'rgba(158, 71, 87, 0.22)',
      lineAltColor: '#D3C9B8',
      cursorWash: 'rgba(194, 102, 117, 0.18)',
      nodeAlpha: 0.72,
    };
  }
  return {
    mode: 'dark' as const,
    bg: '#000000',
    primary: '#B81D55',
    secondary: '#D12664',
    violet: '#8B5CF6',
    teal: '#2DD4BF',
    lineColor: 'rgba(184, 29, 85, 0.28)',
    lineAltColor: 'rgba(139, 92, 246, 0.20)',
    cursorWash: 'rgba(209, 38, 100, 0.16)',
    nodeAlpha: 0.85,
  };
}

function LoginNodeMeshCanvas({
  theme,
  reducedMotion,
}: {
  theme: 'light' | 'dark';
  reducedMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paletteRef = useRef(resolveLoginCanvasPalette(theme === 'light'));

  useEffect(() => {
    paletteRef.current = resolveLoginCanvasPalette(theme === 'light');
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncFromDom = () => {
      const activeLight = document.documentElement.dataset.theme === 'light';
      paletteRef.current = resolveLoginCanvasPalette(activeLight);
    };
    syncFromDom();

    const observer = new MutationObserver(syncFromDom);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    let rafId = 0;
    let width = 0;
    let height = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const count = window.innerWidth < 768 ? 14 : 28;
    const pointer = { x: -9999, y: -9999, active: false };

    const nodes = Array.from({ length: count }, (_, i) => ({
      x: ((i * 137) % 100) / 100,
      y: ((i * 293) % 100) / 100,
      vx: (((i % 5) - 2) * 0.00018) || 0.00012,
      vy: ((((i + 2) % 5) - 2) * 0.00016) || -0.00012,
      r: 2 + (i % 3),
      role: i % 10, // 0-5 primary/secondary, 6-8 accent, 9 subtle depth highlight
    }));

    const pickNodeColor = (role: number): string => {
      const p = paletteRef.current;
      if (p.mode === 'light') {
        if (role <= 4) return p.primary;
        if (role <= 7) return p.secondary;
        return role === 8 ? p.crimson : p.sand;
      }
      if (role <= 4) return p.primary;
      if (role <= 6) return p.secondary;
      return role <= 8 ? p.violet : p.teal;
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = () => {
      if (document.hidden) return;
      const p = paletteRef.current;

      ctx.globalAlpha = 1;
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, width, height);

      if (pointer.active && !reducedMotion) {
        const grad = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          240
        );
        grad.addColorStop(0, p.cursorWash);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      for (const n of nodes) {
        if (!reducedMotion) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 0.04 || n.x > 0.96) n.vx *= -1;
          if (n.y < 0.04 || n.y > 0.96) n.vy *= -1;
        }
      }

      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        const ax = nodes[i].x * width;
        const ay = nodes[i].y * height;
        for (let j = i + 1; j < nodes.length; j++) {
          const bx = nodes[j].x * width;
          const by = nodes[j].y * height;
          const dist = Math.hypot(ax - bx, ay - by);
          if (dist < 190) {
            ctx.strokeStyle = (i + j) % 4 === 0 ? p.lineAltColor : p.lineColor;
            ctx.globalAlpha = Math.max(0.12, 1 - dist / 190) * 0.72;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
          }
        }
      }

      for (const n of nodes) {
        ctx.globalAlpha = p.nodeAlpha;
        ctx.fillStyle = pickNodeColor(n.role);
        ctx.beginPath();
        ctx.arc(n.x * width, n.y * height, n.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!reducedMotion && !document.hidden) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else {
        cancelAnimationFrame(rafId);
        drawFrame();
      }
    };

    resize();
    drawFrame();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reducedMotion]);

  return <canvas ref={canvasRef} aria-hidden="true" className={styles.nodeCanvas} />;
}

export default function LoginPage() {
  const { user, landingRoute, login } = useAuth();
  const navigate = useNavigate();

  const [phone, setPhone] = useState('+919861000002');
  const [pin, setPin] = useState('1234');
  const [pinVisible, setPinVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [demoEvents, setDemoEvents] = useState<DemoEventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [demoEventName, setDemoEventName] = useState<string>('');
  const [staffOpen, setStaffOpen] = useState(false);
  const [eventMenuOpen, setEventMenuOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!eventMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (!(e.target instanceof Element && e.target.closest('[data-event-menu]'))) {
        setEventMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEventMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [eventMenuOpen]);

  const formatPhone = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (digits.length === 0) return '';
    if (digits.startsWith('91')) {
      const rest = digits.slice(2);
      if (rest.length <= 5) return `+91 ${rest}`;
      return `+91 ${rest.slice(0, 5)} ${rest.slice(5)}`;
    }
    return `+${digits}`;
  };

  useEffect(() => {
    if (user && landingRoute && landingRoute !== '/login') {
      navigate(landingRoute, { replace: true });
    }
  }, [user, landingRoute, navigate]);

  useEffect(() => {
    const query = selectedEventId ? `?eventId=${encodeURIComponent(selectedEventId)}` : '';
    apiRequest<{
      eventId?: string;
      eventName?: string;
      events?: DemoEventOption[];
      accounts: DemoAccount[];
    }>(`/api/auth/demo-accounts${query}`)
      .then((res) => {
        setDemoAccounts(res.accounts || []);
        setDemoEventName(res.eventName || '');
        if (res.events && res.events.length > 0) {
          setDemoEvents(res.events);
        }
        if (!selectedEventId && res.eventId) {
          setSelectedEventId(res.eventId);
        }
      })
      .catch(() => undefined);
  }, [selectedEventId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const normalizedPhone = phone.replace(/\s+/g, '');
      const res = await login(normalizedPhone, pin.trim(), selectedEventId || undefined);
      navigate(res.landingRoute, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to sign in. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const staffPanelContent = (
    <div id="demo-staff-panel" className={styles.rosterPanel}>
      <div className={styles.rosterHead}>
        <span className={styles.rosterTitle}>
          {formatEventName(demoEventName) || 'Event Mesh Operations'}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className={`${styles.rosterCount} tabular-nums`}>{demoAccounts.length} Active</span>
          <button
            type="button"
            onClick={() => setStaffOpen(false)}
            aria-label="Close staff accounts"
            className={styles.rosterCloseMobile}
          >
            <span aria-hidden="true">&times;</span>
          </button>
        </div>
      </div>

      {demoEvents.length > 1 && (
        <div className={styles.eventSelectBar}>
          <div data-event-menu>
            <button
              type="button"
              aria-label="Select event"
              aria-haspopup="listbox"
              aria-expanded={eventMenuOpen}
              onClick={() => setEventMenuOpen((v) => !v)}
              className={styles.eventSelectBtn}
            >
              <span>
                {SHORT_EVENT_NAMES[selectedEventId] ?? (formatEventName(demoEventName) || 'Select event')}
              </span>
              <ChevronDown
                size={15}
                className={`${styles.chevron} ${eventMenuOpen ? styles.chevronRotated : ''}`}
                aria-hidden="true"
              />
            </button>

            {eventMenuOpen && (
              <div role="listbox" aria-label="Available events" className={styles.eventDropdown}>
                {demoEvents.map((ev) => {
                  const active = ev.id === selectedEventId;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedEventId(ev.id);
                        setError(null);
                        setEventMenuOpen(false);
                      }}
                      className={`${styles.eventOption} ${active ? styles.eventOptionActive : ''}`}
                    >
                      <span>{SHORT_EVENT_NAMES[ev.id] ?? ev.name}</span>
                      {active && <Check size={14} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <div className={styles.rosterScroll}>
        <table className={styles.rosterTable}>
          <thead>
            <tr>
              <th scope="col">Staff Member</th>
              <th scope="col">Role</th>
              <th scope="col">Phone</th>
            </tr>
          </thead>
          <tbody id="staff-roster-body">
            {demoAccounts.map((acc) => {
              const selected = phone.replace(/\s+/g, '') === acc.phone;
              return (
                <tr
                  key={acc.phone}
                  data-phone={acc.phone}
                  data-name={acc.name}
                  data-role={acc.role}
                  aria-selected={selected}
                  tabIndex={0}
                  onClick={() => {
                    setPhone(formatPhone(acc.phone.replace('+', '')));
                    setPin('1234');
                    setError(null);
                    setStaffOpen(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPhone(formatPhone(acc.phone.replace('+', '')));
                      setPin('1234');
                      setError(null);
                      setStaffOpen(false);
                    }
                  }}
                  className={`${styles.rosterRow} ${selected ? styles.rosterRowSelected : ''}`}
                >
                  <td style={{ fontWeight: selected ? 600 : 500 }}>{acc.name}</td>
                  <td style={{ color: 'var(--text-secondary)' }}>{acc.role}</td>
                  <td className={`${styles.rosterPhone} tabular-nums`}>{formatPhone(acc.phone)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  const loginCardContent = (
    <BentoCard>
      <article className={styles.loginArticle}>
        <header className={styles.cardHeader}>
          <span className={styles.brandName}>{en.brand}</span>
          <h1 className={styles.portalTitle}>Command Portal Sign In</h1>
          <span aria-hidden="true" className={styles.accentRule} />
          <p className={styles.gatewaySub}>
            Connected to Event Mesh Local Gateway • Authenticate to begin.
          </p>
        </header>

        <form onSubmit={handleSubmit} className={styles.form}>
          <label className={styles.fieldGroup}>
            <span className={styles.fieldLabel}>Phone Number</span>
            <div className={styles.inputWrap}>
              <Phone size={15} className={styles.inputIcon} aria-hidden="true" />
              <input
                id="login-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={phone}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9+]/g, '');
                  setPhone(formatPhone(raw));
                }}
                placeholder="+91 98610 00002"
                className={`${uiStyles.fieldInput} ${styles.iconInput} tabular-nums`}
              />
            </div>
          </label>

          <label className={styles.fieldGroup}>
            <span className={styles.fieldLabel}>4-Digit PIN</span>
            <div className={styles.inputWrap}>
              <Lock size={15} className={styles.inputIcon} aria-hidden="true" />
              <input
                id="login-pin"
                type={pinVisible ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={4}
                required
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className={`${uiStyles.fieldInput} ${styles.iconInput} tabular-nums`}
              />
              <button
                type="button"
                aria-label={pinVisible ? 'Hide PIN' : 'Show PIN'}
                onClick={() => setPinVisible(!pinVisible)}
                className={styles.pinToggle}
              >
                {pinVisible ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
              </button>
            </div>
          </label>

          <MagneticButton
            type="submit"
            disabled={submitting}
            className={`${uiStyles.btnPrimary} ${styles.submitBtn}`}
          >
            <span>{submitting ? en.login.submitting : en.login.submit}</span>
            <ArrowRight size={15} aria-hidden="true" />
          </MagneticButton>

          <p
            id="sign-in-feedback"
            role="status"
            aria-live="polite"
            className={error ? styles.errorFeedback : styles.hidden}
          >
            <span>{error ?? ''}</span>
          </p>
        </form>

        <div className={styles.dividerRow}>
          <span className={styles.dividerLine} />
          <span className={styles.dividerText}>or</span>
          <span className={styles.dividerLine} />
        </div>

        <button
          id="toggle-staff-btn"
          type="button"
          aria-expanded={staffOpen}
          aria-controls="demo-staff-panel"
          onClick={() => setStaffOpen((v) => !v)}
          className={styles.staffToggleBtn}
        >
          <span className={styles.staffToggleLeft}>
            <Users size={15} style={{ color: 'var(--interactive-primary)' }} aria-hidden="true" />
            <span>Demo Staff Accounts</span>
            <span className={styles.pinTag}>PIN: 1234</span>
          </span>
          <ChevronRight
            id="toggle-staff-chevron"
            size={15}
            className={`${styles.chevron} ${staffOpen ? styles.chevronRotated : ''}`}
            aria-hidden="true"
          />
        </button>
      </article>
    </BentoCard>
  );

  return (
    <div className={styles.page}>
      <LoginNodeMeshCanvas theme={theme} reducedMotion={Boolean(shouldReduceMotion)} />
      <Link to="/" className={styles.backPill}>
        <ArrowLeft size={14} aria-hidden="true" />
        <span>Showcase</span>
      </Link>

      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
        title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
        className={styles.themeBtn}
      >
        {isLight ? <Moon size={15} aria-hidden="true" /> : <Sun size={15} aria-hidden="true" />}
      </button>

      <main className={styles.main}>
        <motion.div
          layout={!shouldReduceMotion}
          transition={KINETIC_SPRING}
          className={styles.desktopStage}
        >
          <motion.div
            layout={!shouldReduceMotion}
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: SMOOTH_EASE }}
            className={styles.cardCol}
          >
            {loginCardContent}
          </motion.div>

          <AnimatePresence>
            {staffOpen && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className={styles.mobileBackdrop}
                  onClick={() => setStaffOpen(false)}
                />
                <motion.div
                  key="staff-panel"
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: 20, scale: 0.97 }}
                  animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, x: 0, scale: 1 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: 14, scale: 0.97 }}
                  transition={KINETIC_SPRING}
                  className={styles.rosterCol}
                  onClick={() => setStaffOpen(false)}
                >
                  <div className={styles.rosterAbs} onClick={(e) => e.stopPropagation()}>
                    {staffPanelContent}
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </motion.div>
      </main>
    </div>
  );
}
