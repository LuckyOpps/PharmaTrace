"use client";

import { AnimatePresence, motion } from "framer-motion";
import { QrCode } from "lucide-react";

interface QrLaserScanProps {
  scanning: boolean;
  batchId: string;
}

export function QrLaserScan({ scanning, batchId }: QrLaserScanProps) {
  return (
    <div className="card-editorial-inset relative flex flex-col items-center justify-center overflow-hidden rounded-[4px] p-6">
      <span className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 border-l-2 border-t-2 border-slate-400" />
      <span className="pointer-events-none absolute right-3.5 top-3.5 h-5 w-5 border-r-2 border-t-2 border-slate-400" />
      <span className="pointer-events-none absolute bottom-3.5 left-3.5 h-5 w-5 border-b-2 border-l-2 border-slate-400" />
      <span className="pointer-events-none absolute bottom-3.5 right-3.5 h-5 w-5 border-b-2 border-r-2 border-slate-400" />

      <div className="relative flex h-28 w-28 items-center justify-center rounded-[4px] border border-slate-200 bg-white">
        <QrCode className="h-16 w-16 text-slate-800" strokeWidth={1.35} />

        <AnimatePresence>
          {scanning ? (
            <motion.div
              key="laser-line"
              initial={{ y: -52, opacity: 0 }}
              animate={{
                y: [-52, 52, -52],
                opacity: [0.75, 1, 0.75],
              }}
              exit={{ opacity: 0 }}
              transition={{
                duration: 1.3,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="pointer-events-none absolute inset-x-1.5 h-[2px] bg-[#3E6AE1]"
            />
          ) : null}
        </AnimatePresence>
      </div>

      <p className="relative mt-3.5 text-xs text-slate-500">
        {scanning ? (
          <span className="font-medium text-[#3E6AE1]">
            Scanning <span className="font-mono">{batchId || "PT-2026-0001"}</span>...
          </span>
        ) : (
          <span>
            Ready to scan{" "}
            <span className="font-mono font-medium text-slate-900">
              {batchId || "PT-2026-0001"}
            </span>
          </span>
        )}
      </p>
    </div>
  );
}
