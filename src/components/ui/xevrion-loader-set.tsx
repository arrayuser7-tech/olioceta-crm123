"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

// Every loop is plain CSS on transform, opacity or clip-path, so it keeps
// moving even while the main thread is busy loading whatever the user is
// waiting for. Each loader also knows how to finish: pass `done` and it
// resolves in its own way instead of just vanishing.
const CSS = `
.loader-spin {
  /* Linear because a spinner has no start or end; any easing would read as
     a stutter once per turn. 700ms a turn is deliberately fast: a quicker
     spinner makes the same wait feel shorter. */
  animation: loader-spin 700ms linear infinite;
}
@keyframes loader-spin { to { rotate: 360deg; } }

/* Leapfrog: the back dot hops over the other two while they shuffle along
   underneath it. One 1.5s cycle is three moves; each dot runs the same loop a
   third of a cycle apart, so there is always exactly one dot in the air. The
   x and y halves live on separate elements, so the hop is a real arc rather
   than a diagonal. */
.loader-hop-x { animation: loader-hop-x 1.5s infinite; }
.loader-hop-y { animation: loader-hop-y 1.5s infinite; }
@keyframes loader-hop-x {
  0% { translate: 0 0; animation-timing-function: cubic-bezier(0.77, 0, 0.175, 1); }
  20%, 33.3% { translate: 14px 0; animation-timing-function: cubic-bezier(0.77, 0, 0.175, 1); }
  53.3%, 66.7% { translate: 28px 0; animation-timing-function: cubic-bezier(0.77, 0, 0.175, 1); }
  86.7%, 100% { translate: 0 0; }
}
@keyframes loader-hop-y {
  0%, 66.7% { translate: 0 0; animation-timing-function: cubic-bezier(0.23, 1, 0.32, 1); }
  76.7% { translate: 0 -9px; animation-timing-function: cubic-bezier(0.55, 0, 1, 0.45); }
  86.7%, 100% { translate: 0 0; }
}

/* Inchworm: the head reaches ahead while the tail holds, then the tail
   catches up and the pair slips off the far end. Clipping a full-width bar
   lets the segment stretch without scaling its round ends. */
.loader-worm { animation: loader-worm 1.4s infinite; }
@keyframes loader-worm {
  0% { clip-path: inset(0 100% 0 0 round 999px); animation-timing-function: cubic-bezier(0.23, 1, 0.32, 1); }
  45% { clip-path: inset(0 30% 0 0 round 999px); animation-timing-function: cubic-bezier(0.77, 0, 0.175, 1); }
  100% { clip-path: inset(0 0 0 100% round 999px); }
}

.loader-bone { position: relative; overflow: hidden; }
.loader-bone::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, color-mix(in oklab, var(--foreground) 8%, transparent), transparent);
  translate: -100% 0;
  /* Slow and eased, since a skeleton stands in for content and should sit
     quietly behind it. The sweep ends at 70% and rests for the remaining
     30%, so it reads as a gentle pass rather than a constant blur. */
  animation: loader-shimmer 1.6s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}
@keyframes loader-shimmer { 70%, 100% { translate: 100% 0; } }

/* Reduced motion: nothing travels or turns, but everything still pulses in
   opacity so the tile never looks finished or frozen. */
@keyframes loader-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}
@media (prefers-reduced-motion: reduce) {
  .loader-spin { animation: loader-pulse 1.6s ease-in-out infinite; }
  .loader-hop-y { animation: none; }
  .loader-hop-x { animation: loader-pulse 1.6s ease-in-out infinite; }
  .loader-worm { animation: loader-pulse 1.6s ease-in-out infinite; clip-path: none; }
  .loader-bone::after { display: none; }
  .loader-bone { animation: loader-pulse 1.6s ease-in-out infinite; }
}
`;

const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
// A finish is the payoff of the wait, so it gets a little longer than a
// press: long enough to see the shape change, still under 300ms.
const FINISH_MS = 260;

function Styles() {
  return (
    <style href="loader-set" precedence="default">
      {CSS}
    </style>
  );
}

type LoaderProps = {
  label?: string;
  /** Replaces `label` once `done` turns true. */
  doneLabel?: string;
  /** Plays the loader's own finish instead of looping. */
  done?: boolean;
  className?: string;
};

type SpinnerProps = LoaderProps & {
  sizeClassName?: string;
};

type SkeletonLinesProps = LoaderProps & {
  lines?: number;
  widths?: string[];
};

function Status({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" aria-label={label} className={className}>
      <Styles />
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

// Freezes each element at the frame its CSS loop has reached, then carries it
// from there to `to`. Cancelling the loop outright would snap it back to its
// resting position first.
function settleFrom(
  elements: (HTMLElement | null)[],
  property: "translate" | "clipPath",
  to: string,
) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const running: Animation[] = [];
  for (const el of elements) {
    if (!el) continue;
    const style = getComputedStyle(el);
    const from = property === "translate" ? style.translate : style.clipPath;
    el.style.animation = "none";
    running.push(
      el.animate([{ [property]: from }, { [property]: to }], {
        duration: reduce ? 0 : FINISH_MS,
        easing: EASE_OUT,
        fill: "forwards",
      }),
    );
  }
  return () => {
    for (const a of running) a.cancel();
    for (const el of elements) if (el) el.style.animation = "";
  };
}

/** The arc closes into a full ring, then a check draws itself inside it. */
export function Spinner({
  label = "Loading",
  doneLabel = "Loaded",
  done = false,
  className,
  sizeClassName = "size-7",
}: SpinnerProps) {
  return (
    <Status
      label={done ? doneLabel : label}
      className={cn("grid text-foreground", className)}
    >
      <svg
        viewBox="0 0 24 24"
        className={cn(
          "loader-spin col-start-1 row-start-1",
          sizeClassName,
          // A full ring looks the same at any angle, so the turn can stop
          // the moment it starts closing.
          done && "[animation-play-state:paused]",
        )}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        aria-hidden
      >
        <circle cx="12" cy="12" r="9" className="opacity-15" />
        {/* A quarter of the 56.5px circumference, rounded at both ends,
            growing to the whole of it. */}
        <circle
          cx="12"
          cy="12"
          r="9"
          strokeLinecap="round"
          strokeDasharray={done ? "56.5 56.5" : "14 56.5"}
          className="transition-[stroke-dasharray] duration-[260ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
        />
      </svg>
      <svg
        viewBox="0 0 24 24"
        className={cn("col-start-1 row-start-1 text-current", sizeClassName)}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {/* Starts drawing as the ring finishes closing, so the two read as
            one gesture rather than two events. */}
        <path
          d="m8.25 12.25 2.5 2.5 5-5.5"
          pathLength={1}
          strokeDasharray="1 1"
          strokeDashoffset={done ? 0 : 1}
          className={cn(
            "transition-[stroke-dashoffset] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
            done ? "delay-150 duration-[240ms]" : "duration-100",
          )}
        />
      </svg>
    </Status>
  );
}

/** Three dots playing leapfrog; finishing pulls them into one full stop. */
export function PulseDots({
  label = "Loading",
  doneLabel = "Loaded",
  done = false,
  className,
}: LoaderProps) {
  const xRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const yRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useLayoutEffect(() => {
    if (!done) return;
    const cancelX = settleFrom(xRefs.current, "translate", "14px 0");
    const cancelY = settleFrom(yRefs.current, "translate", "0 0");
    return () => {
      cancelX();
      cancelY();
    };
  }, [done]);

  return (
    <Status
      label={done ? doneLabel : label}
      className={cn("relative h-4 w-[35px] text-foreground", className)}
    >
      {[0, 1, 2].map(i => (
        <span
          key={i}
          ref={el => {
            xRefs.current[i] = el;
          }}
          style={{ animationDelay: `${-i * 0.5}s` }}
          className="loader-hop-x absolute bottom-0.5 left-0 block size-[7px]"
          aria-hidden
        >
          <span
            ref={el => {
              yRefs.current[i] = el;
            }}
            style={{ animationDelay: `${-i * 0.5}s` }}
            className={cn(
              "loader-hop-y block size-full rounded-full bg-current transition-transform duration-[260ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
              done && i === 1 && "scale-115",
            )}
          />
        </span>
      ))}
    </Status>
  );
}

/** An inchworm traveling across a soft track; finishing fills the track cleanly. */
export function IndeterminateBar({
  label = "Loading",
  doneLabel = "Loaded",
  done = false,
  className,
}: LoaderProps) {
  const barRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    if (!done) return;
    return settleFrom([barRef.current], "clipPath", "inset(0 0% 0 0 round 999px)");
  }, [done]);

  return (
    <Status
      label={done ? doneLabel : label}
      className={cn(
        "relative h-1.5 w-full max-w-[168px] overflow-hidden rounded-full bg-foreground/10 text-foreground",
        className,
      )}
    >
      <span
        ref={barRef}
        className="loader-worm absolute inset-0 rounded-full bg-current"
        aria-hidden
      />
    </Status>
  );
}

/** Quietly shimmering skeleton bars; finishing settles the surface cleanly. */
export function SkeletonLines({
  label = "Loading content",
  doneLabel = "Content loaded",
  done = false,
  lines = 3,
  widths = ["w-3/4", "w-full", "w-2/3"],
  className,
}: SkeletonLinesProps) {
  return (
    <Status
      label={done ? doneLabel : label}
      className={cn("w-full space-y-2.5", className)}
    >
      {Array.from({ length: lines }).map((_, idx) => {
        const widthClass = widths[idx % widths.length] || "w-full";
        return (
          <div
            key={idx}
            className={cn(
              "h-2.5 rounded-full bg-muted transition-opacity duration-[260ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
              widthClass,
              !done && "loader-bone",
              done && "opacity-45",
            )}
            aria-hidden
          />
        );
      })}
    </Status>
  );
}

/** Four-tile showcase displaying Spinner, PulseDots, IndeterminateBar, and SkeletonLines. */
export function LoaderSet({ className }: { className?: string }) {
  const [done, setDone] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => {
      setDone(prev => !prev);
    }, 3200);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className={cn("@container w-full space-y-3", className)}>
      <div className="grid grid-cols-1 gap-3 @md:grid-cols-4">
        <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-border/60 bg-white p-4">
          <Spinner done={done} />
          <span className="text-[11px] font-medium text-muted-foreground">Spinner</span>
        </div>
        <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-border/60 bg-white p-4">
          <PulseDots done={done} />
          <span className="text-[11px] font-medium text-muted-foreground">Pulse Dots</span>
        </div>
        <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-border/60 bg-white p-4">
          <IndeterminateBar done={done} />
          <span className="text-[11px] font-medium text-muted-foreground">Indeterminate Bar</span>
        </div>
        <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-border/60 bg-white p-4">
          <SkeletonLines done={done} />
          <span className="text-[11px] font-medium text-muted-foreground">Skeleton Lines</span>
        </div>
      </div>
    </div>
  );
}

export default LoaderSet;
