import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ReactLenis, useLenis, type LenisRef } from 'lenis/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface SmoothScrollContextValue {
  reducedMotion: boolean;
  scrollTo: (target: string | number | HTMLElement, offset?: number) => void;
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  reducedMotion: false,
  scrollTo: () => {},
});

export function useSmoothScroll() {
  return useContext(SmoothScrollContext);
}

function ScrollTriggerLenisSync() {
  useLenis(() => {
    ScrollTrigger.update();
  });
  return null;
}

function shouldBypassLenis(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const narrow = window.innerWidth < 1024;
  return coarse || narrow;
}

/**
 * Unified ReactLenis + GSAP ScrollTrigger ticker loop.
 * - Bypassed on touch/coarse devices (<1024px or pointer: coarse) and on FieldAppPage for native momentum scroll.
 * - Disables inertial scroll & GSAP ticker sync when prefers-reduced-motion is active.
 */
export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  const lenisRef = useRef<LenisRef | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [bypassTouch, setBypassTouch] = useState<boolean>(() => shouldBypassLenis());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const reduceMql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarseMql = window.matchMedia('(pointer: coarse)');

    const syncFlags = () => {
      setReducedMotion(reduceMql.matches);
      setBypassTouch(shouldBypassLenis());
    };
    syncFlags();

    reduceMql.addEventListener('change', syncFlags);
    coarseMql.addEventListener('change', syncFlags);
    window.addEventListener('resize', syncFlags);
    return () => {
      reduceMql.removeEventListener('change', syncFlags);
      coarseMql.removeEventListener('change', syncFlags);
      window.removeEventListener('resize', syncFlags);
    };
  }, []);

  const disableLenis = reducedMotion || bypassTouch;

  useEffect(() => {
    if (disableLenis) return;

    const updateTicker = (time: number) => {
      lenisRef.current?.lenis?.raf(time * 1000);
    };

    gsap.ticker.add(updateTicker);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(updateTicker);
    };
  }, [disableLenis]);

  const scrollTo = useCallback(
    (target: string | number | HTMLElement, offset = -72) => {
      const lenisInstance = lenisRef.current?.lenis;
      if (lenisInstance && !disableLenis) {
        lenisInstance.scrollTo(target, { offset, duration: 1.05 });
        return;
      }
      if (typeof target === 'number') {
        window.scrollTo({ top: target, behavior: reducedMotion ? 'auto' : 'smooth' });
      } else if (typeof target === 'string') {
        const el = document.querySelector(target);
        if (el instanceof HTMLElement) {
          el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
        }
      } else {
        target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
      }
    },
    [disableLenis, reducedMotion]
  );

  if (disableLenis) {
    return (
      <SmoothScrollContext.Provider value={{ reducedMotion, scrollTo }}>
        {children}
      </SmoothScrollContext.Provider>
    );
  }

  return (
    <SmoothScrollContext.Provider value={{ reducedMotion, scrollTo }}>
      <ReactLenis
        ref={lenisRef}
        root
        options={{
          autoRaf: false,
          lerp: 0.085,
          smoothWheel: true,
          wheelMultiplier: 0.95,
          touchMultiplier: 1.4,
          prevent: (node) => Boolean(node.closest('[data-lenis-prevent]')),
        }}
      >
        <ScrollTriggerLenisSync />
        {children}
      </ReactLenis>
    </SmoothScrollContext.Provider>
  );
}
