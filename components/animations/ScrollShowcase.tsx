"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Factory, ShieldCheck, Truck } from "lucide-react";

const PILLARS = [
  {
    index: "01",
    title: "Immutable Issuance",
    body: "Verified batch records are anchored on Ethereum Sepolia at creation with full expiry metadata.",
    icon: Factory,
  },
  {
    index: "02",
    title: "Locked Custody Trail",
    body: "Every supply-chain handover advances forward and locks permanently once Dispensed.",
    icon: Truck,
  },
  {
    index: "03",
    title: "Instant Clone Detection",
    body: "Any duplicate scan after dispensing permanently flags a counterfeit alert on-chain.",
    icon: ShieldCheck,
  },
];

export function ScrollShowcase() {
  const ref = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const yShift = useTransform(scrollYProgress, [0, 1], [12, -8]);

  return (
    <section
      ref={ref}
      aria-label="How PharmaTrace works"
      className="card-editorial rounded-[4px] p-6 sm:p-8"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3E6AE1]">
            How it works
          </p>
          <h3 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
            End-to-end verification in three steps
          </h3>
        </div>
        <p className="text-xs text-slate-500">Anchored on Ethereum Sepolia</p>
      </div>

      <motion.div
        style={{ y: yShift }}
        className="grid grid-cols-1 gap-4 md:grid-cols-3"
      >
        {PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="card-editorial-inset rounded-[4px] p-5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-slate-900 text-white">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="font-mono text-xs text-slate-400">
                  {item.index}
                </span>
              </div>
              <h4 className="mt-4 text-sm font-semibold text-slate-900">
                {item.title}
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {item.body}
              </p>
            </div>
          );
        })}
      </motion.div>
    </section>
  );
}
