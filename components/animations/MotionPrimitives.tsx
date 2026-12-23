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

const SPATIAL_EASE = [0.22, 1, 0.36, 1] as const;

export const BLUR_VIEW_VARIANTS = {
  initial: {
    opacity: 0,
    y: 18,
    scale: 0.98,
    filter: "blur(6px)",
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: "blur(0px)",
    transition: {
      duration: 0.35,
      ease: SPATIAL_EASE,
    },
  },
  exit: {
    opacity: 0,
    y: -14,
    scale: 0.98,
    filter: "blur(6px)",
    transition: {
      duration: 0.24,
      ease: SPATIAL_EASE,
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
 * Zero-gravity floating window wrapper.
 * Gently drifts vertically with a micro-tilt on staggered durations (5.5s–8s),
 * and smoothly settles back to y: 0, rotate: 0 on hover so forms stay rock-solid.
 */
export function FloatingPane({
  children,
  delay = 0,
  amplitude = 6,
  duration = 6.8,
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
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(delay * 0.08, 0.35), duration: 0.42, ease: SPATIAL_EASE }}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      className={className}
    >
      <motion.div
        animate={
          hovered
            ? { y: 0, rotate: 0 }
            : {
                y: [0, -amplitude, 0],
                rotate: [-0.2, 0.2, -0.2],
              }
        }
        transition={
          hovered
            ? { type: "spring", stiffness: 260, damping: 24 }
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

export function StaggerCard({
  children,
  index = 0,
  className = "",
}: {
  children: ReactNode;
  index?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        delay: Math.min(index * 0.06, 0.3),
        ...SPRING_CARD,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedCounter({
  value,
  durationMs = 550,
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
