import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import en from '../lib/i18n/en.json';
import { humanizeEnum } from '../lib/format';
import { useTheme } from '../lib/theme';

interface TopNavProps {
  eventId: string;
}

const EVENT_LABELS: Record<string, string> = {
  evt_bhubaneswar_2025: 'Cultural Fest',
  evt_soa_iter_fest_2025: 'SOA ITER Fest',
  evt_puri_rath_yatra_2025: 'Puri Rath Yatra',
  evt_dhanu_yatra_bargarh_2025: 'Dhanu Yatra',
};

export function TopNav({ eventId }: TopNavProps) {
  const { user, logout, getEventRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const role = getEventRole(eventId);
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';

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

  return (
    <header
      ref={mobileMenuRef}
      className={`no-print sticky top-0 z-50 border-b shadow-sm ${isLight
        ? 'bg-[#FFFFFF] text-[#023047] border-[#023047]/15 shadow-[0_1px_3px_rgba(2,48,71,0.06)]'
        : 'bg-[#0B1120]/85 backdrop-blur-xl text-slate-100 border-white/[0.08] shadow-[0_4px_24px_rgba(0,0,0,0.35)]'
        }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3 xl:grid xl:grid-cols-[1fr_auto_1fr] xl:gap-4">
        {/* Left: Mobile Hamburger + Brand + Event Switcher */}
        <div className="flex items-center justify-start gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className={`md:hidden w-8 h-8 inline-flex items-center justify-center rounded-full border shadow-sm shrink-0 cursor-pointer transition-colors duration-150 ${isLight
              ? 'bg-[#FFFFFF] border-[#023047]/15 text-[#023047] hover:bg-[#8ECAE6]/20 hover:border-[#219EBC]'
              : 'bg-[#070B12]/60 border-white/[0.10] text-slate-200 hover:bg-white/[0.08]'
              }`}
          >
            {mobileMenuOpen ? (
              <X className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Menu className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <Link
            to={navLinks[0]?.to ?? '/login'}
            className="group inline-flex items-baseline whitespace-nowrap shrink-0 select-none"
          >
            <span
              className={`font-display font-extrabold text-[21px] sm:text-[22px] tracking-[-0.035em] leading-none bg-clip-text text-transparent transition-all duration-200 ${
                isLight
                  ? 'bg-gradient-to-r from-[#023047] to-[#219EBC] group-hover:from-[#219EBC] group-hover:to-[#023047]'
                  : 'bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] group-hover:from-white group-hover:to-[#22D3EE]'
              }`}
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {en.brand}
            </span>
          </Link>

          {assignedEventIds.length > 1 && (
            <>
              <span
                className={`hidden sm:block w-px h-4 shrink-0 ${isLight ? 'bg-[#003459]/15' : 'bg-white/10'}`}
                aria-hidden="true"
              />
              <div ref={eventMenuRef} className="relative hidden sm:block min-w-0">
                <button
                  type="button"
                  aria-label="Switch event"
                  aria-haspopup="listbox"
                  aria-expanded={eventMenuOpen}
                  onClick={() => setEventMenuOpen((v) => !v)}
                  className={`inline-flex items-center gap-2 max-w-[160px] md:max-w-[150px] lg:max-w-[200px] xl:max-w-none px-3 py-1.5 rounded-full border shadow-sm text-xs font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${isLight
                    ? 'bg-[#FFFFFF] border-[#023047]/15 text-[#023047] hover:border-[#219EBC] hover:bg-[#8ECAE6]/15 shadow-[0_1px_2px_rgba(2,48,71,0.06)]'
                    : 'bg-[#070B12]/80 border border-white/[0.08] shadow-[inset_0_1px_2px_rgba(0,0,0,0.6)] hover:border-[#06B6D4]/35 hover:bg-[#0B1120] text-slate-100'
                    }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: isLight ? '#FB8500' : '#22D3EE',
                      boxShadow: isLight ? '0 0 8px #FFB703' : '0 0 8px #06B6D4',
                    }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{EVENT_LABELS[eventId] ?? eventId}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${eventMenuOpen ? 'rotate-180' : ''
                      } ${isLight ? (eventMenuOpen ? 'text-[#FB8500]' : 'text-[#219EBC]') : (eventMenuOpen ? 'text-[#22D3EE]' : 'text-slate-400')}`}
                    aria-hidden="true"
                  />
                </button>

                {eventMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Available events"
                    className={`absolute left-0 mt-2 w-56 p-1.5 rounded-2xl border shadow-sm z-50 flex flex-col gap-1 ${isLight
                      ? 'bg-[#FFFFFF] border-[#023047]/15 shadow-[0_10px_24px_rgba(2,48,71,0.12)]'
                      : 'bg-[#0B1120]/95 backdrop-blur-xl border border-white/10 shadow-[0_14px_36px_rgba(0,0,0,0.65)]'
                      }`}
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
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-left transition-colors duration-150 cursor-pointer ${selected
                            ? isLight
                              ? 'bg-[#FFB703]/20 text-[#023047] ring-1 ring-[#FB8500]/50'
                              : 'bg-gradient-to-b from-[#06B6D4]/22 to-[#06B6D4]/[0.07] text-white ring-1 ring-[#06B6D4]/45 shadow-[0_2px_10px_rgba(6,182,212,0.16)]'
                            : isLight
                              ? 'text-[#023047]/75 hover:text-[#023047] hover:bg-[#8ECAE6]/20'
                              : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.05]'
                            }`}
                        >
                          <span className="truncate">{EVENT_LABELS[id] ?? id}</span>
                          {selected && (
                            <Check
                              className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#007EA7]' : 'text-[#22D3EE]'}`}
                              aria-hidden="true"
                            />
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
          className={`relative hidden md:flex items-center gap-1 p-1 rounded-full border text-xs font-medium ${isLight
            ? 'bg-[#FFFFFF] border-[#023047]/15 shadow-[0_1px_3px_rgba(2,48,71,0.06)]'
            : 'bg-[#070B12]/80 border-white/[0.08] shadow-[inset_0_1px_2px_rgba(0,0,0,0.6)]'
            }`}
        >
          {indicator.ready && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1 bottom-1 left-0 rounded-full transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${isLight
                ? 'bg-gradient-to-b from-[#8ECAE6]/40 to-[#219EBC]/15 ring-1 ring-[#219EBC]/45 shadow-[0_2px_10px_rgba(33,158,188,0.16),inset_0_1px_0_rgba(255,255,255,0.85)]'
                : 'bg-gradient-to-b from-[#06B6D4]/22 to-[#06B6D4]/[0.07] ring-1 ring-[#06B6D4]/45 shadow-[0_2px_12px_rgba(6,182,212,0.22),inset_0_1px_0_rgba(255,255,255,0.14)]'
                }`}
              style={{
                width: `${indicator.width}px`,
                transform: `translate3d(${indicator.left}px, 0, 0)`,
              }}
            >
              <span
                className="absolute inset-x-4 bottom-0 h-[2px] rounded-full opacity-90"
                style={{
                  background: isLight
                    ? 'linear-gradient(to right, transparent, #219EBC, transparent)'
                    : 'linear-gradient(to right, transparent, #22D3EE, transparent)',
                }}
              />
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
                className={`relative z-10 inline-flex items-center justify-center px-2.5 lg:px-4 py-1.5 rounded-full font-medium transition-colors duration-200 whitespace-nowrap shrink-0 ${active
                  ? isLight
                    ? 'text-[#023047] font-semibold'
                    : 'text-white font-semibold'
                  : isLight
                    ? 'text-[#023047]/65 hover:text-[#023047] hover:bg-[#8ECAE6]/15'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                  }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Stacked User Info + Sign Out + Theme Switcher */}
        <div className="flex items-center justify-end gap-2.5 shrink-0">
          {user && (
            <div
              className={`hidden lg:flex flex-col items-end text-right leading-tight whitespace-nowrap pr-2.5 border-r ${
                isLight ? 'border-[#023047]/12' : 'border-white/10'
              }`}
            >
              <span
                className={`text-[13px] font-semibold tracking-tight ${
                  isLight ? 'text-[#023047]' : 'text-slate-100'
                }`}
              >
                {user.name}
              </span>
              {role && (
                <span
                  className={`text-[11px] font-medium mt-0.5 ${
                    isLight ? 'text-[#219EBC]' : 'text-slate-400'
                  }`}
                >
                  {humanizeEnum(role)}
                </span>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            title={en.nav.logout}
            aria-label={en.nav.logout}
            className={`group w-8 h-8 inline-flex items-center justify-center rounded-full border shadow-sm shrink-0 cursor-pointer transition-colors duration-200 ${isLight
              ? 'bg-[#FFFFFF] border-[#023047]/15 text-[#023047] hover:text-[#FB8500] hover:border-[#FB8500]/50 hover:bg-[#FFB703]/15'
              : 'border-white/[0.10] text-slate-400 hover:text-rose-300 hover:bg-white/[0.05]'
              } active:scale-95`}
          >
            <LogOut
              className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-150"
              aria-hidden="true"
            />
          </button>
          {/* Theme switch — right corner */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
            title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
            className={`group w-8 h-8 inline-flex items-center justify-center rounded-full border shadow-sm shrink-0 cursor-pointer transition-colors duration-200 ${isLight
              ? 'bg-[#FFFFFF] border-[#023047]/15 text-[#023047] hover:bg-[#8ECAE6]/20 hover:border-[#219EBC]'
              : 'bg-[#070B12]/60 border-white/[0.10] text-slate-300 hover:bg-white/[0.08]'
              }`}
          >
            {isLight ? (
              <Moon
                className="w-4 h-4 group-hover:rotate-90 transition-transform duration-200"
                aria-hidden="true"
              />
            ) : (
              <Sun
                className="w-4 h-4 group-hover:scale-110 transition-transform duration-200"
                aria-hidden="true"
              />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className={`md:hidden border-t px-4 py-3 space-y-3 ${isLight
            ? 'bg-[#FFFFFF] border-[#023047]/15 shadow-[0_12px_28px_rgba(2,48,71,0.12)]'
            : 'bg-[#0B1120]/95 backdrop-blur-xl border-white/[0.08] shadow-[0_14px_36px_rgba(0,0,0,0.65)]'
            }`}
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {navLinks.map((item) => {
              const active = item.to === activePath;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${active
                    ? isLight
                      ? 'bg-gradient-to-r from-[#8ECAE6]/35 to-[#219EBC]/15 text-[#023047] ring-1 ring-[#219EBC]/40 font-semibold'
                      : 'bg-gradient-to-r from-[#06B6D4]/22 to-[#06B6D4]/[0.07] text-white ring-1 ring-[#06B6D4]/45 font-semibold'
                    : isLight
                      ? 'text-[#023047]/75 hover:text-[#023047] hover:bg-[#8ECAE6]/15'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                    }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {assignedEventIds.length > 1 && (
            <div className={`pt-2.5 border-t ${isLight ? 'border-[#023047]/15' : 'border-white/10'}`}>
              <div className={`px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider ${isLight ? 'text-[#023047]/60' : 'text-slate-400'}`}>
                Switch Event
              </div>
              <div className="flex flex-col gap-1">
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
                      className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-left transition-colors cursor-pointer ${selected
                        ? isLight
                          ? 'bg-[#FFB703]/20 text-[#023047] ring-1 ring-[#FB8500]/50'
                          : 'bg-[#06B6D4]/15 text-white ring-1 ring-[#06B6D4]/45'
                        : isLight
                          ? 'text-[#023047]/75 hover:text-[#023047] hover:bg-[#8ECAE6]/15'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.05]'
                        }`}
                    >
                      <span className="truncate">{EVENT_LABELS[id] ?? id}</span>
                      {selected && (
                        <Check
                          className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#FB8500]' : 'text-[#22D3EE]'}`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {user && (
            <div className={`pt-2.5 border-t flex items-center justify-between text-xs ${isLight ? 'border-[#023047]/15 text-[#023047]/70' : 'border-white/10 text-slate-400'}`}>
              <span className={`font-medium ${isLight ? 'text-[#023047]' : 'text-slate-200'}`}>
                {user.name}
              </span>
              {role && <span>{humanizeEnum(role)}</span>}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
