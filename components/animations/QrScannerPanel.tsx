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
        if (instance.isScanning) await instance.stop();
      } catch {
        // Ignore stop errors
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
        if (instance.isScanning) void instance.stop().catch(() => {});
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
        () => {}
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
        if (!parsedId) throw new Error("QR image did not contain a valid batch ID.");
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
    <div className="space-y-2">
      {scannerActive ? (
        <div className="relative overflow-hidden rounded-[2px] border border-sky-400/50 bg-[#0F172A]">
          <div className="pointer-events-none absolute inset-x-3 top-4 z-10 h-[2px] bg-[#38BDF8] scan-laser" />
          <div id={SCANNER_REGION_ID} className="min-h-[240px] w-full" />
        </div>
      ) : null}

      {scannerError ? (
        <p className="rounded-[2px] border border-[#F87171]/50 bg-[#7F1D1D]/30 px-3 py-2 text-xs text-rose-200">
          {scannerError}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {scannerActive ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => void stopScanner()}
            className="hud-btn-crimson font-hud inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold uppercase tracking-wider"
          >
            <CameraOff className="h-3.5 w-3.5" />
            Stop Camera
          </motion.button>
        ) : (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => void startCameraScanner()}
            className="hud-btn-chrome font-hud inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold uppercase tracking-wider"
          >
            <Camera className="h-3.5 w-3.5 text-[#7DD3FC]" />
            Camera Scan
          </motion.button>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => fileInputRef.current?.click()}
          className="hud-btn-chrome font-hud inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold uppercase tracking-wider"
        >
          <Upload className="h-3.5 w-3.5 text-[#7DD3FC]" />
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
