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
    <div className="space-y-2.5">
      {scannerActive ? (
        <div className="relative overflow-hidden rounded-xl border border-cyan-500/45 bg-[#0F172A]">
          <div className="pointer-events-none absolute inset-x-4 top-4 z-10 h-[2px] rounded-full bg-[#06B6D4] shadow-[0_0_12px_2px_rgba(6,182,212,0.7)] scan-laser" />
          <div id={SCANNER_REGION_ID} className="min-h-[240px] w-full" />
        </div>
      ) : null}

      {scannerError ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {scannerError}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {scannerActive ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => void stopScanner()}
            className="y2k-btn-crimson inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold"
          >
            <CameraOff className="relative z-10 h-4 w-4" />
            <span className="relative z-10">Stop Camera</span>
          </motion.button>
        ) : (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => void startCameraScanner()}
            className="y2k-btn-silver inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold"
          >
            <Camera className="h-4 w-4 text-[#0284C7]" />
            Camera Scan
          </motion.button>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => fileInputRef.current?.click()}
          className="y2k-btn-silver inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold"
        >
          <Upload className="h-4 w-4 text-[#2563EB]" />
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
