"use client";

import Image from "next/image";
import { motion, useScroll, useSpring, useTransform } from "framer-motion";

/**
 * Full-bleed scroll-linked parallax editorial background image
 * + subtle off-white readability scrim + multi-color top scroll progress bar.
 */
export function ScrollBackdrop() {
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 190,
    damping: 32,
    restDelta: 0.001,
  });

  // Scroll-linked parallax drift (y: 0% -> -8%, scale: 1.05 -> 1.12)
  const bgY = useTransform(smoothProgress, [0, 1], ["0%", "-8%"]);
  const bgScale = useTransform(smoothProgress, [0, 1], [1.05, 1.12]);

  return (
    <>
      {/* Thin multi-color top scroll-progress bar */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress, transformOrigin: "0% 50%" }}
        className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] bg-gradient-to-r from-[#4f46e5] via-[#f97316] via-[#10b981] to-[#f43f5e]"
      />

      {/* Full-bleed parallax background image */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-20 overflow-hidden bg-[#fafaf9]"
      >
        <motion.div
          style={{ y: bgY, scale: bgScale }}
          className="relative h-[112%] w-full will-change-transform"
        >
          <Image
            src="/images/pharmatrace-bg.jpg"
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
        </motion.div>
      </div>

      {/* Subtle translucent off-white overlay keeping typography razor-sharp */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[#fafaf9]/70 backdrop-blur-[2px]"
      />
    </>
  );
}
