export const PUBLIC_APP_URL = "https://pharma-trace-psi.vercel.app";

export type QrLabelStatusTone =
  | "verified"
  | "dispensed"
  | "alert"
  | "recalled"
  | "neutral";

export interface QrLabelOptions {
  qrCanvas: HTMLCanvasElement;
  batchId: string;
  statusLabel: string;
  statusTone: QrLabelStatusTone;
  verifiedDate?: string;
  drugName?: string;
}

export function buildBatchDeepLink(batchId: string): string {
  const clean = batchId.trim();
  return `${PUBLIC_APP_URL}/?batch=${encodeURIComponent(clean)}`;
}

const BADGE_COLORS: Record<
  QrLabelStatusTone,
  { bg: string; text: string; border: string; bar: string }
> = {
  verified: {
    bg: "#ECFDF5",
    text: "#065F46",
    border: "#6EE7B7",
    bar: "#10B981",
  },
  dispensed: {
    bg: "#EFF6FF",
    text: "#1E40AF",
    border: "#93C5FD",
    bar: "#3B82F6",
  },
  alert: {
    bg: "#FFF1F2",
    text: "#9F1239",
    border: "#FDA4AF",
    bar: "#F43F5E",
  },
  recalled: {
    bg: "#FFF1F2",
    text: "#881337",
    border: "#FB7185",
    bar: "#E11D48",
  },
  neutral: {
    bg: "#F1F5F9",
    text: "#334155",
    border: "#CBD5E1",
    bar: "#6366F1",
  },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Generates a crisp printable PNG batch sticker label using an existing QR <canvas>
 * and triggers an immediate download named `pharmatrace-<BATCH_ID>.png`.
 */
export function downloadQrLabelPng({
  qrCanvas,
  batchId,
  statusLabel,
  statusTone,
  verifiedDate,
  drugName,
}: QrLabelOptions): void {
  const cleanId = batchId.trim();
  if (!cleanId) return;

  const width = 680;
  const height = 860;
  const label = document.createElement("canvas");
  label.width = width;
  label.height = height;
  const ctx = label.getContext("2d");
  if (!ctx) return;

  const palette = BADGE_COLORS[statusTone];
  const dateText =
    verifiedDate?.trim() ||
    new Date().toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });

  // Outer clean white label background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  // Inner sticker frame
  drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 32);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#CBD5E1";
  ctx.stroke();

  // Top accent bar (clipped cleanly to top of frame)
  ctx.save();
  drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 32);
  ctx.clip();
  ctx.fillStyle = palette.bar;
  ctx.fillRect(24, 24, width - 48, 16);
  ctx.restore();

  // Brand header
  ctx.fillStyle = "#0F172A";
  ctx.font = '800 38px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("PharmaTrace", width / 2, 108);

  ctx.fillStyle = "#64748B";
  ctx.font = '500 18px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText("On-Chain Verification Label · Ethereum Sepolia", width / 2, 140);

  // QR code container box
  const qrBoxSize = 408;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = 178;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 24);
  ctx.fillStyle = "#F8FAFC";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#E2E8F0";
  ctx.stroke();

  // Draw crisp QR canvas centered inside box
  const qrDrawSize = 360;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    qrCanvas,
    (width - qrDrawSize) / 2,
    qrBoxY + (qrBoxSize - qrDrawSize) / 2,
    qrDrawSize,
    qrDrawSize
  );
  ctx.imageSmoothingEnabled = true;

  // Monospace Batch ID
  ctx.fillStyle = "#0F172A";
  ctx.font = '700 34px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(cleanId, width / 2, 646);

  // Optional drug name
  if (drugName && drugName.trim()) {
    ctx.fillStyle = "#475569";
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    const maxLen = 38;
    const clipped =
      drugName.trim().length > maxLen
        ? `${drugName.trim().slice(0, maxLen - 1)}…`
        : drugName.trim();
    ctx.fillText(clipped, width / 2, 682);
  }

  // Status badge pill
  const pillText = statusLabel.toUpperCase();
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  const pillWidth = Math.max(180, ctx.measureText(pillText).width + 52);
  const pillHeight = 44;
  const pillX = (width - pillWidth) / 2;
  const pillY = drugName && drugName.trim() ? 706 : 684;

  drawRoundedRect(ctx, pillX, pillY, pillWidth, pillHeight, 22);
  ctx.fillStyle = palette.bg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  ctx.fillStyle = palette.text;
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, width / 2, pillY + pillHeight / 2 + 1);
  ctx.textBaseline = "alphabetic";

  // Verification date + deep-link footer
  ctx.fillStyle = "#475569";
  ctx.font = '500 17px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(`Verified: ${dateText}`, width / 2, 784);

  ctx.fillStyle = "#94A3B8";
  ctx.font = '500 14px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
  const shortUrl = `pharma-trace-psi.vercel.app/?batch=${cleanId}`;
  ctx.fillText(
    shortUrl.length > 52 ? `${shortUrl.slice(0, 51)}…` : shortUrl,
    width / 2,
    812
  );

  // Trigger download
  const dataUrl = label.toDataURL("image/png");
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = `pharmatrace-${cleanId.replace(/[^a-zA-Z0-9._-]/g, "_")}.png`;
  link.click();
}
