"use client";

import { AnimatePresence, motion } from "framer-motion";
import { QrCode } from "lucide-react";

interface QrLaserScanProps {
  scanning: boolean;
  batchId: string;
}

/**
 * Refined clinical laser-sweep overlay over a GS1 DataMatrix / QR reticle frame.
 */
export function QrLaserScan({ scanning, batchId }: QrLaserScanProps) {
  return (
    <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-5">
      {/* Subtle architectural reticle corners */}
      <span className="pointer-events-none absolute left-3 top-3 h-5 w-5 rounded-tl-md border-l-2 border-t-2 border-[#2563EB]" />
      <span className="pointer-events-none absolute right-3 top-3 h-5 w-5 rounded-tr-md border-r-2 border-t-2 border-[#2563EB]" />
      <span className="pointer-events-none absolute bottom-3 left-3 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-[#2563EB]" />
      <span className="pointer-events-none absolute bottom-3 right-3 h-5 w-5 rounded-br-md border-b-2 border-r-2 border-[#2563EB]" />

      {/* Delicate technical grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(15,23,42,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.04) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      />

      <div className="relative flex h-28 w-28 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-sm">
        <QrCode className="h-16 w-16 text-[#1E293B]" strokeWidth={1.5} />

        <AnimatePresence>
          {scanning ? (
            <motion.div
              key="laser-line"
              initial={{ y: -52, opacity: 0 }}
              animate={{
                y: [-52, 52, -52],
                opacity: [0.7, 1, 0.7],
              }}
              exit={{ opacity: 0 }}
              transition={{
                duration: 1.35,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="pointer-events-none absolute inset-x-1 h-[2.5px] rounded-full bg-[#2563EB] shadow-[0_0_12px_2px_rgba(37,99,235,0.45)]"
            />
          ) : null}
        </AnimatePresence>
      </div>

      <p className="relative mt-3 font-mono text-[11px] font-medium tracking-wide text-[#64748B]">
        {scanning ? (
          <span className="font-semibold text-[#2563EB]">
            SCANNING {batchId || "GS1 MATRIX"}...
          </span>
        ) : (
          <span>GS1 / QR FRAME · {batchId || "PT-2026-0001"}</span>
        )}
      </p>
    </div>
  );
}
