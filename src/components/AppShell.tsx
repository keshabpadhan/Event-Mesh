import React from 'react';
import styles from './AppShell.module.css';

interface AppShellProps {
  eventId: string;
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <>
      <a href="#main-workspace" className="skip-link">
        Skip to main workspace
      </a>
      <main id="main-workspace" tabIndex={-1} className={styles.main}>
        {children}
      </main>
    </>
  );
}
