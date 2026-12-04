import React from 'react';
import styles from './AmbientGradientBackground.module.css';

export function AmbientGradientBackground() {
  return (
    <div aria-hidden="true" className={`no-print ${styles.backdrop}`}>
      <div className={styles.orbLayer}>
        <div className={styles.orbPrimary} />
        <div className={styles.orbAccent} />
      </div>
      <div className={styles.scrim} />
    </div>
  );
}
