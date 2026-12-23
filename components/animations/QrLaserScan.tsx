"use client";

import { AnimatePresence, motion } from "framer-motion";
import { QrCode } from "lucide-react";

interface QrLaserScanProps {
  scanning: boolean;
  batchId: string;
}

/**
 * Y2K glossy cobalt-to-aqua laser sweep overlay over a GS1/QR optical frame.
 */
export function QrLaserScan({ scanning, batchId }: QrLaserScanProps) {
  return (
    <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-slate-300/80 bg-[linear-gradient(180deg,rgba(255,255,255,0.9)_0%,rgba(224,242,254,0.55)_100%)] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]">
      <span className="pointer-events-none absolute left-3 top-3 h-5 w-5 rounded-tl-md border-l-2 border-t-2 border-[#0891B2]" />
      <span className="pointer-events-none absolute right-3 top-3 h-5 w-5 rounded-tr-md border-r-2 border-t-2 border-[#0891B2]" />
      <span className="pointer-events-none absolute bottom-3 left-3 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-[#2563EB]" />
      <span className="pointer-events-none absolute bottom-3 right-3 h-5 w-5 rounded-br-md border-b-2 border-r-2 border-[#2563EB]" />

      {/* Technical matrix grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(37,99,235,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(6,182,212,0.08) 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
      />

      <div className="relative flex h-28 w-28 items-center justify-center rounded-xl border border-slate-300/80 bg-white/95 shadow-[0_10px_24px_-12px_rgba(37,99,235,0.35)]">
        <QrCode className="h-16 w-16 text-[#0F172A]" strokeWidth={1.5} />

        <AnimatePresence>
          {scanning ? (
            <motion.div
              key="laser-line"
              initial={{ y: -52, opacity: 0 }}
              animate={{
                y: [-52, 52, -52],
                opacity: [0.72, 1, 0.72],
              }}
              exit={{ opacity: 0 }}
              transition={{
                duration: 1.3,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="pointer-events-none absolute inset-x-1 h-[3px] rounded-full bg-gradient-to-r from-[#2563EB] via-[#06B6D4] to-[#2563EB] shadow-[0_0_16px_3px_rgba(6,182,212,0.65)]"
            />
          ) : null}
        </AnimatePresence>
      </div>

      <p className="relative mt-3 font-mono text-[11px] font-semibold tracking-wide text-[#334155]">
        {scanning ? (
          <span className="text-[#0284C7]">
            SCANNING {batchId || "GS1 MATRIX"}...
          </span>
        ) : (
          <span>OPTICAL FRAME · {batchId || "PT-2026-0001"}</span>
        )}
      </p>
    </div>
  );
}
