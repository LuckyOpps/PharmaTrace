"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Factory, ShieldCheck, Truck } from "lucide-react";

const PILLARS = [
  {
    step: "01",
    title: "Cryptographic Issuance",
    body: "Verified batch metadata anchored immutably on Ethereum Sepolia.",
    accent: "text-[#00E5FF] border-[#00E5FF]/25 bg-[#00E5FF]/[0.06]",
    icon: Factory,
  },
  {
    step: "02",
    title: "Locked Custody Handover",
    body: "Forward-only supply-chain hops sealed once marked Dispensed.",
    accent: "text-[#F59E0B] border-[#F59E0B]/25 bg-[#F59E0B]/[0.06]",
    icon: Truck,
  },
  {
    step: "03",
    title: "Instant Clone Detection",
    body: "Duplicate post-dispense scans permanently trigger Counterfeit Alerts.",
    accent: "text-[#10B981] border-[#10B981]/25 bg-[#10B981]/[0.06]",
    icon: ShieldCheck,
  },
];

/**
 * Scroll-scrubbed clinical protocol overview band at the bottom of the app.
 */
export function ScrollShowcase() {
  const ref = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const yShift = useTransform(scrollYProgress, [0, 1], [24, -18]);
  const lineScale = useTransform(scrollYProgress, [0.1, 0.7], [0, 1]);

  return (
    <section
      ref={ref}
      aria-label="PharmaTrace verification architecture"
      className="relative mt-8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-xl sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#00E5FF]">
          Protocol Architecture
        </p>
        <p className="font-mono text-[11px] text-slate-400">
          Solidity 0.8.20 · Ethereum Sepolia
        </p>
      </div>

      {/* Continuous scroll-scrubbed connector line */}
      <div className="mb-5 hidden h-px w-full overflow-hidden bg-white/10 md:block">
        <motion.div
          style={{ scaleX: lineScale, transformOrigin: "0% 50%" }}
          className="h-full w-full bg-gradient-to-r from-[#00E5FF] via-[#F59E0B] to-[#10B981]"
        />
      </div>

      <motion.div
        style={{ y: yShift }}
        className="grid grid-cols-1 gap-3 md:grid-cols-3"
      >
        {PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.step}
              className="rounded-xl border border-white/10 bg-[#050810]/60 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${item.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {item.step}
                </span>
              </div>
              <h4 className="mt-3 text-sm font-bold text-slate-100">
                {item.title}
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {item.body}
              </p>
            </div>
          );
        })}
      </motion.div>
    </section>
  );
}
