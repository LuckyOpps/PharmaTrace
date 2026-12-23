"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Factory, ShieldCheck, Truck } from "lucide-react";
import { OsTitleBar } from "@/components/animations/MotionPrimitives";

const PILLARS = [
  {
    step: "01",
    title: "Cryptographic Issuance",
    body: "Verified batch metadata anchored immutably on Ethereum Sepolia.",
    accent: "text-[#2563EB] bg-blue-50 border-blue-200/80",
    icon: Factory,
  },
  {
    step: "02",
    title: "Locked Custody Handover",
    body: "Forward-only supply-chain hops sealed once marked Dispensed.",
    accent: "text-[#0891B2] bg-cyan-50 border-cyan-200/80",
    icon: Truck,
  },
  {
    step: "03",
    title: "Instant Clone Detection",
    body: "Duplicate post-dispense scans permanently trigger counterfeit alerts.",
    accent: "text-[#059669] bg-emerald-50 border-emerald-200/80",
    icon: ShieldCheck,
  },
];

export function ScrollShowcase() {
  const ref = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const yShift = useTransform(scrollYProgress, [0, 1], [16, -12]);
  const lineScale = useTransform(scrollYProgress, [0.1, 0.7], [0, 1]);

  return (
    <section
      ref={ref}
      aria-label="PharmaTrace verification architecture"
      className="y2k-window relative mt-8 overflow-hidden rounded-2xl"
    >
      <OsTitleBar
        title="protocol_architecture.mod"
        meta="SOLIDITY 0.8.20 · SEPOLIA"
        accent="aqua"
      />
      <div className="p-5 sm:p-6">
        <div className="mb-5 hidden h-[2px] w-full overflow-hidden rounded-full bg-slate-200/90 md:block">
          <motion.div
            style={{ scaleX: lineScale, transformOrigin: "0% 50%" }}
            className="h-full w-full bg-gradient-to-r from-[#2563EB] via-[#06B6D4] to-[#059669]"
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
                className="rounded-xl border border-slate-300/65 bg-white/70 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${item.accent}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#64748B]">
                    {item.step}
                  </span>
                </div>
                <h4 className="mt-3 text-sm font-bold text-[#0F172A]">
                  {item.title}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-[#334155]">
                  {item.body}
                </p>
              </div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
