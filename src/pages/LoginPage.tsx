import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Phone,
  Lock,
  Eye,
  EyeOff,
  Users,
  ChevronDown,
  ArrowRight,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../lib/api';
import en from '../lib/i18n/en.json';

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
  evt_bhubaneswar_2025: 'Cultural Fest 2025',
  evt_soa_iter_fest_2025: 'SOA ITER Fest',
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

  const signInFeedback = (
    <p
      id="sign-in-feedback"
      role="status"
      aria-live="polite"
      className={`font-body text-sm text-rose-300 bg-rose-500/10 rounded-xl px-4 py-3 border border-rose-500/30 text-center ${error ? '' : 'hidden'}`}
    >
      <span>{error ?? ''}</span>
    </p>
  );

  return (
    <div className="relative h-dvh w-full bg-transparent text-slate-100 flex flex-col overflow-hidden">
      <main className="flex-1 min-h-0 flex items-center justify-center p-4 relative z-10">
        {/* Centered Operations Sign In Card */}
        <article
          data-component-id="card-elevated"
          data-component-type="card"
          data-component-variant="elevated"
          className="relative z-20 w-full max-w-md max-h-full rounded-2xl bg-[#0F172A]/80 backdrop-blur-xl border border-white/10 shadow-2xl p-5 sm:p-6 flex flex-col gap-3.5 overflow-hidden"
        >
          {/* Header: status badge + title */}
          <header className="flex flex-col items-center text-center gap-1 shrink-0">
            {/* Live-operations indicator dot */}
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#06B6D4]/10 border border-[#06B6D4]/20">
              <span className="w-2 h-2 rounded-full bg-gradient-to-r from-[#06B6D4] to-[#22D3EE] shadow-[0_0_8px_#06B6D4] animate-pulse" aria-hidden="true"></span>
              <span className="text-[10px] font-medium text-[#06B6D4] tracking-wider uppercase">Live Operations</span>
            </div>

            <h1 className="font-display text-2xl font-bold text-slate-100 text-balance tracking-tight" data-design-text-token="headline-lg">
              {en.login.title}
            </h1>
            <p className="font-body text-xs sm:text-sm text-slate-400 text-pretty max-w-prose leading-snug" data-design-text-token="body-sm">
              {en.login.subtitle}
            </p>
          </header>

          {demoEvents.length > 1 && (
            <div
              role="tablist"
              aria-label="Select event"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#070B12]/80 border border-white/[0.08] shadow-[inset_0_1px_2px_rgba(0,0,0,0.6)] shrink-0"
            >
              {demoEvents.map((ev) => {
                const active = ev.id === selectedEventId;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSelectedEventId(ev.id);
                      setError(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 truncate cursor-pointer ${
                      active
                        ? 'bg-gradient-to-b from-[#06B6D4]/22 to-[#06B6D4]/[0.07] text-white ring-1 ring-[#06B6D4]/45 shadow-[0_2px_10px_rgba(6,182,212,0.18)]'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                    }`}
                  >
                    {SHORT_EVENT_NAMES[ev.id] ?? ev.name}
                  </button>
                );
              })}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3 shrink-0">
            {/* COMPONENT: input-field-icon (Phone Number) */}
            <label data-component-id="input-field-icon" data-component-type="input-field" data-component-variant="with-icon" className="flex flex-col gap-1.5 w-full">
              <span className="font-body text-xs sm:text-sm font-medium text-slate-200 tracking-tight" data-design-text-token="label-lg">Phone Number</span>
              <div className="relative">
                <Phone
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none transition-colors duration-150 focus-within:text-[#06B6D4]"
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
                  className="w-full rounded-xl pl-10 pr-4 py-2.5 font-mono text-sm tabular-nums text-slate-100 placeholder:text-slate-500 transition-all duration-150 ease-state-change focus:outline-none focus:border-[#06B6D4] focus:ring-1 focus:ring-[#06B6D4] focus:ring-offset-2 focus:ring-offset-[#0F172A] border border-[#273549] bg-[#080C14]"
                />
              </div>
            </label>

            {/* COMPONENT: input-field-icon (4-Digit PIN) */}
            <label data-component-id="input-field-icon" data-component-type="input-field" data-component-variant="with-icon" className="flex flex-col gap-1.5 w-full">
              <span className="font-body text-xs sm:text-sm font-medium text-slate-200 tracking-tight" data-design-text-token="label-lg">4-Digit PIN</span>
              <div className="relative">
                <Lock
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none transition-colors duration-150 focus-within:text-[#06B6D4]"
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
                  className="w-full rounded-xl pl-10 pr-11 py-2.5 font-mono text-sm tabular-nums text-slate-100 placeholder:text-slate-500 transition-all duration-150 ease-state-change focus:outline-none focus:border-[#06B6D4] focus:ring-1 focus:ring-[#06B6D4] focus:ring-offset-2 focus:ring-offset-[#0F172A] border border-[#273549] bg-[#080C14]"
                />

                {/* PIN visibility toggle */}
                <button
                  type="button"
                  aria-label={pinVisible ? 'Hide PIN' : 'Show PIN'}
                  onClick={() => setPinVisible(!pinVisible)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 transition-all duration-150 ease-state-change hover:text-[#06B6D4] hover:bg-[#111827]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F172A]"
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
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#06B6D4] to-[#22D3EE] text-[#0F172A] font-bold text-sm tracking-tight transition-all duration-150 ease-state-change hover:from-[#22D3EE] hover:to-[#06B6D4] hover:shadow-[0_0_20px_rgba(6,182,212,0.5)] hover:scale-[1.01] active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F172A] cursor-pointer"
            >
              <span>{submitting ? en.login.submitting : en.login.submit}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-150 ease-state-change hover:translate-x-1" aria-hidden="true" />
            </button>

            {signInFeedback}
          </form>

          {/* Divider: hairline with centered uppercase "OR" */}
          <div className="relative flex items-center gap-2 shrink-0">
            <span className="flex-1 border-t border-white/5"></span>
            <span className="font-body text-[10px] font-medium text-slate-500 tracking-wider uppercase" data-design-text-token="label-sm">or</span>
            <span className="flex-1 border-t border-white/5"></span>
          </div>

          {/* Collapsible Demo Staff Accounts Accordion */}
          <div className="flex flex-col gap-2 min-h-0">
            {/* COMPONENT: button-with-icon */}
            <button
              id="toggle-staff-btn"
              data-component-id="button-with-icon"
              data-component-type="button"
              data-component-variant="with-icon"
              type="button"
              aria-expanded={staffOpen}
              aria-controls="demo-staff-panel"
              onClick={() => setStaffOpen((v) => !v)}
              className="w-full shrink-0 inline-flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[#111827]/40 border border-white/10 text-slate-100 font-body text-sm font-medium tracking-tight transition-all duration-150 ease-state-change hover:border-[#06B6D4]/50 hover:bg-[#06B6D4]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F172A] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Users className="w-4 h-4 text-[#06B6D4]" aria-hidden="true" />
                <span data-design-text-token="label-lg">Demo Staff Accounts</span>
                <span className="font-mono text-[10px] text-[#06B6D4] bg-[#06B6D4]/10 rounded px-1.5 py-0.5">PIN: 1234</span>
              </span>
              <ChevronDown
                id="toggle-staff-chevron"
                className={`w-4 h-4 text-slate-400 transition-transform duration-150 ease-state-change ${staffOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>

            <div
              id="demo-staff-panel"
              className={`${staffOpen ? 'flex' : 'hidden'} flex-col min-h-0 rounded-xl bg-[#080C14] border border-white/10 overflow-hidden`}
            >
              <div className="px-4 py-2 border-b border-white/5 flex items-center justify-between gap-2 shrink-0">
                <span className="font-body text-xs text-slate-400 truncate" data-design-text-token="body-sm">{demoEventName || 'Event Mesh Operations'}</span>
                <span className="font-mono text-[10px] font-medium text-[#06B6D4] tabular-nums shrink-0">{demoAccounts.length} Active</span>
              </div>
              <div className="flex-1 min-h-0 max-h-44 overflow-y-auto">
                {/* COMPONENT: table-selectable */}
                <div data-component-id="table-selectable" data-component-type="table" data-component-variant="selectable" className="w-full">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-[#080C14] border-b border-white/5">
                      <tr className="text-slate-400">
                        <th scope="col" className="py-2 px-3 sm:px-4 font-body text-xs font-medium tracking-tight" data-design-text-token="label-sm">Staff Member</th>
                        <th scope="col" className="py-2 px-3 sm:px-4 font-body text-xs font-medium tracking-tight" data-design-text-token="label-sm">Role</th>
                        <th scope="col" className="py-2 px-3 sm:px-4 font-body text-xs font-medium tracking-tight text-right" data-design-text-token="label-sm">Phone</th>
                      </tr>
                    </thead>
                    <tbody id="staff-roster-body" className="divide-y divide-white/5">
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
                            }}
                            className={`cursor-pointer transition-all duration-150 ease-state-change ${selected ? 'bg-[#06B6D4]/10 border-l-2 border-[#06B6D4] text-slate-100' : 'hover:bg-[#111827]/40 text-slate-200 focus-visible:outline-none focus-visible:bg-[#06B6D4]/10 focus-visible:border-l-2 focus-visible:border-[#06B6D4]'}`}
                          >
                            <td className="py-2 px-3 sm:px-4 font-body text-xs sm:text-sm text-slate-100" data-design-text-token="body-sm">{acc.name}</td>
                            <td className="py-2 px-3 sm:px-4 font-body text-xs sm:text-sm text-slate-400" data-design-text-token="body-sm">{acc.role}</td>
                            <td className="py-2 px-3 sm:px-4 font-mono text-xs tabular-nums text-slate-400 text-right" data-design-text-token="label-sm">{formatPhone(acc.phone)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </article>
      </main>
    </div>
  );
}
