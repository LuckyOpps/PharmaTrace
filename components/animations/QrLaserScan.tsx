"use client";

import { AnimatePresence, motion } from "framer-motion";
import { QrCode } from "lucide-react";

interface QrLaserScanProps {
  scanning: boolean;
  batchId: string;
}

/**
 * Animated cyan laser-sweep overlay over a GS1 DataMatrix / QR reticle frame.
 */
export function QrLaserScan({ scanning, batchId }: QrLaserScanProps) {
  return (
    <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#070d18] p-5">
      {/* Glowing corner reticles */}
      <span className="pointer-events-none absolute left-3 top-3 h-5 w-5 rounded-tl-md border-l-2 border-t-2 border-[#00E5FF]" />
      <span className="pointer-events-none absolute right-3 top-3 h-5 w-5 rounded-tr-md border-r-2 border-t-2 border-[#00E5FF]" />
      <span className="pointer-events-none absolute bottom-3 left-3 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-[#00E5FF]" />
      <span className="pointer-events-none absolute bottom-3 right-3 h-5 w-5 rounded-br-md border-b-2 border-r-2 border-[#00E5FF]" />

      {/* Subtle grid matrix background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(0,229,255,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,229,255,0.18) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      />

      {/* Simulated GS1 DataMatrix / QR icon frame */}
      <div className="relative flex h-28 w-28 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/[0.05]">
        <QrCode className="h-16 w-16 text-[#00E5FF]/80" strokeWidth={1.5} />

        <AnimatePresence>
          {scanning ? (
            <motion.div
              key="laser-line"
              initial={{ y: -52, opacity: 0 }}
              animate={{
                y: [-52, 52, -52],
                opacity: [0.65, 1, 0.65],
              }}
              exit={{ opacity: 0 }}
              transition={{
                duration: 1.35,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="pointer-events-none absolute inset-x-1 h-[2.5px] rounded-full bg-[#00E5FF] shadow-[0_0_16px_3px_rgba(0,229,255,0.85)]"
            />
          ) : null}
        </AnimatePresence>
      </div>

      <p className="relative mt-3 font-mono text-[11px] font-medium tracking-wider text-slate-300">
        {scanning ? (
          <span className="text-[#00E5FF]">SCANNING {batchId || "GS1 MATRIX"}...</span>
        ) : (
          <span>GS1 / QR FRAME · {batchId || "PT-2026-0001"}</span>
        )}
      </p>
    </div>
  );
}
