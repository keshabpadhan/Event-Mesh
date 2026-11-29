import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import en from '../lib/i18n/en.json';
import { humanizeEnum } from '../lib/format';

interface AppShellProps {
  eventId: string;
  children: React.ReactNode;
}

export function AppShell({ eventId, children }: AppShellProps) {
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

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-slate-100 print:bg-white print:text-slate-900">
      <header className="no-print sticky top-0 z-30 bg-[#0F172A]/80 backdrop-blur-md text-slate-100 border-b border-[#1E293B]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <Link
            to={navLinks[0]?.to ?? '/login'}
            className="font-bold text-base tracking-tight text-[#00E5FF] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {en.brand}
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {navLinks.map((item) => {
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#00E5FF] text-[#00E5FF]'
                      : 'border-transparent text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-4 shrink-0">
            {user && (
              <span className="hidden lg:inline text-xs text-slate-300 whitespace-nowrap">
                {user.name}
                {role ? ` · ${humanizeEnum(role)}` : ''}
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-900/90 hover:bg-slate-800 hover:text-white border border-[#1E293B] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span>{en.nav.logout}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5">
        {children}
      </main>
    </div>
  );
}
