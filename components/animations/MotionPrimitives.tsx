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
  stiffness: 340,
  damping: 30,
};

export const SPRING_ACCORDION = {
  type: "spring" as const,
  stiffness: 380,
  damping: 32,
};

const EASE_2026 = [0.22, 1, 0.36, 1] as const;

export const BLUR_VIEW_VARIANTS = {
  initial: {
    opacity: 0,
    y: 16,
    scale: 0.985,
    filter: "blur(6px)",
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: "blur(0px)",
    transition: {
      duration: 0.34,
      ease: EASE_2026,
    },
  },
  exit: {
    opacity: 0,
    y: -12,
    scale: 0.985,
    filter: "blur(6px)",
    transition: {
      duration: 0.22,
      ease: EASE_2026,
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
 * Subtle zero-gravity floating wrapper that settles cleanly on hover.
 */
export function FloatingPane({
  children,
  delay = 0,
  amplitude = 4,
  duration = 7.2,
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
      transition={{ delay: Math.min(delay * 0.08, 0.28), duration: 0.36, ease: EASE_2026 }}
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
  durationMs = 520,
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
