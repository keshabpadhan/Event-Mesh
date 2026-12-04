import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  Check,
  ChevronDown,
  ClipboardList,
  FileBarChart2,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Radio,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { QuickAlertDto } from '../lib/qrs';
import en from '../lib/i18n/en.json';
import { humanizeEnum } from '../lib/format';
import { ThemeMode, useTheme } from '../lib/theme';
import { KINETIC_SPRING } from './motion/MotionPrimitives';
import styles from './TopNav.module.css';

interface TopNavProps {
  eventId: string;
}

const EVENT_LABELS: Record<string, string> = {
  evt_bhubaneswar_2025: 'Cultural Fest',
  evt_soa_iter_fest_2025: 'SOA ITER Fest',
  evt_puri_rath_yatra_2025: 'Puri Rath Yatra',
  evt_dhanu_yatra_bargarh_2025: 'Dhanu Yatra',
};

const THEME_MODES: Array<{
  value: ThemeMode;
  label: string;
  Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
}> = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'Auto', Icon: Monitor },
];

export function TopNav({ eventId }: TopNavProps) {
  const { user, logout, getEventRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const role = getEventRole(eventId);
  const { mode, setMode } = useTheme();
  const shouldReduceMotion = useReducedMotion();
  const isFieldRoute = location.pathname.startsWith('/field/');

  const canSeeCommand =
    role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR' || role === 'ZONE_LEAD';
  const canSeePlan =
    role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR' || role === 'ZONE_LEAD';
  const canSeeReports =
    role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR' || role === 'AUDITOR';
  const canSeeField = role !== 'AUDITOR';

  const navLinks = [
    ...(canSeeCommand ? [{ to: `/command/${eventId}`, label: en.nav.command, shortLabel: 'Command', Icon: Activity }] : []),
    ...(canSeePlan ? [{ to: `/plan/${eventId}`, label: en.nav.plan, shortLabel: 'Plan', Icon: ClipboardList }] : []),
    ...(canSeeField ? [{ to: `/field/${eventId}`, label: en.nav.field, shortLabel: 'Field', Icon: Radio }] : []),
    ...(canSeeReports ? [{ to: `/reports/${eventId}`, label: en.nav.reports, shortLabel: 'Report', Icon: FileBarChart2 }] : []),
  ];

  const [assignedEventIds, activeNav] = [
    Array.from(new Set(user?.assignments.map((a) => a.eventId) ?? [])),
    navLinks.find((item) => location.pathname.startsWith(item.to)),
  ];
  const activePath = activeNav?.to ?? '';
  const activePageTitle = activeNav?.label ?? en.brand;
  const [activeQrsCount, setActiveQrsCount] = useState(0);

  useEffect(() => {
    let active = true;
    if (!eventId || !user) return;
    apiRequest<{ alerts: QuickAlertDto[] }>(`/api/events/${eventId}/qrs`)
      .then((r) => {
        if (!active) return;
        const count = r.alerts.filter((a) => a.status === 'active' || a.status === 'escalated').length;
        setActiveQrsCount(count);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [eventId, location.pathname, user]);
  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const [eventMenuOpen, setEventMenuOpen] = useState(false);
  const eventMenuRef = useRef<HTMLDivElement | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!eventMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (eventMenuRef.current && !eventMenuRef.current.contains(e.target as Node)) {
        setEventMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEventMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [eventMenuOpen]);

  const handleEventSwitch = (nextEventId: string) => {
    setEventMenuOpen(false);
    if (!nextEventId || nextEventId === eventId) return;
    const section = location.pathname.split('/')[1] || 'command';
    const targetSection = ['command', 'plan', 'field', 'reports'].includes(section)
      ? section
      : 'command';
    navigate(`/${targetSection}/${nextEventId}`);
  };

  const openPalette = () => {
    window.dispatchEvent(new CustomEvent('kinetix:open-palette'));
  };

  return (
    <div ref={mobileMenuRef} className={`no-print ${styles.railWrapper}`}>
      {/* Desktop Slim Left Navigation Rail (>= 960px) */}
      <aside className={styles.rail} aria-label="Workspace navigation">
        <div className={styles.railTop}>
          <div className={styles.brandRow}>
            <Link to={navLinks[0]?.to ?? '/login'} className={styles.brandLink}>
              <span className={styles.brandDot} aria-hidden="true" />
              <span className={styles.brandTitle}>{en.brand}</span>
            </Link>
          </div>

          {!isFieldRoute && (
            <button
              type="button"
              onClick={openPalette}
              className={styles.paletteTrigger}
              aria-label="Open command palette"
            >
              <span className={styles.paletteLeft}>
                <Search size={13} aria-hidden="true" />
                <span>Quick Jump</span>
              </span>
              <span className={styles.paletteKbd}>⌘K</span>
            </button>
          )}

          {assignedEventIds.length > 1 && (
            <div ref={eventMenuRef} className={styles.eventBox}>
              <button
                type="button"
                aria-label="Switch event"
                aria-haspopup="listbox"
                aria-expanded={eventMenuOpen}
                onClick={() => setEventMenuOpen((v) => !v)}
                className={styles.eventTrigger}
              >
                <span className={styles.eventTriggerLeft}>
                  <span className={styles.eventDot} aria-hidden="true" />
                  <span className={styles.eventTriggerName}>
                    {EVENT_LABELS[eventId] ?? eventId}
                  </span>
                </span>
                <ChevronDown
                  size={14}
                  className={`${styles.chevron} ${eventMenuOpen ? styles.chevronOpen : ''}`}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence>
                {eventMenuOpen && (
                  <motion.div
                    role="listbox"
                    aria-label="Available events"
                    initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
                    animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.97 }}
                    transition={KINETIC_SPRING}
                    className={styles.eventMenu}
                  >
                    {assignedEventIds.map((id) => {
                      const selected = id === eventId;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => handleEventSwitch(id)}
                          className={`${styles.eventOption} ${selected ? styles.eventOptionSelected : ''}`}
                        >
                          <span className={styles.eventTriggerName}>{EVENT_LABELS[id] ?? id}</span>
                          {selected && <Check size={14} aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <nav aria-label="Primary" className={styles.navList}>
            {navLinks.map(({ to, label, Icon }) => {
              const active = to === activePath;
              return (
                <Link
                  key={to}
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={`${styles.navLink} ${active ? styles.navLinkActive : ''}`}
                >
                  {active && (
                    <motion.span
                      layoutId="topnav-active-pill"
                      transition={shouldReduceMotion ? { duration: 0.01 } : KINETIC_SPRING}
                      aria-hidden="true"
                      className={styles.navPill}
                    />
                  )}
                  <span className={styles.navContent}>
                    <Icon size={16} aria-hidden="true" />
                    <span>{label}</span>
                    {to.startsWith(`/command/${eventId}`) && activeQrsCount > 0 && (
                      <span className={styles.qrsNavBadge} aria-label={`${activeQrsCount} active QRS dispatches`}>
                        {activeQrsCount}
                      </span>
                    )}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className={styles.railBottom}>
          {user && (
            <div className={styles.userCard}>
              <div className={styles.userName}>{user.name}</div>
              {role && <div className={styles.userRole}>{humanizeEnum(role)}</div>}
            </div>
          )}

          {/* 3-Way Light / Dark / System Theme Toggle */}
          <div className={styles.themeSegmented} role="radiogroup" aria-label="Color theme">
            {THEME_MODES.map(({ value, label, Icon }) => {
              const selected = mode === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setMode(value)}
                  className={`${styles.themeOpt} ${selected ? styles.themeOptActive : ''}`}
                  title={value === 'system' ? 'Follow system theme' : `${label} theme`}
                >
                  {selected && (
                    <motion.span
                      layoutId="topnav-theme-pill"
                      transition={shouldReduceMotion ? { duration: 0.01 } : KINETIC_SPRING}
                      aria-hidden="true"
                      className={styles.themeOptPill}
                    />
                  )}
                  <Icon size={12} aria-hidden />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title={en.nav.logout}
            aria-label={en.nav.logout}
            className={styles.logoutFullBtn}
          >
            <LogOut size={14} aria-hidden="true" />
            <span>{en.nav.logout}</span>
          </button>
        </div>
      </aside>

      {/* Compact Sticky Mobile Top Bar (< 960px; omitted on Field route since FieldAppPage has its own mobile header) */}
      {!isFieldRoute && (
        <div className={styles.mobileBar}>
          <header className={styles.mobileHeader}>
            <div className={styles.mobileLeft}>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label={mobileMenuOpen ? 'Close workspace menu' : 'Open workspace menu'}
                aria-expanded={mobileMenuOpen}
                className={styles.mobileIconBtn}
              >
                {mobileMenuOpen ? <X size={17} aria-hidden="true" /> : <Menu size={17} aria-hidden="true" />}
              </button>

              <span className={styles.mobileLiveDot} aria-hidden="true" />
              <span className={styles.mobilePageTitle}>{activePageTitle}</span>
            </div>

            <div className={styles.mobileRight}>
              <div className={styles.mobileThemeMini} role="radiogroup" aria-label="Color theme">
                {THEME_MODES.map(({ value, label, Icon }) => {
                  const selected = mode === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`${label} theme`}
                      title={`${label} theme`}
                      onClick={() => setMode(value)}
                      className={`${styles.mobileThemeBtn} ${selected ? styles.mobileThemeBtnActive : ''}`}
                    >
                      <Icon size={14} aria-hidden />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={openPalette}
                aria-label="Search and jump"
                className={styles.mobileIconBtn}
              >
                <Search size={16} aria-hidden="true" />
              </button>
            </div>
          </header>

          <AnimatePresence>
            {mobileMenuOpen && (
              <motion.div
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={KINETIC_SPRING}
                className={styles.mobileDrawer}
              >
                {assignedEventIds.length > 1 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {assignedEventIds.map((id) => {
                      const selected = id === eventId;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            handleEventSwitch(id);
                          }}
                          className={`${styles.eventOption} ${selected ? styles.eventOptionSelected : ''}`}
                        >
                          <span className={styles.eventTriggerName}>{EVENT_LABELS[id] ?? id}</span>
                          {selected && <Check size={14} aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {user && (
                  <div className={styles.userCard}>
                    <div className={styles.userName}>{user.name}</div>
                    {role && <div className={styles.userRole}>{humanizeEnum(role)}</div>}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  className={styles.logoutFullBtn}
                >
                  <LogOut size={15} aria-hidden="true" />
                  <span>{en.nav.logout}</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Fixed Bottom Tab Bar (< 768px) when multiple workspace views are accessible */}
      {navLinks.length > 1 && (
        <nav className={styles.bottomTabBar} aria-label="Mobile navigation tabs">
          <div className={styles.bottomTabGrid}>
            {navLinks.map(({ to, shortLabel, Icon }) => {
              const active = to === activePath;
              return (
                <Link
                  key={to}
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={`${styles.bottomTabLink} ${active ? styles.bottomTabLinkActive : ''}`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-bottom-pill"
                      transition={shouldReduceMotion ? { duration: 0.01 } : KINETIC_SPRING}
                      aria-hidden="true"
                      className={styles.bottomTabPill}
                    />
                  )}
                  <Icon size={17} aria-hidden="true" />
                  <span>{shortLabel}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
