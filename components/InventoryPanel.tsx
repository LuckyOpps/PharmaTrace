"use client";

import { useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { QRCodeCanvas } from "qrcode.react";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Boxes,
  CheckCircle2,
  Download,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  WifiOff,
} from "lucide-react";
import {
  BatchStage,
  STAGE_LABELS,
  formatTimestamp,
  shortenAddress,
  type InventoryItem,
} from "@/lib/contract";
import {
  buildBatchDeepLink,
  downloadQrLabelPng,
  type QrLabelStatusTone,
} from "@/lib/qr-label";

type InventoryFilter =
  | "all"
  | "verified"
  | "dispensed"
  | "counterfeit"
  | "recalled"
  | "local";

interface MergedEntry {
  batchId: string;
  source: "onchain" | "local";
  item: InventoryItem | null;
  statusKey: Exclude<InventoryFilter, "all">;
  statusLabel: string;
  statusClasses: string;
  labelTone: QrLabelStatusTone;
}

interface InventoryPanelProps {
  items: InventoryItem[];
  batchIds: string[];
  recentScans: string[];
  createdBatches: string[];
  loading: boolean;
  error: string | null;
  canTransfer: boolean;
  onRefresh: () => void;
  onVerify: (batchId: string) => void;
  onTransfer: (batchId: string) => void;
}

function classifyOnChainItem(item: InventoryItem): {
  statusKey: Exclude<InventoryFilter, "all">;
  statusLabel: string;
  statusClasses: string;
  labelTone: QrLabelStatusTone;
} {
  if (item.batch.counterfeitFlagged) {
    return {
      statusKey: "counterfeit",
      statusLabel: "Counterfeit Alert",
      statusClasses: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
      labelTone: "alert",
    };
  }
  if (item.batch.stage === BatchStage.Recalled) {
    return {
      statusKey: "recalled",
      statusLabel: "Recalled",
      statusClasses: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
      labelTone: "recalled",
    };
  }
  if (item.batch.stage === BatchStage.Dispensed) {
    return {
      statusKey: "dispensed",
      statusLabel: "Dispensed",
      statusClasses: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
      labelTone: "dispensed",
    };
  }
  return {
    statusKey: "verified",
    statusLabel: "Verified",
    statusClasses: "bg-blue-50 text-[#3E6AE1] ring-1 ring-blue-200",
    labelTone: "verified",
  };
}

const FILTER_OPTIONS: Array<{ key: InventoryFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "verified", label: "Verified" },
  { key: "dispensed", label: "Dispensed" },
  { key: "counterfeit", label: "Counterfeit" },
  { key: "recalled", label: "Recalled" },
  { key: "local", label: "Local" },
];

export function InventoryPanel({
  items,
  batchIds,
  recentScans,
  createdBatches,
  loading,
  error,
  canTransfer,
  onRefresh,
  onVerify,
  onTransfer,
}: InventoryPanelProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<InventoryFilter>("all");
  const qrCanvasRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const mergedEntries = useMemo<MergedEntry[]>(() => {
    const map = new Map<string, MergedEntry>();

    for (const item of items) {
      const meta = classifyOnChainItem(item);
      map.set(item.batch.batchId, {
        batchId: item.batch.batchId,
        source: "onchain",
        item,
        ...meta,
      });
    }

    // Ensure indexed IDs that didn't hydrate still appear
    for (const id of batchIds) {
      if (!map.has(id)) {
        map.set(id, {
          batchId: id,
          source: "onchain",
          item: null,
          statusKey: "verified",
          statusLabel: "Indexed",
          statusClasses: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
          labelTone: "neutral",
        });
      }
    }

    // Merge recently created or scanned batches from localStorage
    const localIds = [...createdBatches, ...recentScans];
    for (const id of localIds) {
      const clean = id.trim();
      if (!clean || map.has(clean)) continue;
      map.set(clean, {
        batchId: clean,
        source: "local",
        item: null,
        statusKey: "local",
        statusLabel: "Recent / Local",
        statusClasses: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
        labelTone: "neutral",
      });
    }

    return Array.from(map.values());
  }, [items, batchIds, createdBatches, recentScans]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mergedEntries.filter((entry) => {
      if (filter !== "all" && entry.statusKey !== filter) return false;
      if (!q) return true;
      return (
        entry.batchId.toLowerCase().includes(q) ||
        (entry.item?.batch.drugName.toLowerCase().includes(q) ?? false) ||
        (entry.item?.batch.manufacturerName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [mergedEntries, query, filter]);

  const localCount = mergedEntries.filter((e) => e.source === "local").length;
  const onChainCount = mergedEntries.filter((e) => e.source === "onchain").length;

  const handleDownloadLabel = (entry: MergedEntry) => {
    const wrapper = qrCanvasRefs.current.get(entry.batchId);
    const canvas = wrapper?.querySelector("canvas");
    if (!canvas) return;
    downloadQrLabelPng({
      qrCanvas: canvas,
      batchId: entry.batchId,
      statusLabel: entry.statusLabel,
      statusTone: entry.labelTone,
      drugName: entry.item?.batch.drugName,
    });
  };

  return (
    <section className="card-editorial space-y-5 rounded-[4px] p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Boxes className="h-5 w-5 text-[#3E6AE1]" />
            Batch Inventory
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            <span className="font-mono font-medium text-slate-800">
              {onChainCount}
            </span>{" "}
            indexed on Sepolia
            {localCount > 0 ? (
              <>
                {" "}
                ·{" "}
                <span className="font-mono font-medium text-slate-800">
                  {localCount}
                </span>{" "}
                saved locally
              </>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onVerify("PT-2026-0001")}
            className="inline-flex min-h-[36px] items-center rounded-[4px] border border-slate-200 bg-slate-50 px-3 font-mono text-[11px] font-medium text-[#3E6AE1] transition hover:border-slate-300 hover:bg-slate-100"
          >
            PT-2026-0001
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* RPC Error Notice (never mislabeled as Counterfeit) */}
      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-start gap-2.5">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Network / RPC Error — Retry</p>
              <p className="mt-0.5 text-amber-800">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[4px] bg-amber-600 px-3 text-xs font-medium text-white transition hover:bg-amber-700"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      ) : null}

      {/* Search & Status Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 md:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by batch ID, drug, or manufacturer"
            className="input-editorial min-h-[40px] w-full rounded-[4px] pl-10 pr-3.5 text-xs outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setFilter(opt.key)}
                className={`min-h-[32px] rounded-[4px] px-2.5 text-[11px] font-medium transition ${
                  active
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Entries List */}
      {loading && mergedEntries.length === 0 ? (
        <div className="card-editorial-inset flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-[4px] p-6 text-center text-xs text-slate-500">
          <RefreshCw className="h-5 w-5 animate-spin text-[#3E6AE1]" />
          <p>Loading Sepolia batch inventory…</p>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="card-editorial-inset flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-[4px] p-6 text-center">
          <Boxes className="h-6 w-6 text-slate-400" />
          <p className="text-sm font-semibold text-slate-800">
            {mergedEntries.length === 0
              ? "No indexed batches yet"
              : "No matching batches"}
          </p>
          <p className="max-w-sm text-xs text-slate-500">
            {mergedEntries.length === 0
              ? "Verify the sample batch PT-2026-0001 or refresh once Sepolia RPC is reachable."
              : "Try clearing your search or switching the status filter."}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("all");
                onVerify("PT-2026-0001");
              }}
              className="inline-flex min-h-[36px] items-center rounded-[4px] bg-[#3E6AE1] px-4 text-xs font-medium text-white transition hover:bg-[#3459C7]"
            >
              Inspect PT-2026-0001
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredEntries.map((entry) => {
            const latest = entry.item?.latestCustody ?? null;
            const StatusIcon =
              entry.statusKey === "counterfeit"
                ? ShieldAlert
                : entry.statusKey === "recalled"
                  ? Ban
                  : entry.statusKey === "local"
                    ? AlertTriangle
                    : CheckCircle2;

            return (
              <motion.div
                key={entry.batchId}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="card-editorial-inset flex flex-col gap-3 rounded-[4px] p-4 transition hover:border-slate-300 md:flex-row md:items-center md:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900">
                      {entry.batchId}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 text-[11px] font-medium ${entry.statusClasses}`}
                    >
                      <StatusIcon className="h-3 w-3" />
                      {entry.statusLabel}
                    </span>
                    {entry.item ? (
                      <span className="rounded-[4px] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                        {STAGE_LABELS[entry.item.batch.stage]}
                      </span>
                    ) : null}
                  </div>

                  {entry.item ? (
                    <p className="text-xs text-slate-700">
                      <span className="font-medium text-slate-900">
                        {entry.item.batch.drugName}
                      </span>{" "}
                      · {entry.item.batch.manufacturerName} ·{" "}
                      <span className="font-mono">
                        {entry.item.batch.quantity}
                      </span>{" "}
                      units
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Saved locally — click{" "}
                      <strong className="text-slate-700">Verify</strong> to
                      fetch live Sepolia metadata.
                    </p>
                  )}

                  {latest ? (
                    <p className="truncate text-[11px] text-slate-500">
                      Latest hop: {STAGE_LABELS[latest.stage]} ·{" "}
                      {latest.note || shortenAddress(latest.to)} ·{" "}
                      <span className="font-mono">
                        {formatTimestamp(latest.timestamp)}
                      </span>
                    </p>
                  ) : null}
                </div>

                {/* Quick actions */}
                <div className="flex flex-wrap items-center gap-2 md:shrink-0">
                  <button
                    type="button"
                    onClick={() => onVerify(entry.batchId)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] bg-[#3E6AE1] px-3 text-xs font-medium text-white transition hover:bg-[#3459C7]"
                  >
                    <Search className="h-3.5 w-3.5" />
                    Verify
                  </button>
                  <button
                    type="button"
                    onClick={() => onTransfer(entry.batchId)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 transition hover:bg-slate-50"
                  >
                    {canTransfer ? (
                      <ArrowRight className="h-3.5 w-3.5 text-slate-600" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    Transfer
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadLabel(entry)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 transition hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5 text-[#3E6AE1]" />
                    QR Label
                  </button>

                  {/* Off-screen QR source canvas for sticker PNG */}
                  <div
                    ref={(el) => {
                      if (el) qrCanvasRefs.current.set(entry.batchId, el);
                      else qrCanvasRefs.current.delete(entry.batchId);
                    }}
                    className="hidden"
                    aria-hidden="true"
                  >
                    <QRCodeCanvas
                      value={buildBatchDeepLink(entry.batchId)}
                      size={360}
                      level="M"
                      marginSize={2}
                    />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </section>
  );
}
