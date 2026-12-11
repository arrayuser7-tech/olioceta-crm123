import { useEffect, useRef, useState, type CSSProperties } from 'react';

/**
 * GPU-composited staggered card/section entrance helper matching the
 * signup-to-dashboard animation curve: cubic-bezier(0.22, 1, 0.36, 1).
 */
export function staggerStyle(delayMs: number, durationMs = 280): CSSProperties {
  return {
    animation: `dash-card-enter ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms both`,
  };
}

/**
 * Lighter GPU-composited entrance helper for table rows, list items, and calendar slots.
 * Caps stagger index so long lists never delay beyond ~300ms.
 */
export function rowStaggerStyle(
  index: number,
  baseDelayMs = 200,
  stepMs = 22,
  maxIndex = 12,
  durationMs = 220,
): CSSProperties {
  const clamped = Math.min(Math.max(0, index), maxIndex);
  return {
    animation: `tab-row-enter ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${baseDelayMs + clamped * stepMs}ms both`,
  };
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface AnimatedNumberProps {
  value: number;
  delay?: number;
  duration?: number;
  formatter?: (val: number) => string;
  className?: string;
}

/**
 * Smoothly animates a numeric readout from 0 to its current target value
 * on mount (and smoothly transitions between subsequent value updates).
 */
export function AnimatedNumber({
  value,
  delay = 80,
  duration = 460,
  formatter = (v: number) => Math.round(v).toLocaleString('en-US'),
  className = '',
}: AnimatedNumberProps) {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState<number>(() =>
    prefersReducedMotion() ? safeTarget : 0,
  );
  const currentValueRef = useRef<number>(prefersReducedMotion() ? safeTarget : 0);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    if (prefersReducedMotion()) {
      currentValueRef.current = safeTarget;
      const id = window.requestAnimationFrame(() => setDisplayValue(safeTarget));
      return () => window.cancelAnimationFrame(id);
    }

    const fromValue = hasMountedRef.current ? currentValueRef.current : 0;
    const effectiveDelay = hasMountedRef.current ? 0 : Math.max(0, delay);
    hasMountedRef.current = true;

    let rafId = 0;
    let startTimestamp: number | null = null;

    const tick = (now: number) => {
      if (startTimestamp === null) {
        startTimestamp = now + effectiveDelay;
      }

      if (now < startTimestamp) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const elapsed = now - startTimestamp;
      const progress = duration > 0 ? Math.min(1, elapsed / duration) : 1;
      // Ease-out cubic matching dashboard reveal feel
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = fromValue + (safeTarget - fromValue) * eased;

      currentValueRef.current = nextVal;
      setDisplayValue(nextVal);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentValueRef.current = safeTarget;
        setDisplayValue(safeTarget);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [safeTarget, delay, duration]);

  return (
    <span className={`tabular-nums ${className}`}>
      {formatter(displayValue)}
    </span>
  );
}
