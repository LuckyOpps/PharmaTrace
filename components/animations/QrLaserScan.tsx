"use client";

import { AnimatePresence, motion } from "framer-motion";
import { QrCode } from "lucide-react";

interface QrLaserScanProps {
  scanning: boolean;
  batchId: string;
}

/**
 * 2Advanced v3 optical DataMatrix/QR targeting reticle with cyan laser sweep.
 */
export function QrLaserScan({ scanning, batchId }: QrLaserScanProps) {
  return (
    <div className="hud-subpanel hud-scanlines relative flex flex-col items-center justify-center overflow-hidden rounded-[2px] p-5">
      <span className="pointer-events-none absolute left-2 top-2 h-4 w-4 border-l-2 border-t-2 border-[#7DD3FC]" />
      <span className="pointer-events-none absolute right-2 top-2 h-4 w-4 border-r-2 border-t-2 border-[#7DD3FC]" />
      <span className="pointer-events-none absolute bottom-2 left-2 h-4 w-4 border-b-2 border-l-2 border-[#7DD3FC]" />
      <span className="pointer-events-none absolute bottom-2 right-2 h-4 w-4 border-b-2 border-r-2 border-[#7DD3FC]" />

      <div className="relative flex h-28 w-28 items-center justify-center rounded-[2px] border border-slate-500/50 bg-[#0F172A]/80">
        <QrCode className="h-16 w-16 text-slate-200/90" strokeWidth={1.5} />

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
                duration: 1.25,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="pointer-events-none absolute inset-x-1 h-[2.5px] bg-[#38BDF8] shadow-[0_0_14px_2px_rgba(56,189,248,0.8)]"
            />
          ) : null}
        </AnimatePresence>
      </div>

      <p className="relative mt-3 font-mono text-[10px] font-medium uppercase tracking-widest text-[#94A3B8]">
        {scanning ? (
          <span className="text-[#7DD3FC]">
            SCANNING // {batchId || "GS1.MATRIX"}
          </span>
        ) : (
          <span>RETICLE // {batchId || "PT-2026-0001"}</span>
        )}
      </p>
    </div>
  );
}
