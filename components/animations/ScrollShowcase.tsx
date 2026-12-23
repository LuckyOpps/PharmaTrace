"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Factory, ShieldCheck, Truck } from "lucide-react";

const PILLARS = [
  {
    title: "Immutable Issuance",
    body: "Verified batch records are anchored on Ethereum Sepolia at creation.",
    accent: "bg-indigo-500/15 text-indigo-300",
    icon: Factory,
  },
  {
    title: "Locked Custody Trail",
    body: "Every supply-chain handover advances forward and locks once Dispensed.",
    accent: "bg-sky-500/15 text-sky-300",
    icon: Truck,
  },
  {
    title: "Instant Clone Detection",
    body: "Any duplicate scan after dispensing permanently flags a counterfeit alert.",
    accent: "bg-emerald-500/15 text-emerald-300",
    icon: ShieldCheck,
  },
];

export function ScrollShowcase() {
  const ref = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const yShift = useTransform(scrollYProgress, [0, 1], [14, -10]);

  return (
    <section
      ref={ref}
      aria-label="How PharmaTrace works"
      className="glass-2026 rounded-3xl p-6 sm:p-7"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-indigo-300">How it works</p>
          <h3 className="mt-0.5 text-lg font-bold tracking-tight text-white">
            End-to-end verification in three steps
          </h3>
        </div>
        <p className="text-xs text-slate-400">Powered by Ethereum Sepolia</p>
      </div>

      <motion.div
        style={{ y: yShift }}
        className="grid grid-cols-1 gap-4 md:grid-cols-3"
      >
        {PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="glass-2026-inset rounded-2xl p-5">
              <span
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${item.accent}`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <h4 className="mt-4 text-sm font-semibold text-white">
                {item.title}
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                {item.body}
              </p>
            </div>
          );
        })}
      </motion.div>
    </section>
  );
}
