import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Diamond,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import styles from './MotionPrimitives.module.css';

export const KINETIC_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 30,
  mass: 0.8,
};

export const TACTILE_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 28,
};

export const SMOOTH_EASE = [0.22, 1, 0.36, 1] as const;

export const SHAKE_ANIMATION = {
  x: [0, -6, 6, -4, 4, 0],
  transition: { duration: 0.24, ease: SMOOTH_EASE },
};

interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  strength?: number;
  className?: string;
}

function useFineHoverPointer(): boolean {
  const [fineHover, setFineHover] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(hover: hover) and (pointer: fine)');
    const onChange = () => setFineHover(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return fineHover;
}

export function MagneticButton({
  children,
  strength = 0.2,
  className = '',
  disabled,
  onMouseMove,
  onMouseLeave,
  ...rest
}: MagneticButtonProps) {
  const shouldReduceMotion = useReducedMotion();
  const fineHover = useFineHoverPointer();
  const ref = useRef<HTMLButtonElement | null>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 320, damping: 22, mass: 0.5 });
  const y = useSpring(rawY, { stiffness: 320, damping: 22, mass: 0.5 });

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      onMouseMove?.(e);
      if (shouldReduceMotion || !fineHover || disabled || !ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      rawX.set((e.clientX - (rect.left + rect.width / 2)) * strength);
      rawY.set((e.clientY - (rect.top + rect.height / 2)) * strength);
    },
    [disabled, fineHover, onMouseMove, rawX, rawY, shouldReduceMotion, strength]
  );

  const handleMouseLeave = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      onMouseLeave?.(e);
      rawX.set(0);
      rawY.set(0);
    },
    [onMouseLeave, rawX, rawY]
  );

  return (
    <motion.button
      ref={ref}
      style={shouldReduceMotion || !fineHover ? undefined : { x, y }}
      whileTap={shouldReduceMotion || disabled ? undefined : { scale: 0.97 }}
      transition={{ duration: 0.12 }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      disabled={disabled}
      className={className}
      {...(rest as any)}
    >
      {children}
    </motion.button>
  );
}

interface KineticTextProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  className?: string;
  delay?: number;
  stagger?: number;
  inView?: boolean;
}

export function KineticText({
  text,
  as = 'h1',
  className = '',
  delay = 0,
  stagger = 0.045,
  inView = false,
}: KineticTextProps) {
  const shouldReduceMotion = useReducedMotion();
  const words = text.split(' ');
  const Tag = as;

  if (shouldReduceMotion) {
    return <Tag className={className}>{text}</Tag>;
  }

  return (
    <Tag className={className} aria-label={text}>
      {words.map((word, idx) => (
        <span key={`${word}-${idx}`} className={styles.kineticWrapper} aria-hidden="true">
          <motion.span
            className={styles.kineticWord}
            initial={{ y: '108%', opacity: 0 }}
            {...(inView
              ? {
                  whileInView: { y: '0%', opacity: 1 },
                  viewport: { once: true, amount: 0.35 },
                }
              : {
                  animate: { y: '0%', opacity: 1 },
                })}
            transition={{
              duration: 0.65,
              delay: delay + idx * stagger,
              ease: SMOOTH_EASE,
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

export type SpotlightAccent = 'default' | 'teal' | 'violet' | 'coral' | 'pink' | 'rose';

const ACCENT_CLASS_MAP: Record<SpotlightAccent, string> = {
  default: styles.accentDefault,
  teal: styles.accentTeal,
  violet: styles.accentViolet,
  coral: styles.accentCoral,
  pink: styles.accentPink,
  rose: styles.accentRose,
};

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  accent?: SpotlightAccent;
  glowColor?: string;
  interactive?: boolean;
  specular?: boolean;
}

/**
 * Dual-theme SpotlightCard tracking pointer coordinates via --mouse-x / --mouse-y CSS vars
 * with a 1px --gradient-hairline edge mask and zero React re-renders per pixel move.
 */
export function SpotlightCard({
  children,
  className = '',
  accent = 'default',
  glowColor,
  interactive = true,
  specular = true,
  onMouseMove,
  style,
  ...rest
}: SpotlightCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const fineHover = useFineHoverPointer();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      onMouseMove?.(e);
      if (!interactive || !fineHover || shouldReduceMotion || !cardRef.current) return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        if (!cardRef.current) return;
        const rect = cardRef.current.getBoundingClientRect();
        cardRef.current.style.setProperty('--mouse-x', `${clientX - rect.left}px`);
        cardRef.current.style.setProperty('--mouse-y', `${clientY - rect.top}px`);
      });
    },
    [fineHover, interactive, onMouseMove, shouldReduceMotion]
  );

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className={`${styles.spotlightCard} ${ACCENT_CLASS_MAP[accent]} ${
        interactive ? styles.spotlightCardInteractive : ''
      } ${className}`}
      style={{
        ...style,
        ...(glowColor ? ({ '--card-glow': glowColor } as React.CSSProperties) : {}),
      }}
      {...rest}
    >
      {specular && <span aria-hidden="true" className={styles.specularLine} />}
      {interactive && fineHover && <span aria-hidden="true" className={styles.edgeMask} />}
      {interactive && fineHover && !shouldReduceMotion && (
        <span aria-hidden="true" className={styles.radialGlow} />
      )}
      <div className={styles.spotlightContent}>{children}</div>
    </div>
  );
}

/** Backward-compatible alias so existing BentoCard callers automatically use SpotlightCard. */
export const BentoCard = SpotlightCard;

export function AnimatedNumber({
  value,
  className = '',
}: {
  value: string | number;
  className?: string;
}) {
  const shouldReduceMotion = useReducedMotion();
  const key = String(value);

  if (shouldReduceMotion) {
    return <span className={`${styles.animatedNum} ${className}`}>{value}</span>;
  }

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={key}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.16, ease: SMOOTH_EASE }}
        className={`${styles.animatedNum} ${className}`}
      >
        {value}
      </motion.span>
    </AnimatePresence>
  );
}

export type ActionMorphState = 'idle' | 'loading' | 'success' | 'error';

interface MorphingActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  state: ActionMorphState;
  idleLabel: string;
  loadingLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  idleIcon?: React.ReactNode;
  className?: string;
}

export function MorphingActionButton({
  state,
  idleLabel,
  loadingLabel = 'Syncing...',
  successLabel = 'Synced',
  errorLabel = 'Retry',
  idleIcon,
  className = '',
  disabled,
  ...rest
}: MorphingActionButtonProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.button
      layout={!shouldReduceMotion}
      animate={!shouldReduceMotion && state === 'error' ? SHAKE_ANIMATION : undefined}
      whileTap={shouldReduceMotion || disabled || state === 'loading' ? undefined : { scale: 0.97 }}
      disabled={disabled || state === 'loading'}
      className={`${styles.morphBtn} ${className}`}
      {...(rest as any)}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {state === 'loading' && (
          <motion.span
            key="loading"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: SMOOTH_EASE }}
            className={styles.morphContent}
          >
            <Loader2 size={14} className={styles.spin} aria-hidden="true" />
            <span>{loadingLabel}</span>
          </motion.span>
        )}

        {state === 'success' && (
          <motion.span
            key="success"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
            transition={KINETIC_SPRING}
            className={styles.morphContent}
          >
            <Check size={14} aria-hidden="true" />
            <span>{successLabel}</span>
          </motion.span>
        )}

        {state === 'error' && (
          <motion.span
            key="error"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: -6 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className={styles.morphContent}
          >
            <span>{errorLabel}</span>
          </motion.span>
        )}

        {state === 'idle' && (
          <motion.span
            key="idle"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: SMOOTH_EASE }}
            className={styles.morphContent}
          >
            {idleIcon}
            <span>{idleLabel}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

export type BadgeLevel =
  | 'SEV1'
  | 'SEV2'
  | 'SEV3'
  | 'CRITICAL'
  | 'WARN'
  | 'NORMAL'
  | 'STALE'
  | 'BREACH'
  | 'INFO';

export function SeverityBadge({
  level,
  label,
  className = '',
}: {
  level: BadgeLevel;
  label?: string;
  className?: string;
}) {
  const display = label ?? level;

  switch (level) {
    case 'SEV1':
    case 'CRITICAL':
      return (
        <span className={`${styles.sevBadge} ${styles.sev1} ${className}`}>
          <AlertOctagon size={12} aria-hidden="true" />
          <span>{display}</span>
        </span>
      );
    case 'BREACH':
      return (
        <span className={`${styles.sevBadge} ${styles.sevBreach} ${className}`}>
          <ShieldAlert size={12} aria-hidden="true" />
          <span>{display}</span>
        </span>
      );
    case 'SEV2':
    case 'WARN':
      return (
        <span className={`${styles.sevBadge} ${styles.sevHigh} ${className}`}>
          <AlertTriangle size={12} aria-hidden="true" />
          <span>{display}</span>
        </span>
      );
    case 'SEV3':
      return (
        <span className={`${styles.sevBadge} ${styles.sevMedium} ${className}`}>
          <Diamond size={12} aria-hidden="true" />
          <span>{display}</span>
        </span>
      );
    case 'NORMAL':
      return (
        <span className={`${styles.sevBadge} ${styles.sevOk} ${className}`}>
          <CheckCircle2 size={12} aria-hidden="true" />
          <span>{display}</span>
        </span>
      );
    case 'STALE':
      return (
        <span className={`${styles.sevBadge} ${styles.sevStale} ${className}`}>
          <Clock size={12} aria-hidden="true" />
          <span>{display}</span>
        </span>
      );
    default:
      return (
        <span className={`${styles.sevBadge} ${styles.sevLow} ${className}`}>
          <Circle size={10} aria-hidden="true" />
          <span>{display}</span>
        </span>
      );
  }
}
