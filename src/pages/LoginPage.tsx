import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Phone,
  Lock,
  Eye,
  EyeOff,
  Users,
  ChevronRight,
  ChevronDown,
  Check,
  ArrowRight,
  Send,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../lib/api';
import en from '../lib/i18n/en.json';
import { formatEventName } from '../lib/format';
import { useThemeUI } from '../lib/theme-ui';
import { useTheme } from '../lib/theme';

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
  const ui = useThemeUI();
  const isLight = ui.isLight;
  const { toggleTheme } = useTheme();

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

  // Demo staff panel content — shared between desktop side-by-side and mobile overlay
  const staffPanelContent = (
    <div className={`flex flex-col h-full min-h-0 overflow-hidden ${ui.surface}`}>
      <div className={`px-3 sm:px-4 py-3 border-b ${ui.border} flex items-center justify-between gap-2 shrink-0`}>
        <span className={`font-body text-xs font-medium ${ui.textPrimary} truncate`} data-design-text-token="body-sm">
          {formatEventName(demoEventName) || 'Event Mesh Operations'}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`font-mono text-[10px] font-medium tabular-nums ${isLight ? 'text-[#219EBC]' : 'text-[#06B6D4]'}`}>
            {demoAccounts.length} Active
          </span>
          <button
            type="button"
            onClick={() => setStaffOpen(false)}
            aria-label="Close staff accounts"
            className={`md:hidden w-6 h-6 inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${
              isLight
                ? 'text-[#023047]/70 hover:text-[#023047] hover:bg-[#8ECAE6]/20'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <span aria-hidden="true">&times;</span>
          </button>
        </div>
      </div>
      {demoEvents.length > 1 && (
        <div className={`px-3.5 py-2.5 border-b ${ui.border} shrink-0`}>
          <div data-event-menu className="relative">
            <button
              type="button"
              aria-label="Select event"
              aria-haspopup="listbox"
              aria-expanded={eventMenuOpen}
              onClick={() => setEventMenuOpen((v) => !v)}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                isLight
                  ? 'bg-[#FFFFFF] border-[#023047]/15 text-[#023047] hover:border-[#219EBC] hover:bg-[#8ECAE6]/15 shadow-[0_1px_2px_rgba(2,48,71,0.06)]'
                  : 'bg-[#070B12]/80 border-white/[0.10] text-slate-100 hover:border-[#06B6D4]/40 hover:bg-[#0B1120]'
              }`}
            >
              <span className="truncate">
                {SHORT_EVENT_NAMES[selectedEventId] ?? (formatEventName(demoEventName) || 'Select event')}
              </span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                  eventMenuOpen ? 'rotate-180' : ''
                } ${isLight ? 'text-[#219EBC]' : 'text-[#22D3EE]'}`}
                aria-hidden="true"
              />
            </button>

            {eventMenuOpen && (
              <div
                role="listbox"
                aria-label="Available events"
                className={`absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl border p-1.5 shadow-lg ${
                  isLight
                    ? 'bg-[#FFFFFF] border-[#023047]/15 shadow-[0_12px_28px_rgba(2,48,71,0.14)]'
                    : 'bg-[#0B1120] border-white/[0.12] shadow-[0_14px_32px_rgba(0,0,0,0.65)]'
                }`}
              >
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
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                        active
                          ? isLight
                            ? 'bg-[#8ECAE6]/25 text-[#023047] font-semibold'
                            : 'bg-[#06B6D4]/15 text-white font-semibold'
                          : isLight
                            ? 'text-[#023047]/80 hover:text-[#023047] hover:bg-[#8ECAE6]/15'
                            : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="truncate">{SHORT_EVENT_NAMES[ev.id] ?? ev.name}</span>
                      {active && (
                        <Check
                          className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#219EBC]' : 'text-[#22D3EE]'}`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        <div data-component-id="table-selectable" data-component-type="table" data-component-variant="selectable" className="w-full">
          <table className="w-full text-left border-collapse">
            <thead className={`sticky top-0 z-10 border-b ${ui.border} ${isLight ? 'bg-[#F4FAFD]' : 'bg-[#080C14]'}`}>
              <tr className="text-[11px]">
                <th scope="col" className={`py-2.5 px-2.5 sm:px-3.5 font-body font-medium ${ui.textMuted} tracking-tight whitespace-nowrap`} data-design-text-token="label-sm">Staff Member</th>
                <th scope="col" className={`py-2.5 px-1.5 sm:px-3 font-body font-medium ${ui.textMuted} tracking-tight whitespace-nowrap`} data-design-text-token="label-sm">Role</th>
                <th scope="col" className={`py-2.5 px-2.5 sm:px-3.5 font-body font-medium ${ui.textMuted} tracking-tight text-right whitespace-nowrap`} data-design-text-token="label-sm">Phone</th>
              </tr>
            </thead>
            <tbody id="staff-roster-body" className={`divide-y ${ui.divider}`}>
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
                    className={`cursor-pointer transition-all duration-150 ease-state-change ${
                      selected
                        ? isLight
                          ? `bg-gradient-to-r from-[#8ECAE6]/35 via-[#8ECAE6]/20 to-[#8ECAE6]/5 shadow-[inset_3px_0_0_#219EBC] ${ui.textPrimary}`
                          : 'bg-gradient-to-r from-[#06B6D4]/20 via-[#06B6D4]/10 to-transparent shadow-[inset_3px_0_0_#06B6D4] text-slate-100'
                        : isLight
                          ? `hover:bg-[#8ECAE6]/12 ${ui.textBody} focus-visible:outline-none focus-visible:bg-[#8ECAE6]/15`
                          : 'hover:bg-white/[0.04] text-slate-200 focus-visible:outline-none focus-visible:bg-[#06B6D4]/10'
                    }`}
                  >
                    <td className={`py-2.5 px-2.5 sm:px-3.5 font-body text-[11px] sm:text-xs max-w-[115px] sm:max-w-none truncate whitespace-nowrap ${selected ? 'font-semibold' : 'font-medium'} ${ui.textPrimary}`} data-design-text-token="body-sm">
                      {acc.name}
                    </td>
                    <td className={`py-2.5 px-1.5 sm:px-3 font-body text-[11px] sm:text-xs max-w-[96px] sm:max-w-none truncate whitespace-nowrap ${selected ? (isLight ? 'text-[#023047] font-medium' : 'text-slate-100 font-medium') : ui.textBody}`} data-design-text-token="body-sm">{acc.role}</td>
                    <td className={`py-2.5 px-2.5 sm:px-3.5 font-mono text-[11px] sm:text-xs tabular-nums whitespace-nowrap text-right ${selected ? (isLight ? 'text-[#219EBC] font-semibold' : 'text-[#22D3EE] font-semibold') : ui.textBody}`} data-design-text-token="label-sm">{formatPhone(acc.phone)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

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

  const signInFeedback = (
    <p
      id="sign-in-feedback"
      role="status"
      aria-live="polite"
      className={`font-body text-sm text-rose-600 bg-rose-500/10 rounded-xl px-4 py-3 border border-rose-500/20 text-center ${error ? '' : 'hidden'}`}
    >
      <span>{error ?? ''}</span>
    </p>
  );

  // Login card content — shared between desktop side-by-side and mobile overlay
  const loginCardContent = (
    <article
      data-component-id="card-elevated"
      data-component-type="card"
      data-component-variant="elevated"
      className={`relative z-20 w-full max-w-md max-h-full ${ui.surface} p-5 sm:p-6 flex flex-col gap-3.5 overflow-hidden`}
    >
      {/* Header: centered brand title + accent bar + gateway status */}
      <header className={`flex flex-col items-center text-center gap-1.5 pb-4 border-b ${ui.border} shrink-0`}>
        <span
          className={`font-display font-extrabold text-[24px] tracking-[-0.035em] leading-none bg-clip-text text-transparent ${
            isLight
              ? 'bg-gradient-to-r from-[#023047] to-[#219EBC]'
              : 'bg-gradient-to-r from-[#67E8F9] via-[#22D3EE] to-[#06B6D4]'
          }`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {en.brand}
        </span>

        <h1
          className={`font-display text-base font-semibold ${ui.textPrimary} tracking-tight`}
          data-design-text-token="headline-lg"
        >
          Command Portal Sign In
        </h1>

        <span
          aria-hidden="true"
          className={`w-10 h-0.5 rounded-full my-0.5 ${
            isLight
              ? 'bg-gradient-to-r from-[#219EBC] to-[#8ECAE6]'
              : 'bg-gradient-to-r from-[#06B6D4] to-[#22D3EE]'
          }`}
        />

        <p
          className={`font-body text-xs ${ui.textMuted} text-pretty max-w-xs leading-relaxed`}
          data-design-text-token="body-sm"
        >
          Connected to Event Mesh Local Gateway • Authenticate to begin.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3 shrink-0">
        {/* COMPONENT: input-field-icon (Phone Number) */}
        <label data-component-id="input-field-icon" data-component-type="input-field" data-component-variant="with-icon" className="flex flex-col gap-1.5 w-full">
          <span className={`font-body text-xs sm:text-sm font-medium ${ui.textBody} tracking-tight`} data-design-text-token="label-lg">Phone Number</span>
          <div className="relative">
            <Phone
              className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${ui.textMuted} pointer-events-none transition-colors duration-150`}
              aria-hidden="true"
            />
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
              className={`w-full rounded-xl pl-10 pr-4 py-2.5 font-mono text-sm tabular-nums ${ui.input} focus:outline-none transition-all duration-150 ease-state-change`}
            />
          </div>
        </label>

        {/* COMPONENT: input-field-icon (4-Digit PIN) */}
        <label data-component-id="input-field-icon" data-component-type="input-field" data-component-variant="with-icon" className="flex flex-col gap-1.5 w-full">
          <span className={`font-body text-xs sm:text-sm font-medium ${ui.textBody} tracking-tight`} data-design-text-token="label-lg">4-Digit PIN</span>
          <div className="relative">
            <Lock
              className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${ui.textMuted} pointer-events-none transition-colors duration-150`}
              aria-hidden="true"
            />
            <input
              id="login-pin"
              type={pinVisible ? 'text' : 'password'}
              inputMode="numeric"
              maxLength={4}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className={`w-full rounded-xl pl-10 pr-11 py-2.5 font-mono text-sm tabular-nums ${ui.input} focus:outline-none transition-all duration-150 ease-state-change`}
            />

            {/* PIN visibility toggle */}
            <button
              type="button"
              aria-label={pinVisible ? 'Hide PIN' : 'Show PIN'}
              onClick={() => setPinVisible(!pinVisible)}
              className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center ${ui.textMuted} transition-all duration-150 ease-state-change ${
                isLight
                  ? 'hover:text-[#219EBC] hover:bg-[#8ECAE6]/20 focus-visible:ring-[#219EBC]'
                  : 'hover:text-[#22D3EE] hover:bg-white/[0.06] focus-visible:ring-[#06B6D4]'
              } focus-visible:outline-none focus-visible:ring-2`}
            >
              {pinVisible ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </label>

        {/* Primary CTA Button */}
        <button
          type="submit"
          disabled={submitting}
          className={`w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm tracking-tight transition-all duration-150 ease-state-change hover:scale-[1.01] active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${ui.btnPrimary} ${
            isLight ? 'kw-white focus-visible:ring-[#219EBC]' : 'focus-visible:ring-[#06B6D4]'
          }`}
        >
          <span>{submitting ? en.login.submitting : en.login.submit}</span>
          <ArrowRight className="w-4 h-4 transition-transform duration-150 ease-state-change hover:translate-x-1" aria-hidden="true" />
        </button>

        {signInFeedback}
      </form>

      {/* Divider: hairline with centered uppercase "OR" */}
      <div className="relative flex items-center gap-2 shrink-0">
        <span className={`flex-1 border-t ${ui.border}`}></span>
        <span className={`font-body text-[10px] font-medium ${ui.textMuted} tracking-wider uppercase`} data-design-text-token="label-sm">or</span>
        <span className={`flex-1 border-t ${ui.border}`}></span>
      </div>

      {/* Demo Staff Accounts button */}
      <div className="flex flex-col gap-2 min-h-0">
        <button
          id="toggle-staff-btn"
          data-component-id="button-with-icon"
          data-component-type="button"
          data-component-variant="with-icon"
          type="button"
          aria-expanded={staffOpen}
          aria-controls="demo-staff-panel"
          onClick={() => setStaffOpen((v) => !v)}
          className={`w-full shrink-0 inline-flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl border font-body text-sm font-medium tracking-tight transition-all duration-150 ease-state-change focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
            isLight
              ? 'border-[#023047]/15 bg-[#8ECAE6]/10 text-[#023047] hover:border-[#219EBC] hover:bg-[#8ECAE6]/20 focus-visible:ring-[#219EBC]'
              : 'border-white/10 bg-[#080C14]/70 text-slate-100 hover:border-[#06B6D4]/50 hover:bg-[#06B6D4]/10 focus-visible:ring-[#06B6D4]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <Users className={`w-4 h-4 ${isLight ? 'text-[#219EBC]' : 'text-[#06B6D4]'}`} aria-hidden="true" />
            <span data-design-text-token="label-lg">Demo Staff Accounts</span>
            <span
              className={`font-mono text-[10px] rounded px-1.5 py-0.5 ${
                isLight
                  ? 'text-[#023047] bg-[#FFB703]/25 border border-[#FFB703]/40'
                  : 'text-[#22D3EE] bg-[#06B6D4]/15 border border-[#06B6D4]/30'
              }`}
            >
              PIN: 1234
            </span>
          </span>
          <ChevronRight
            id="toggle-staff-chevron"
            className={`w-4 h-4 ${ui.textMuted} transition-transform duration-150 ease-state-change ${staffOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>
    </article>
  );

  return (
    <div className="relative h-dvh w-full bg-transparent flex flex-col overflow-hidden">
      {/* Top-right icon-only theme switcher */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
        title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
        className={`group fixed top-4 right-4 z-30 w-9 h-9 inline-flex items-center justify-center rounded-full border shadow-sm cursor-pointer transition-all duration-200 active:scale-95 ${
          isLight
            ? 'bg-[#FFFFFF] border-[#023047]/15 text-[#023047] hover:bg-[#8ECAE6]/20 hover:border-[#219EBC]'
            : 'bg-[#0F172A]/80 backdrop-blur-md border-white/10 text-slate-200 hover:bg-white/[0.08] hover:border-[#06B6D4]/40 hover:text-white'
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

      <main className="flex-1 min-h-0 flex items-center justify-center p-4 relative z-10">
        {/* ===== DESKTOP: Login card on left, Demo Accounts panel opens to the right ===== */}
        <div className="hidden md:flex w-full max-w-[940px] items-stretch justify-center gap-5">
          {/* Login Card */}
          <div className="relative z-20 w-[448px] shrink-0 transition-all duration-200">
            {loginCardContent}
          </div>

          {/* Right Panel — locked to exact same width & height as Login Card */}
          {staffOpen && (
            <div className="relative w-[448px] shrink-0 transition-all duration-200">
              <div className="absolute inset-0 flex flex-col">
                {staffPanelContent}
              </div>
            </div>
          )}
        </div>

        {/* ===== MOBILE: Panel overlays from right ===== */}
        <div className="md:hidden relative w-full max-w-md">
          {/* Login Card — stays centered */}
          <div className="relative z-20 w-full max-w-md max-h-full">
            {loginCardContent}
          </div>

          {/* Panel Overlay */}
          {staffOpen && (
            <>
              <div
                className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm"
                onClick={() => setStaffOpen(false)}
              />
              <div
                className="fixed inset-0 z-40 w-full h-full flex items-center justify-center p-3"
                onClick={() => setStaffOpen(false)}
              >
                <div
                  className="relative w-full max-w-md max-h-[82dvh] flex flex-col"
                  onClick={(e) => e.stopPropagation()}
                >
                  {staffPanelContent}
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
