import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Phone, KeyRound, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../lib/api';
import en from '../lib/i18n/en.json';
import { humanizeEnum } from '../lib/format';

interface DemoAccount {
  name: string;
  phone: string;
  role: string;
  zoneName: string | null;
}

export default function LoginPage() {
  const { user, landingRoute, login } = useAuth();
  const navigate = useNavigate();

  const [phone, setPhone] = useState('+919861000002');
  const [pin, setPin] = useState('1234');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [demoEventName, setDemoEventName] = useState<string>('');

  useEffect(() => {
    if (user && landingRoute && landingRoute !== '/login') {
      navigate(landingRoute, { replace: true });
    }
  }, [user, landingRoute, navigate]);

  useEffect(() => {
    apiRequest<{ eventName?: string; accounts: DemoAccount[] }>('/api/auth/demo-accounts')
      .then((res) => {
        setDemoAccounts(res.accounts || []);
        setDemoEventName(res.eventName || '');
      })
      .catch(() => undefined);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await login(phone.trim(), pin.trim());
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

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="bg-[#0F172A] text-white border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <span
            className="font-semibold text-base tracking-tight whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {en.brand}
          </span>
          <span className="text-xs text-slate-300 whitespace-nowrap">
            Integrated Event Operations &amp; Incident Response
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {en.login.title}
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            {en.login.subtitle}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label
                htmlFor="login-phone"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                {en.login.phoneLabel}
              </label>
              <div className="relative">
                <Phone
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={en.login.phonePlaceholder}
                  className="w-full h-11 pl-10 pr-3 rounded-md border border-slate-300 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-pin"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                {en.login.pinLabel}
              </label>
              <div className="relative">
                <KeyRound
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder={en.login.pinPlaceholder}
                  className="w-full h-11 pl-10 pr-3 rounded-md border border-slate-300 bg-white text-sm font-mono tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 px-4 bg-[#1D4ED8] hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{submitting ? en.login.submitting : en.login.submit}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                {en.login.demoRosterTitle}
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                {demoEventName ? `${demoEventName} — ` : ''}
                {en.login.demoRosterHint}
              </p>
            </div>
          </div>

          {demoAccounts.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">
              Loading seeded demo staff accounts...
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2 pr-3">Staff Member</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Zone</th>
                    <th className="py-2 text-right">Phone</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {demoAccounts.map((acc) => {
                    const selected = phone === acc.phone;
                    return (
                      <tr
                        key={acc.phone}
                        onClick={() => {
                          setPhone(acc.phone);
                          setPin('1234');
                          setError(null);
                        }}
                        className={`cursor-pointer transition-colors ${
                          selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 pr-3 font-medium text-slate-900">
                          {acc.name}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700">
                          {humanizeEnum(acc.role)}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">
                          {acc.zoneName ?? 'All Zones'}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-xs text-slate-600">
                          {acc.phone}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
