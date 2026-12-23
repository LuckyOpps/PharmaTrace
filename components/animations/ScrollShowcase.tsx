"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Factory, ShieldCheck, Truck } from "lucide-react";
import { OsTitleBar } from "@/components/animations/MotionPrimitives";

const PILLARS = [
  {
    step: "01",
    title: "CRYPTOGRAPHIC.ISSUANCE",
    body: "Verified batch metadata anchored immutably on Ethereum Sepolia.",
    accent: "text-[#7DD3FC]",
    icon: Factory,
  },
  {
    step: "02",
    title: "LOCKED.CUSTODY.HANDOVER",
    body: "Forward-only supply-chain hops sealed once marked Dispensed.",
    accent: "text-[#FBBF24]",
    icon: Truck,
  },
  {
    step: "03",
    title: "INSTANT.CLONE.DETECTION",
    body: "Duplicate post-dispense scans permanently trigger counterfeit alerts.",
    accent: "text-[#34D399]",
    icon: ShieldCheck,
  },
];

export function ScrollShowcase() {
  const ref = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const yShift = useTransform(scrollYProgress, [0, 1], [12, -10]);
  const lineScale = useTransform(scrollYProgress, [0.1, 0.7], [0, 1]);

  return (
    <section
      ref={ref}
      aria-label="PharmaTrace verification architecture"
      className="hud-panel mt-6 rounded-[2px]"
    >
      <OsTitleBar
        title="<< PROTOCOL.ARCHITECTURE // SEPOLIA"
        meta="SOL.0.8.20"
        accent="ice"
      />
      <div className="p-4 sm:p-5">
        <div className="mb-4 hidden h-[2px] w-full overflow-hidden bg-slate-800 md:block">
          <motion.div
            style={{ scaleX: lineScale, transformOrigin: "0% 50%" }}
            className="h-full w-full bg-gradient-to-r from-[#7DD3FC] via-[#FBBF24] to-[#34D399]"
          />
        </div>

        <motion.div
          style={{ y: yShift }}
          className="grid grid-cols-1 gap-3 md:grid-cols-3"
        >
          {PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="hud-subpanel rounded-[2px] p-4">
                <div className="flex items-center justify-between gap-2">
                  <Icon className={`h-4 w-4 ${item.accent}`} />
                  <span className="font-mono text-[10px] text-[#94A3B8]">
                    NODE.{item.step}
                  </span>
                </div>
                <h4 className="font-hud mt-2.5 text-sm font-bold uppercase tracking-wider text-[#F8FAFC]">
                  {item.title}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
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
