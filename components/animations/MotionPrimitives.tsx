"use client";

import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";

export const SPRING_NAV = {
  type: "spring" as const,
  stiffness: 400,
  damping: 34,
};

export const SPRING_CARD = {
  type: "spring" as const,
  stiffness: 320,
  damping: 28,
};

export const SPRING_ACCORDION = {
  type: "spring" as const,
  stiffness: 380,
  damping: 32,
};

const HUD_EASE = [0.22, 1, 0.36, 1] as const;

export const BLUR_VIEW_VARIANTS = {
  initial: {
    opacity: 0,
    y: 12,
    filter: "blur(5px)",
  },
  animate: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: {
      duration: 0.32,
      ease: HUD_EASE,
    },
  },
  exit: {
    opacity: 0,
    y: -10,
    filter: "blur(5px)",
    transition: {
      duration: 0.2,
      ease: HUD_EASE,
    },
  },
};

export function ViewTransition({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={BLUR_VIEW_VARIANTS}
      initial="initial"
      animate="animate"
      exit="exit"
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Brushed gunmetal-slate 2Advanced v3 section chrome bar.
 */
export function OsTitleBar({
  title,
  meta,
  accent = "ice",
}: {
  title: string;
  meta?: string;
  accent?: "ice" | "emerald" | "amber" | "crimson";
}) {
  const pipColor: Record<typeof accent, string> = {
    ice: "bg-[#7DD3FC]",
    emerald: "bg-[#34D399]",
    amber: "bg-[#FBBF24]",
    crimson: "bg-[#F87171]",
  };

  return (
    <div className="hud-chrome-bar flex items-center justify-between gap-2 px-3 py-1.5">
      <div className="flex min-w-0 items-center gap-2">
        <span className={`h-2 w-2 shrink-0 ${pipColor[accent]}`} aria-hidden="true" />
        <span className="font-hud truncate text-[12px] font-semibold uppercase tracking-[0.14em] text-[#F8FAFC]">
          {title}
        </span>
      </div>
      {meta ? (
        <span className="shrink-0 font-mono text-[10px] font-medium uppercase tracking-wider text-slate-200/80">
          {meta}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Zero-gravity floating pane wrapper.
 * Slow vertical drift (y: [0, -amplitude, 0]) settling smoothly to y: 0 on hover.
 */
export function FloatingPane({
  children,
  delay = 0,
  amplitude = 5,
  duration = 7,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  amplitude?: number;
  duration?: number;
  className?: string;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(delay * 0.08, 0.3), duration: 0.35, ease: HUD_EASE }}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      className={className}
    >
      <motion.div
        animate={hovered ? { y: 0 } : { y: [0, -amplitude, 0] }}
        transition={
          hovered
            ? { type: "spring", stiffness: 280, damping: 24 }
            : {
                duration,
                delay,
                repeat: Infinity,
                ease: "easeInOut",
              }
        }
        className="h-full will-change-transform"
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

export function AnimatedCounter({
  value,
  durationMs = 500,
  className = "",
}: {
  value: number;
  durationMs?: number;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    let rafId = 0;
    const startValue = display;
    const delta = value - startValue;
    if (delta === 0) return;

    const startTime = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(startValue + delta * eased));
      if (progress < 1) rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
    // Intentionally animate from previous rendered display value toward new value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, durationMs]);

  return <span className={className}>{display}</span>;
}
