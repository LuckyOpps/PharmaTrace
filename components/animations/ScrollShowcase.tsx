"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Factory, ShieldCheck, Truck } from "lucide-react";

const PILLARS = [
  {
    step: "01",
    title: "Cryptographic Issuance",
    body: "Verified batch metadata anchored immutably on Ethereum Sepolia.",
    accent: "text-[#2563EB] bg-blue-50 border-blue-100",
    icon: Factory,
  },
  {
    step: "02",
    title: "Locked Custody Handover",
    body: "Forward-only supply-chain hops sealed once marked Dispensed.",
    accent: "text-[#1E293B] bg-slate-100 border-slate-200",
    icon: Truck,
  },
  {
    step: "03",
    title: "Instant Clone Detection",
    body: "Duplicate post-dispense scans permanently trigger counterfeit alerts.",
    accent: "text-[#059669] bg-[#ECFDF5] border-emerald-100",
    icon: ShieldCheck,
  },
];

export function ScrollShowcase() {
  const ref = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const yShift = useTransform(scrollYProgress, [0, 1], [18, -14]);
  const lineScale = useTransform(scrollYProgress, [0.1, 0.7], [0, 1]);

  return (
    <section
      ref={ref}
      aria-label="PharmaTrace verification architecture"
      className="porcelain-card relative mt-8 overflow-hidden rounded-2xl p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#2563EB]">
          Protocol Architecture
        </p>
        <p className="text-[11px] font-medium text-[#64748B]">
          Solidity 0.8.20 · Ethereum Sepolia
        </p>
      </div>

      <div className="mb-5 hidden h-px w-full overflow-hidden bg-slate-200 md:block">
        <motion.div
          style={{ scaleX: lineScale, transformOrigin: "0% 50%" }}
          className="h-full w-full bg-gradient-to-r from-[#2563EB] via-[#1E293B] to-[#059669]"
        />
      </div>

      <motion.div
        style={{ y: yShift }}
        className="grid grid-cols-1 gap-4 md:grid-cols-3"
      >
        {PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.step}
              className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${item.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="font-mono text-[11px] font-medium text-[#64748B]">
                  {item.step}
                </span>
              </div>
              <h4 className="mt-3 text-sm font-bold text-[#0F172A]">
                {item.title}
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                {item.body}
              </p>
            </div>
          );
        })}
      </motion.div>
    </section>
  );
}
