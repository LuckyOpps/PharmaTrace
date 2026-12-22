"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { motion } from "framer-motion";
import type { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, Upload } from "lucide-react";
import { extractErrorMessage, parseBatchQrPayload } from "@/lib/contract";

const SCANNER_REGION_ID = "pharmatrace-qr-reader";

interface QrScannerPanelProps {
  onDecoded: (batchId: string, source: "camera" | "image") => void;
}

export function QrScannerPanel({ onDecoded }: QrScannerPanelProps) {
  const [scannerActive, setScannerActive] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopScanner = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // Ignore stop errors if stream already ended
      }
      try {
        instance.clear();
      } catch {
        // Ignore clear errors
      }
    }
    setScannerActive(false);
  }, []);

  useEffect(() => {
    return () => {
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        if (instance.isScanning) {
          void instance.stop().catch(() => {});
        }
        try {
          instance.clear();
        } catch {
          // Ignore clear errors
        }
      }
    };
  }, []);

  const startCameraScanner = useCallback(async () => {
    setScannerError(null);
    await stopScanner();
    setScannerActive(true);
    await new Promise((resolve) => setTimeout(resolve, 60));

    try {
      const { Html5Qrcode: QrClass } = await import("html5-qrcode");
      const qr = new QrClass(SCANNER_REGION_ID);
      scannerRef.current = qr;

      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          const parsedId = parseBatchQrPayload(decodedText);
          if (parsedId) {
            void stopScanner();
            onDecoded(parsedId, "camera");
          }
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
    } catch (err) {
      await stopScanner();
      setScannerError(
        extractErrorMessage(err) ||
          "Could not access camera. Try uploading a QR image instead."
      );
    }
  }, [onDecoded, stopScanner]);

  const handleQrImageUpload = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      setScannerError(null);
      try {
        const { Html5Qrcode: QrClass } = await import("html5-qrcode");
        const tempId = `${SCANNER_REGION_ID}-file`;
        let tempEl = document.getElementById(tempId);
        if (!tempEl) {
          tempEl = document.createElement("div");
          tempEl.id = tempId;
          tempEl.style.display = "none";
          document.body.appendChild(tempEl);
        }
        const reader = new QrClass(tempId);
        const decoded = await reader.scanFile(file, false);
        reader.clear();

        const parsedId = parseBatchQrPayload(decoded);
        if (!parsedId) {
          throw new Error("QR image did not contain a valid batch ID.");
        }
        onDecoded(parsedId, "image");
      } catch (err) {
        setScannerError(
          `Unable to read QR code from image: ${extractErrorMessage(err)}`
        );
      }
    },
    [onDecoded]
  );

  return (
    <div className="space-y-3">
      {/* Crisp Scanner Viewport */}
      <div className="relative overflow-hidden rounded-xl border border-[#e4e4e7] bg-[#f4f4f5]">
        <span className="pointer-events-none absolute left-3 top-3 z-10 h-5 w-5 rounded-tl-md border-l-2 border-t-2 border-[#10b981]" />
        <span className="pointer-events-none absolute right-3 top-3 z-10 h-5 w-5 rounded-tr-md border-r-2 border-t-2 border-[#10b981]" />
        <span className="pointer-events-none absolute bottom-3 left-3 z-10 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-[#10b981]" />
        <span className="pointer-events-none absolute bottom-3 right-3 z-10 h-5 w-5 rounded-br-md border-b-2 border-r-2 border-[#10b981]" />

        {scannerActive ? (
          <>
            <div className="pointer-events-none absolute inset-x-4 top-4 z-10 h-[2px] bg-[#10b981] scan-beam" />
            <div id={SCANNER_REGION_ID} className="min-h-[240px] w-full bg-[#0d0d0d]" />
          </>
        ) : (
          <div className="flex min-h-[196px] flex-col items-center justify-center gap-2.5 px-4 py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#e4e4e7] bg-white text-[#10b981] shadow-xs">
              <Camera className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#0d0d0d]">
                Optical QR Reader Ready
              </p>
              <p className="mt-0.5 text-[11px] text-[#71717a]">
                Scan via camera or upload a PharmaTrace PNG label
              </p>
            </div>
          </div>
        )}
      </div>

      {scannerError ? (
        <p className="rounded-lg border border-[#f43f5e]/30 bg-[#fff1f2] px-3 py-2 text-xs font-medium text-[#be123c]">
          {scannerError}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {scannerActive ? (
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => void stopScanner()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#f43f5e] px-3 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#e11d48]"
          >
            <CameraOff className="h-4 w-4" />
            Stop Camera
          </motion.button>
        ) : (
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => void startCameraScanner()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#10b981] px-3 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#059669]"
          >
            <Camera className="h-4 w-4" />
            Start Camera
          </motion.button>
        )}

        <motion.button
          type="button"
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#d4d4d8] bg-white px-3 py-2.5 text-xs font-semibold text-[#0d0d0d] transition hover:border-[#10b981] hover:bg-[#ecfdf5]"
        >
          <Upload className="h-4 w-4 text-[#52525b]" />
          Upload QR
        </motion.button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleQrImageUpload}
          className="hidden"
        />
      </div>
    </div>
  );
}
