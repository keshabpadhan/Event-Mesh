import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import en from '../lib/i18n/en.json';
import { humanizeEnum } from '../lib/format';

interface TopNavProps {
  eventId: string;
}

const EVENT_LABELS: Record<string, string> = {
  evt_bhubaneswar_2025: 'Cultural Fest 2025',
  evt_soa_iter_fest_2025: 'SOA ITER Fest',
};

export function TopNav({ eventId }: TopNavProps) {
  const { user, logout, getEventRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const role = getEventRole(eventId);

  const canSeeCommand =
    role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR' || role === 'ZONE_LEAD';
  const canSeePlan =
    role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR' || role === 'ZONE_LEAD';
  const canSeeReports =
    role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR' || role === 'AUDITOR';
  const canSeeField = role !== 'AUDITOR';

  const navLinks = [
    ...(canSeeCommand ? [{ to: `/command/${eventId}`, label: en.nav.command }] : []),
    ...(canSeePlan ? [{ to: `/plan/${eventId}`, label: en.nav.plan }] : []),
    ...(canSeeField ? [{ to: `/field/${eventId}`, label: en.nav.field }] : []),
    ...(canSeeReports ? [{ to: `/reports/${eventId}`, label: en.nav.reports }] : []),
  ];

  const navRef = useRef<HTMLElement | null>(null);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const activePath =
    navLinks.find((item) => location.pathname.startsWith(item.to))?.to ?? '';

  useLayoutEffect(() => {
    const updateIndicator = () => {
      const navEl = navRef.current;
      const activeEl = activePath ? linkRefs.current[activePath] : null;
      if (!navEl || !activeEl) {
        setIndicator((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      setIndicator({
        left: activeEl.offsetLeft,
        width: activeEl.offsetWidth,
        ready: true,
      });
    };

    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    return () => window.removeEventListener('resize', updateIndicator);
  }, [activePath, navLinks.length]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const assignedEventIds = Array.from(new Set(user?.assignments.map((a) => a.eventId) ?? []));
  const [eventMenuOpen, setEventMenuOpen] = useState(false);
  const eventMenuRef = useRef<HTMLDivElement | null>(null);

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

  return (
    <header className="no-print sticky top-0 z-30 relative bg-[#0B1120]/85 backdrop-blur-xl text-slate-100 border-b border-white/[0.08] shadow-[0_4px_24px_rgba(0,0,0,0.35)]">
      {/* Subtle top cyan hairline accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#06B6D4]/40 to-transparent"
      />

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 grid grid-cols-[1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-4">
        {/* Left: Brand with live beacon + Event Switcher */}
        <div className="flex items-center justify-start gap-3 min-w-0">
          <Link
            to={navLinks[0]?.to ?? '/login'}
            className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <span className="relative flex h-2.5 w-2.5 items-center justify-center" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full rounded-full bg-[#06B6D4] opacity-60 animate-ping motion-reduce:animate-none" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#22D3EE] shadow-[0_0_8px_#06B6D4]" />
            </span>
            <span
              className="font-display font-bold text-[19px] tracking-tight bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] bg-clip-text text-transparent group-hover:from-white group-hover:to-[#22D3EE] transition-all duration-200"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {en.brand}
            </span>
          </Link>

          {assignedEventIds.length > 1 && (
            <>
              <span className="hidden sm:block w-px h-4 bg-white/10 shrink-0" aria-hidden="true" />
              <div ref={eventMenuRef} className="relative hidden sm:block">
                <button
                  type="button"
                  aria-label="Switch event"
                  aria-haspopup="listbox"
                  aria-expanded={eventMenuOpen}
                  onClick={() => setEventMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#070B12]/80 border border-white/[0.08] shadow-[inset_0_1px_2px_rgba(0,0,0,0.6)] hover:border-[#06B6D4]/35 hover:bg-[#0B1120] text-xs font-medium text-slate-100 transition-all duration-150 whitespace-nowrap cursor-pointer"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#22D3EE] shadow-[0_0_8px_#06B6D4] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{EVENT_LABELS[eventId] ?? eventId}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                      eventMenuOpen ? 'rotate-180 text-[#22D3EE]' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {eventMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Available events"
                    className="absolute left-0 mt-2 w-56 p-1.5 rounded-xl bg-[#0B1120]/95 backdrop-blur-xl border border-white/10 shadow-[0_14px_36px_rgba(0,0,0,0.65)] z-50 flex flex-col gap-1"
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
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium text-left transition-all duration-150 cursor-pointer ${
                            selected
                              ? 'bg-gradient-to-b from-[#06B6D4]/22 to-[#06B6D4]/[0.07] text-white ring-1 ring-[#06B6D4]/45 shadow-[0_2px_10px_rgba(6,182,212,0.16)]'
                              : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.05]'
                          }`}
                        >
                          <span className="truncate">{EVENT_LABELS[id] ?? id}</span>
                          {selected && (
                            <Check className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Center: Segmented Navigation Rail with Sliding Active Pill */}
        <nav
          ref={navRef}
          aria-label="Primary"
          className="relative hidden md:flex items-center gap-1 p-1 rounded-xl bg-[#070B12]/80 border border-white/[0.08] shadow-[inset_0_1px_2px_rgba(0,0,0,0.6)] text-xs font-medium"
        >
          {indicator.ready && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg bg-gradient-to-b from-[#06B6D4]/22 to-[#06B6D4]/[0.07] ring-1 ring-[#06B6D4]/45 shadow-[0_2px_12px_rgba(6,182,212,0.22),inset_0_1px_0_rgba(255,255,255,0.14)] transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{
                width: `${indicator.width}px`,
                transform: `translate3d(${indicator.left}px, 0, 0)`,
              }}
            >
              <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#22D3EE] to-transparent opacity-80" />
            </span>
          )}

          {navLinks.map((item) => {
            const active = item.to === activePath;
            return (
              <Link
                key={item.to}
                ref={(el) => {
                  linkRefs.current[item.to] = el;
                }}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`relative z-10 inline-flex items-center justify-center px-3.5 py-1.5 rounded-lg font-medium transition-colors duration-200 whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: User Role Pill + Sign Out */}
        <div className="flex items-center justify-end gap-2.5 shrink-0">
          {user && (
            <div className="hidden lg:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] text-xs whitespace-nowrap">
              <span className="text-slate-200 font-medium">{user.name}</span>
              {role && (
                <>
                  <span className="w-1 h-1 rounded-full bg-slate-600" aria-hidden="true" />
                  <span className="text-[#22D3EE]/90 font-medium">{humanizeEnum(role)}</span>
                </>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            className="group inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 rounded-lg bg-slate-900/60 border border-white/10 hover:bg-slate-800/90 hover:text-white hover:border-[#06B6D4]/30 hover:shadow-[0_0_12px_rgba(6,182,212,0.12)] active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut
              className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#22D3EE] group-hover:translate-x-0.5 transition-all duration-150"
              aria-hidden="true"
            />
            <span>{en.nav.logout}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
