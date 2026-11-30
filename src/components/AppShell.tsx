import React from 'react';

interface AppShellProps {
  eventId: string;
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5">
      {children}
    </main>
  );
}
