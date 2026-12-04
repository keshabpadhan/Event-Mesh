import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  AlertOctagon,
  ClipboardList,
  Clock,
  FileBarChart2,
  Monitor,
  Moon,
  Radio,
  Search,
  ShieldAlert,
  Siren,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useTheme } from '../../lib/theme';
import { KINETIC_SPRING } from './MotionPrimitives';
import styles from './CommandPalette.module.css';

interface PaletteAction {
  id: string;
  group: 'Navigation' | 'Filtered Triage' | 'Appearance';
  title: string;
  subtitle: string;
  shortcut?: string;
  Icon: React.ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>;
  run: () => void;
}

export function openCommandPalette() {
  window.dispatchEvent(new CustomEvent('kinetix:open-palette'));
}

export function CommandPalette({ eventId }: { eventId?: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();
  const { mode, setMode } = useTheme();

  const activeEventId = eventId || 'evt_bhubaneswar_2025';

  const actions = useMemo<PaletteAction[]>(() => {
    const closeAnd = (fn: () => void) => () => {
      setOpen(false);
      setQuery('');
      fn();
    };

    return [
      {
        id: 'nav-command',
        group: 'Navigation',
        title: 'Command Centre',
        subtitle: 'Live zones, incident triage & broadcasts',
        shortcut: 'G C',
        Icon: Activity,
        run: closeAnd(() => navigate(`/command/${activeEventId}`)),
      },
      {
        id: 'nav-qrs',
        group: 'Filtered Triage',
        title: 'Quick Response Dispatch (QRS)',
        subtitle: 'Police, Ambulance & Fire emergency triage + entry gates',
        Icon: Siren,
        run: closeAnd(() => {
          navigate(`/command/${activeEventId}`);
          setTimeout(() => {
            document.querySelector('#qrs-dispatch')?.scrollIntoView({ behavior: 'smooth' });
          }, 120);
        }),
      },
      {
        id: 'nav-plan',
        group: 'Navigation',
        title: 'Plan Board',
        subtitle: 'Run-of-show Kanban columns & zones',
        shortcut: 'G P',
        Icon: ClipboardList,
        run: closeAnd(() => navigate(`/plan/${activeEventId}`)),
      },
      {
        id: 'nav-reports',
        group: 'Navigation',
        title: 'Post-Event Report',
        subtitle: 'Executive KPI strip, audit trail & A4 print',
        shortcut: 'G R',
        Icon: FileBarChart2,
        run: closeAnd(() => navigate(`/reports/${activeEventId}`)),
      },
      {
        id: 'nav-field',
        group: 'Navigation',
        title: 'Field Ops View',
        subtitle: 'Mobile-first outdoor responder console',
        Icon: Radio,
        run: closeAnd(() => navigate(`/field/${activeEventId}`)),
      },
      {
        id: 'nav-showcase',
        group: 'Navigation',
        title: 'Spatial Architecture Showcase',
        subtitle: 'Return to interactive overview',
        Icon: Sparkles,
        run: closeAnd(() => navigate('/')),
      },
      {
        id: 'filter-sev1',
        group: 'Filtered Triage',
        title: 'Sev-1 Critical Open Incidents',
        subtitle: 'Filter Command Centre to active Sev-1 items',
        Icon: AlertOctagon,
        run: closeAnd(() => navigate(`/command/${activeEventId}?severity=sev1`)),
      },
      {
        id: 'filter-open',
        group: 'Filtered Triage',
        title: 'All Open Incidents',
        subtitle: 'Filter Command Centre to unresolved incidents',
        Icon: Activity,
        run: closeAnd(() => navigate(`/command/${activeEventId}?status=open`)),
      },
      {
        id: 'filter-breach',
        group: 'Filtered Triage',
        title: 'SLA Breaches',
        subtitle: 'Inspect overdue ack/resolution timers',
        Icon: ShieldAlert,
        run: closeAnd(() => navigate(`/command/${activeEventId}?sla=breached`)),
      },
      {
        id: 'filter-overdue',
        group: 'Filtered Triage',
        title: 'Overdue Run-of-Show Tasks',
        subtitle: 'Highlight overdue tasks on Plan Board',
        Icon: Clock,
        run: closeAnd(() => navigate(`/plan/${activeEventId}?filter=overdue`)),
      },
      {
        id: 'theme-light',
        group: 'Appearance',
        title: 'Switch Theme: Light (Editorial Ivory)',
        subtitle: mode === 'light' ? 'Currently active' : 'Warm Cream & Dusty Rose light mode',
        Icon: Sun,
        run: closeAnd(() => setMode('light')),
      },
      {
        id: 'theme-dark',
        group: 'Appearance',
        title: 'Switch Theme: Dark (Espresso & Ivory)',
        subtitle: mode === 'dark' ? 'Currently active' : 'Espresso Black & Warm Charcoal dark mode',
        Icon: Moon,
        run: closeAnd(() => setMode('dark')),
      },
      {
        id: 'theme-system',
        group: 'Appearance',
        title: 'Switch Theme: System Default',
        subtitle: mode === 'system' ? 'Currently active' : 'Follow OS appearance automatically',
        Icon: Monitor,
        run: closeAnd(() => setMode('system')),
      },
    ];
  }, [activeEventId, mode, navigate, setMode]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    const onOpenEvent = () => setOpen(true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('kinetix:open-palette', onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('kinetix:open-palette', onOpenEvent);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      filtered[selectedIndex]?.run();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => setOpen(false)}
          className={styles.backdrop}
        >
          <motion.div
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -12 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className={styles.dialog}
          >
            <div className={styles.searchBar}>
              <Search size={16} className={styles.searchIcon} aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Jump to view, Sev-1 filter, or switch Light / Dark / System..."
                className={styles.searchInput}
                aria-label="Command palette search"
              />
              <span className={styles.kbdHint}>ESC</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close command palette"
                className={styles.closeBtn}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.results} data-lenis-prevent>
              {filtered.length === 0 ? (
                <div className={styles.empty}>No matching views or commands.</div>
              ) : (
                filtered.map((item, idx) => {
                  const selected = idx === selectedIndex;
                  const Icon = item.Icon;
                  const showGroup =
                    idx === 0 || filtered[idx - 1].group !== item.group;

                  return (
                    <React.Fragment key={item.id}>
                      {showGroup && (
                        <div className={styles.groupLabel}>{item.group}</div>
                      )}
                      <button
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={item.run}
                        className={styles.itemBtn}
                      >
                        {selected && (
                          <motion.span
                            layoutId="command-palette-active"
                            transition={shouldReduceMotion ? { duration: 0.01 } : KINETIC_SPRING}
                            className={styles.itemHighlight}
                          />
                        )}
                        <span className={styles.itemLeft}>
                          <Icon size={15} className={styles.itemIcon} aria-hidden />
                          <span>
                            <div className={styles.itemTitle}>{item.title}</div>
                            <div className={styles.itemSub}>{item.subtitle}</div>
                          </span>
                        </span>
                        {item.shortcut && (
                          <span className={styles.itemRight}>{item.shortcut}</span>
                        )}
                      </button>
                    </React.Fragment>
                  );
                })
              )}
            </div>

            <div className={styles.footer}>
              <span>↑↓ Navigate · ↵ Run</span>
              <span>Cmd / Ctrl + K</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
