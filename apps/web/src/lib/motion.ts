import { useEffect, useRef, useState } from 'react';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** Compteur animé (points) ; instantané si l'utilisateur préfère réduire les animations. */
export function useCountUp(target: number, durationMs = 700): number {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    from.current = target;
    if (start === target || prefersReducedMotion()) {
      setValue(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / durationMs);
      const eased = 1 - (1 - k) ** 3;
      setValue(Math.round(start + (target - start) * eased));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return value;
}

/** Retour haptique léger si le téléphone le permet (Android ; ignoré ailleurs). */
export function haptic(pattern: number | number[] = 10): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* sans effet */
  }
}

/** Étapes temporisées (révélation, cérémonie) : renvoie l'étape courante. */
export function useSteps(key: string | number, delaysMs: readonly number[]): number {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (prefersReducedMotion()) {
      setStep(delaysMs.length);
      return;
    }
    setStep(0);
    let acc = 0;
    const timers = delaysMs.map((d, i) => {
      acc += d;
      return setTimeout(() => setStep(i + 1), acc);
    });
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return step;
}
