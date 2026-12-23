"use client";

import { AnimatePresence, motion } from "framer-motion";
import { QrCode } from "lucide-react";

interface QrLaserScanProps {
  scanning: boolean;
  batchId: string;
}

export function QrLaserScan({ scanning, batchId }: QrLaserScanProps) {
  return (
    <div className="glass-2026-inset relative flex flex-col items-center justify-center overflow-hidden rounded-2xl p-6">
      <span className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 rounded-tl-lg border-l-2 border-t-2 border-sky-400/80" />
      <span className="pointer-events-none absolute right-3.5 top-3.5 h-5 w-5 rounded-tr-lg border-r-2 border-t-2 border-sky-400/80" />
      <span className="pointer-events-none absolute bottom-3.5 left-3.5 h-5 w-5 rounded-bl-lg border-b-2 border-l-2 border-indigo-400/80" />
      <span className="pointer-events-none absolute bottom-3.5 right-3.5 h-5 w-5 rounded-br-lg border-b-2 border-r-2 border-indigo-400/80" />

      <div className="relative flex h-28 w-28 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04]">
        <QrCode className="h-16 w-16 text-slate-200/90" strokeWidth={1.4} />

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
                duration: 1.3,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="pointer-events-none absolute inset-x-1.5 h-[2.5px] rounded-full bg-gradient-to-r from-indigo-400 via-sky-300 to-indigo-400 shadow-[0_0_16px_3px_rgba(56,189,248,0.65)]"
            />
          ) : null}
        </AnimatePresence>
      </div>

      <p className="relative mt-3.5 text-xs text-slate-400">
        {scanning ? (
          <span className="font-medium text-sky-300">
            Scanning <span className="font-mono">{batchId || "PT-2026-0001"}</span>...
          </span>
        ) : (
          <span>
            Ready to scan{" "}
            <span className="font-mono text-slate-200">
              {batchId || "PT-2026-0001"}
            </span>
          </span>
        )}
      </p>
    </div>
  );
}
