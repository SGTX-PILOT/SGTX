"use client";

/**
 * CountUp — animates a number from `start` → `end` when scrolled into view.
 *
 * Lightweight, zero-dependency (plain React + IntersectionObserver + rAF).
 * Respects `prefers-reduced-motion` — renders the final value instantly.
 *
 * Used by KeyMetricsStrip on the cinematic landing page so metric numbers
 * feel alive (e.g. $24B, 212, 1,796, 0.144%).
 */

import { useEffect, useRef, useState, type CSSProperties } from "react";

export interface CountUpProps {
  /** Final numeric value (e.g. 24, 1796, 0.144). */
  end: number;
  /** Starting numeric value (default 0). */
  start?: number;
  /** Animation duration in milliseconds (default 1500). */
  duration?: number;
  /** Number of decimal places to render (default 0). Use 3 for "0.144". */
  decimals?: number;
  /** Prefix rendered before the number (e.g. "$" → "$24B"). */
  prefix?: string;
  /** Suffix rendered after the number (e.g. "B" → "$24B", "%" → "0.144%"). */
  suffix?: string;
  /** Thousands separator (e.g. "," → "1,796"). */
  separator?: string;
  /** Tailwind classes applied to the wrapping span. */
  className?: string;
  /** Inline style applied to the wrapping span (e.g. color). */
  style?: CSSProperties;
  /** "viewport" waits for scroll-into-view (default), "mount" fires immediately. */
  trigger?: "viewport" | "mount";
}

/** Ease-out cubic curve: starts fast, decelerates to rest. */
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

/**
 * Format a numeric value with the given decimals + thousands separator.
 * Mirrors `Number.prototype.toFixed` for the fractional part and applies
 * a regex-based thousands separator to the integer part.
 */
function formatNumber(
  value: number,
  decimals: number,
  separator: string | undefined
): string {
  const fixed = value.toFixed(decimals);
  if (!separator) return fixed;
  const [intPart, decPart] = fixed.split(".");
  const withSep = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
  return decPart ? `${withSep}.${decPart}` : withSep;
}

export function CountUp({
  end,
  start = 0,
  duration = 1500,
  decimals = 0,
  prefix = "",
  suffix = "",
  separator,
  className,
  style,
  trigger = "viewport",
}: CountUpProps) {
  const [display, setDisplay] = useState<number>(start);
  const ref = useRef<HTMLSpanElement>(null);
  // Tracks whether the animation has already started, so IO callbacks or
  // effect re-runs (e.g. parent re-render) cannot restart it.
  const startedRef = useRef(false);

  const format = (v: number): string =>
    `${prefix}${formatNumber(v, decimals, separator)}${suffix}`;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Guard: when end === start, there is nothing to animate. The display
    // state already equals the final value, so we just bail out.
    if (end === start) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const runAnimation = () => {
      if (startedRef.current) return;
      startedRef.current = true;

      // Respect prefers-reduced-motion: jump straight to the end value,
      // scheduled on a rAF tick so the state update stays async (avoids
      // synchronous setState in the effect body).
      if (prefersReducedMotion) {
        requestAnimationFrame(() => setDisplay(end));
        return;
      }

      const startTime = performance.now();
      const tick = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(elapsed / duration, 1);
        const eased = easeOutCubic(t);
        const current = start + (end - start) * eased;
        setDisplay(current);
        if (t < 1) {
          requestAnimationFrame(tick);
        } else {
          setDisplay(end);
        }
      };
      requestAnimationFrame(tick);

      // FAILSAFE (P0): if rAF is starved (e.g. the heavy r3f Canvas on the
      // landing page blocks the main thread), the tick loop may stall and the
      // number sticks at `start` (showing "$0B" instead of "$24B"). Force the
      // final value after duration + 1s so the metric is never permanently
      // wrong. setDisplay(end) is idempotent — harmless if the animation
      // already completed.
      setTimeout(() => setDisplay(end), duration + 1000);
    };

    if (trigger === "mount") {
      runAnimation();
      return;
    }

    // trigger === "viewport" — wait for the element to scroll into view.
    // Fallback: if IntersectionObserver isn't available (very old browsers),
    // just start the animation right away.
    if (typeof IntersectionObserver === "undefined") {
      runAnimation();
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            runAnimation();
            io.disconnect();
            break;
          }
        }
      },
      { threshold: 0.4 }
    );
    io.observe(el);

    // FAILSAFE (P0): if IntersectionObserver never reports intersection
    // (e.g. the element is below the fold in a static preview, or the IO
    // callback is delayed), start the animation after 4s anyway so the
    // metric shows its real value rather than staying at `start` (=0).
    // runAnimation() is guarded by startedRef, so this is a no-op if IO
    // already fired.
    const ioFallback = setTimeout(() => {
      runAnimation();
      io.disconnect();
    }, 4000);

    return () => {
      io.disconnect();
      clearTimeout(ioFallback);
    };
  }, [end, start, duration, trigger]);

  return (
    <span ref={ref} className={className} style={style}>
      {format(display)}
    </span>
  );
}

export default CountUp;
