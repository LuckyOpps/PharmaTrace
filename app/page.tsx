"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { isAddress } from "ethers";
import { QRCodeCanvas } from "qrcode.react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Factory,
  History,
  Info,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  PackageCheck,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  Thermometer,
  Truck,
} from "lucide-react";
import {
  BatchStage,
  STAGE_DESCRIPTIONS,
  STAGE_LABELS,
  SUPPLY_CHAIN_STEPS,
  TARGET_CHAIN_ID,
  TARGET_CHAIN_NAME,
  extractErrorMessage,
  fetchAllBatchIds,
  fetchBatchBundle,
  formatDateOnly,
  formatTimestamp,
  getAllowedNextStages,
  getEthereumProvider,
  getExplorerContractUrl,
  getExplorerTxUrl,
  getWriteContract,
  isContractConfigured,
  parseBatchQrPayload,
  readWalletRoles,
  shortenAddress,
  switchToTargetNetwork,
  type BatchData,
  type CustodyRecord,
  type ScanRecord,
  type WalletSnapshot,
} from "@/lib/contract";
import {
  buildBatchDeepLink,
  downloadQrLabelPng,
  type QrLabelStatusTone,
} from "@/lib/qr-label";
import { PasscodeModal, type AppRole } from "@/app/components/PasscodeModal";
import {
  AnimatedCounter,
  FloatingPane,
  SPRING_ACCORDION,
  SPRING_NAV,
  ViewTransition,
} from "@/components/animations/MotionPrimitives";
import { QrLaserScan } from "@/components/animations/QrLaserScan";
import { ScrollShowcase } from "@/components/animations/ScrollShowcase";

const QrScannerPanel = dynamic(
  () =>
    import("@/components/animations/QrScannerPanel").then(
      (m) => m.QrScannerPanel
    ),
  {
    ssr: false,
    loading: () => (
      <div className="glass-2026-inset flex min-h-[44px] items-center justify-center rounded-full text-xs text-slate-400">
        <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin text-sky-300" />
        Loading scanner...
      </div>
    ),
  }
);

type TabKey = "verify" | "custody" | "manufacturer";

interface StatusBanner {
  tone: "success" | "error" | "info" | "warning";
  title: string;
  detail?: string;
  txHash?: string;
  relayed?: boolean;
}

const RECENT_SCANS_STORAGE_KEY = "pharmatrace_recent_scans";
const MAX_RECENT_SCANS = 5;

function triggerAlertHaptic(): void {
  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      navigator.vibrate([120, 60, 120]);
    }
  } catch {
    // Ignore on browsers/devices without Vibration API
  }
}

function getShelfLifeMeta(batch: BatchData): {
  label: string;
  classes: string;
  title: string;
} {
  if (batch.expiryDate > 0) {
    const msRemaining = batch.expiryDate * 1000 - Date.now();
    const daysRemaining = Math.ceil(msRemaining / 86_400_000);
    const formattedExpiry = formatDateOnly(batch.expiryDate);

    if (daysRemaining < 0) {
      const overdue = Math.abs(daysRemaining);
      return {
        label: `Expired · ${overdue}d ago`,
        classes: "bg-rose-500/15 text-rose-200 ring-1 ring-rose-400/35",
        title: `On-chain expiry date: ${formattedExpiry}`,
      };
    }

    if (daysRemaining <= 30) {
      return {
        label: `Expiring soon · ${daysRemaining}d left`,
        classes: "bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/35",
        title: `On-chain expiry date: ${formattedExpiry}`,
      };
    }

    const spanLabel =
      daysRemaining >= 60
        ? `${Math.floor(daysRemaining / 30)}mo left`
        : `${daysRemaining}d left`;
    return {
      label: `Shelf-life · ${spanLabel}`,
      classes: "bg-emerald-500/12 text-emerald-200 ring-1 ring-emerald-400/30",
      title: `On-chain expiry date: ${formattedExpiry}`,
    };
  }

  if (batch.manufacturedAt > 0) {
    const ageDays = Math.max(
      0,
      Math.floor((Date.now() - batch.manufacturedAt * 1000) / 86_400_000)
    );
    return {
      label: `Manufactured · ${ageDays}d ago`,
      classes: "bg-slate-500/15 text-slate-200 ring-1 ring-white/12",
      title: `On-chain manufactured date: ${formatDateOnly(batch.manufacturedAt)}`,
    };
  }

  return {
    label: "Shelf-life · Unrecorded",
    classes: "bg-slate-500/15 text-slate-300 ring-1 ring-white/12",
    title: "No expiry timestamp recorded on-chain",
  };
}

function getVerifyLabelMeta(
  batch: BatchData,
  alertFlag: boolean | null
): { statusLabel: string; statusTone: QrLabelStatusTone } {
  if (batch.counterfeitFlagged || alertFlag) {
    return { statusLabel: "Counterfeit Alert", statusTone: "alert" };
  }
  if (batch.stage === BatchStage.Recalled) {
    return { statusLabel: "Recalled", statusTone: "recalled" };
  }
  if (batch.stage === BatchStage.Dispensed) {
    return { statusLabel: "Dispensed", statusTone: "dispensed" };
  }
  return { statusLabel: "Authentic", statusTone: "verified" };
}

const STAGE_BADGE_2026: Record<BatchStage, string> = {
  [BatchStage.Manufactured]:
    "bg-indigo-500/15 text-indigo-200 ring-indigo-400/30",
  [BatchStage.Distributed]: "bg-amber-500/15 text-amber-200 ring-amber-400/30",
  [BatchStage.AtPharmacy]: "bg-sky-500/15 text-sky-200 ring-sky-400/30",
  [BatchStage.Dispensed]:
    "bg-emerald-500/15 text-emerald-200 ring-emerald-400/30",
  [BatchStage.Recalled]: "bg-rose-500/15 text-rose-200 ring-rose-400/35",
};

const ROLE_META: Record<
  AppRole,
  { label: string; shortLabel: string; dot: string; pill: string }
> = {
  ADMIN: {
    label: "Admin",
    shortLabel: "Admin",
    dot: "bg-indigo-400",
    pill: "bg-indigo-500/15 text-indigo-200 ring-1 ring-indigo-400/30",
  },
  SUPPLY_CHAIN: {
    label: "Supply",
    shortLabel: "Supply",
    dot: "bg-sky-400",
    pill: "bg-sky-500/15 text-sky-200 ring-1 ring-sky-400/30",
  },
  VERIFIER: {
    label: "Public",
    shortLabel: "Public",
    dot: "bg-emerald-400",
    pill: "bg-white/[0.06] text-slate-200 ring-1 ring-white/12",
  },
};

function StageBadge({ stage }: { stage: BatchStage }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${STAGE_BADGE_2026[stage]}`}
    >
      {STAGE_LABELS[stage]}
    </span>
  );
}

function StageStepper({ stage }: { stage: BatchStage }) {
  if (stage === BatchStage.Recalled) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-rose-100">
        <Ban className="h-5 w-5 shrink-0 text-rose-400" />
        <div>
          <p className="text-sm font-semibold">Batch recalled by regulator</p>
          <p className="text-xs text-rose-200/85">
            Custody transfers are locked. Do not distribute or dispense.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {SUPPLY_CHAIN_STEPS.map((step, index) => {
        const isComplete = stage > step;
        const isCurrent = stage === step;
        return (
          <li
            key={step}
            className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-xs ${
              isCurrent
                ? step === BatchStage.Dispensed
                  ? "border-emerald-400/45 bg-emerald-500/12 text-emerald-100"
                  : "border-indigo-400/45 bg-indigo-500/12 text-indigo-100"
                : isComplete
                  ? "border-white/12 bg-white/[0.05] text-slate-200"
                  : "border-white/[0.06] bg-white/[0.02] text-slate-500"
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                isCurrent
                  ? step === BatchStage.Dispensed
                    ? "bg-emerald-400 text-slate-950"
                    : "bg-indigo-400 text-slate-950"
                  : isComplete
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-white/[0.07] text-slate-500"
              }`}
            >
              {isComplete ? "✓" : index + 1}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{STAGE_LABELS[step]}</p>
              <p className="truncate text-[10px] opacity-70">
                {isCurrent ? "Active" : isComplete ? "Done" : "Pending"}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function CustodyAccordion({ records }: { records: CustodyRecord[] }) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(
    records.length > 0 ? records.length - 1 : null
  );

  if (records.length === 0) {
    return (
      <p className="glass-2026-inset rounded-2xl px-4 py-5 text-center text-xs text-slate-400">
        No custody events recorded yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-2.5 before:absolute before:bottom-4 before:left-[11px] before:top-4 before:w-px before:bg-gradient-to-b before:from-slate-500/40 before:via-sky-400/35 before:to-emerald-400/50">
      {records.map((rec, idx) => {
        const isOpen = expandedIdx === idx;
        const isLatest = idx === records.length - 1;
        const isRecalled = rec.stage === BatchStage.Recalled;
        const dotColor = isRecalled
          ? "border-rose-400 bg-rose-400"
          : isLatest
            ? "border-emerald-300 bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.75)]"
            : isOpen
              ? "border-sky-300 bg-sky-400"
              : "border-slate-500 bg-[#0B1020]";
        const haloColor = isRecalled ? "bg-rose-400/60" : "bg-emerald-400/60";

        return (
          <motion.li
            key={`${rec.timestamp}-${idx}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.3,
              delay: Math.min(idx * 0.06, 0.35),
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative pl-7"
          >
            <span className="absolute left-[6px] top-4 flex h-2.5 w-2.5 items-center justify-center">
              {isLatest ? (
                <span
                  aria-hidden="true"
                  className={`absolute inline-flex h-4 w-4 animate-ping rounded-full ${haloColor}`}
                />
              ) : null}
              <span
                className={`relative h-2.5 w-2.5 rounded-full border-2 transition-colors ${dotColor}`}
              />
            </span>
            <div
              className={`glass-2026-inset overflow-hidden rounded-2xl transition hover:border-white/20 ${
                isLatest && !isRecalled
                  ? "border-emerald-400/30"
                  : isLatest && isRecalled
                    ? "border-rose-400/35"
                    : ""
              }`}
            >
              <button
                type="button"
                onClick={() => setExpandedIdx(isOpen ? null : idx)}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StageBadge stage={rec.stage} />
                    {isLatest ? (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                          isRecalled
                            ? "bg-rose-500/15 text-rose-200"
                            : "bg-emerald-500/15 text-emerald-200"
                        }`}
                      >
                        Latest hop
                      </span>
                    ) : null}
                    <span className="font-mono text-[10px] text-slate-400">
                      {formatTimestamp(rec.timestamp)}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-slate-300">
                    {rec.note || "Verified custody checkpoint"}
                  </p>
                </div>
                <motion.span
                  animate={{ rotate: isOpen ? 180 : 0 }}
                  transition={SPRING_ACCORDION}
                  className="shrink-0 text-slate-400"
                >
                  <ChevronDown className="h-4 w-4" />
                </motion.span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen ? (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING_ACCORDION}
                    className="overflow-hidden"
                  >
                    <div className="space-y-2 border-t border-white/[0.08] px-3.5 py-3 text-[11px]">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <p className="text-[10px] font-medium text-slate-500">
                            From
                          </p>
                          <p className="break-all font-mono text-slate-200">
                            {rec.from}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium text-slate-500">
                            To
                          </p>
                          <p className="break-all font-mono text-slate-200">
                            {rec.to}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2">
                        <span className="font-mono text-[10px] text-sky-300">
                          {shortenAddress(rec.from)} → {shortenAddress(rec.to)}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          {formatTimestamp(rec.timestamp)}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}

function NoticeBanner({
  banner,
  onDismiss,
}: {
  banner: StatusBanner | null;
  onDismiss: () => void;
}) {
  const styles: Record<StatusBanner["tone"], string> = {
    success: "border-emerald-400/35 bg-emerald-500/12 text-emerald-100",
    error: "border-rose-400/40 bg-rose-500/12 text-rose-100",
    warning: "border-amber-400/35 bg-amber-500/12 text-amber-100",
    info: "border-sky-400/35 bg-sky-500/12 text-sky-100",
  };

  return (
    <AnimatePresence initial={false}>
      {banner ? (
        <motion.div
          key={`${banner.tone}-${banner.title}`}
          role="status"
          initial={{ opacity: 0, y: -6, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.99 }}
          transition={SPRING_NAV}
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm backdrop-blur-xl ${styles[banner.tone]}`}
        >
          <div className="flex min-w-0 items-start gap-2.5">
            {banner.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            ) : banner.tone === "error" ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            ) : banner.tone === "warning" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{banner.title}</p>
                {banner.relayed ? (
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-white">
                    Gasless relay
                  </span>
                ) : null}
              </div>
              {banner.detail ? (
                <p className="mt-0.5 break-words text-xs opacity-90">
                  {banner.detail}
                </p>
              ) : null}
              {banner.txHash ? (
                <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs opacity-85">
                  <span>{shortenAddress(banner.txHash)}</span>
                  {getExplorerTxUrl(banner.txHash) ? (
                    <a
                      href={getExplorerTxUrl(banner.txHash) ?? "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-sans font-medium underline"
                    >
                      Etherscan <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[30px] shrink-0 rounded-full px-2.5 text-xs font-medium opacity-75 transition hover:bg-white/10 hover:opacity-100"
          >
            Dismiss
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export default function PharmaTracePage() {
  const configured = isContractConfigured();

  const [role, setRole] = useState<AppRole>("VERIFIER");
  const [relayerEnabled, setRelayerEnabled] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [activeTab, setActiveTab] = useState<TabKey>("verify");
  const [wallet, setWallet] = useState<WalletSnapshot | null>(null);
  const [banner, setBanner] = useState<StatusBanner | null>(null);

  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [loadingRegistry, setLoadingRegistry] = useState(false);

  // Manufacture & Recall Only
  const [newBatchId, setNewBatchId] = useState("");
  const [drugName, setDrugName] = useState("");
  const [manufacturerName, setManufacturerName] = useState("");
  const [quantity, setQuantity] = useState("1000");
  const [expiryDate, setExpiryDate] = useState("");
  const [registering, setRegistering] = useState(false);
  const [qrBatchId, setQrBatchId] = useState("PT-2026-0001");
  const [copiedQr, setCopiedQr] = useState(false);
  const qrCanvasWrapperRef = useRef<HTMLDivElement | null>(null);

  const [recallBatchId, setRecallBatchId] = useState("");
  const [recallReason, setRecallReason] = useState("");
  const [recalling, setRecalling] = useState(false);

  // Custody Transfer
  const [custodyLookupId, setCustodyLookupId] = useState("PT-2026-0001");
  const [custodyLoading, setCustodyLoading] = useState(false);
  const [custodyBatch, setCustodyBatch] = useState<BatchData | null>(null);
  const [custodyRecords, setCustodyRecords] = useState<CustodyRecord[]>([]);
  const [recipientAddr, setRecipientAddr] = useState("");
  const [nextStage, setNextStage] = useState<BatchStage>(BatchStage.Distributed);
  const [transferNote, setTransferNote] = useState("");
  const [transferring, setTransferring] = useState(false);

  // Verify & Scan
  const [verifyInputId, setVerifyInputId] = useState("PT-2026-0001");
  const [scanLocation, setScanLocation] = useState("");
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [simulatingScan, setSimulatingScan] = useState(false);
  const [loggingScan, setLoggingScan] = useState(false);
  const [verifiedBatch, setVerifiedBatch] = useState<BatchData | null>(null);
  const [verifiedCustody, setVerifiedCustody] = useState<CustodyRecord[]>([]);
  const [verifiedScans, setVerifiedScans] = useState<ScanRecord[]>([]);
  const [lastScanAlert, setLastScanAlert] = useState<boolean | null>(null);
  const [verifyError, setVerifyError] = useState<{
    batchId: string;
    message: string;
    isNotFound: boolean;
  } | null>(null);
  const [lastVerifyTxHash, setLastVerifyTxHash] = useState<string | null>(null);
  const [recentScans, setRecentScans] = useState<string[]>([]);
  const verifyQrWrapperRef = useRef<HTMLDivElement | null>(null);
  const hasDeepLinkRef = useRef(false);
  const deepLinkTriggeredRef = useRef(false);

  const pushRecentScan = useCallback((batchId: string) => {
    const clean = batchId.trim();
    if (!clean) return;
    setRecentScans((prev) => {
      const next = [clean, ...prev.filter((id) => id !== clean)].slice(
        0,
        MAX_RECENT_SCANS
      );
      try {
        window.localStorage.setItem(
          RECENT_SCANS_STORAGE_KEY,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage quota / privacy mode errors
      }
      return next;
    });
  }, []);

  const clearRecentScans = useCallback(() => {
    setRecentScans([]);
    try {
      window.localStorage.removeItem(RECENT_SCANS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const isWrongChain =
    wallet !== null &&
    TARGET_CHAIN_ID > 0 &&
    wallet.chainId !== TARGET_CHAIN_ID;

  const visibleTabs = useMemo(() => {
    const all: Array<{
      key: TabKey;
      label: string;
      mobileLabel: string;
      icon: typeof Factory;
    }> = [
      {
        key: "verify",
        label: "Verify & Scan",
        mobileLabel: "Verify",
        icon: ScanLine,
      },
      {
        key: "custody",
        label: "Transfer Custody",
        mobileLabel: "Transfer",
        icon: Truck,
      },
      {
        key: "manufacturer",
        label: "Manufacture & Admin",
        mobileLabel: "Admin",
        icon: Factory,
      },
    ];
    if (role === "ADMIN") return all;
    if (role === "SUPPLY_CHAIN") return all.filter((t) => t.key !== "manufacturer");
    return all.filter((t) => t.key === "verify");
  }, [role]);

  useEffect(() => {
    let cancelled = false;
    const loadSession = async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          role?: AppRole;
          relayerEnabled?: boolean;
        };
        if (cancelled) return;
        if (data.role) {
          setRole(data.role);
          if (!hasDeepLinkRef.current) {
            if (data.role === "ADMIN") setActiveTab("manufacturer");
            else if (data.role === "SUPPLY_CHAIN") setActiveTab("custody");
          }
        }
        setRelayerEnabled(Boolean(data.relayerEnabled));
      } catch {
        // Default safely to VERIFIER
      }
    };
    void loadSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuthSuccess = useCallback((nextRole: AppRole) => {
    setRole(nextRole);
    setBanner({
      tone: "success",
      title: `Signed in as ${ROLE_META[nextRole].label}`,
      detail:
        nextRole === "ADMIN"
          ? "Full access unlocked: Manufacture & Admin, Transfer Custody, and Verify & Scan."
          : nextRole === "SUPPLY_CHAIN"
            ? "Access unlocked: Transfer Custody and Verify & Scan."
            : "Switched to Public Verifier mode.",
    });
    if (nextRole === "ADMIN") setActiveTab("manufacturer");
    else if (nextRole === "SUPPLY_CHAIN") setActiveTab("custody");
    else setActiveTab("verify");
  }, []);

  const handleLogout = useCallback(async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setRole("VERIFIER");
      setActiveTab("verify");
      setLoggingOut(false);
      setBanner({
        tone: "info",
        title: "Signed out",
        detail: "Returned to Public Verifier mode.",
      });
    }
  }, []);

  const refreshRegistry = useCallback(async () => {
    if (!configured) return;
    setLoadingRegistry(true);
    try {
      const ids = await fetchAllBatchIds();
      setBatchIds(ids);
      setQrBatchId((prev) => prev || (ids.length > 0 ? ids[ids.length - 1] : ""));
    } catch {
      // Diagnostic logged by withReadContract
    } finally {
      setLoadingRegistry(false);
    }
  }, [configured]);

  const syncWallet = useCallback(
    async (address: string): Promise<string | undefined> => {
      const ethereum = getEthereumProvider();
      if (!ethereum) return undefined;
      const chainHex = (await ethereum.request({
        method: "eth_chainId",
      })) as string;
      const chainId = Number.parseInt(chainHex, 16);
      const roles = await readWalletRoles(address);
      setWallet({
        address,
        chainId,
        isRegulator: roles.isRegulator,
        isVerifiedManufacturer: roles.isVerifiedManufacturer,
        regulatorAddress: roles.regulatorAddress,
      });
      if (roles.error) {
        setBanner({
          tone: "warning",
          title: "Could not load contract roles",
          detail: roles.error,
        });
      }
      return roles.error;
    },
    []
  );

  const handleSwitchChain = useCallback(async () => {
    try {
      await switchToTargetNetwork();
      if (wallet) await syncWallet(wallet.address);
    } catch (err) {
      setBanner({
        tone: "error",
        title: "Could not switch network",
        detail: extractErrorMessage(err),
      });
    }
  }, [syncWallet, wallet]);

  const walletAddressRef = useRef<string | null>(null);
  useEffect(() => {
    walletAddressRef.current = wallet?.address ?? null;
  }, [wallet?.address]);

  useEffect(() => {
    const ethereum = getEthereumProvider();
    let cancelled = false;

    const init = async () => {
      if (configured) await refreshRegistry();
      if (!ethereum) return;
      try {
        const accounts = (await ethereum.request({
          method: "eth_accounts",
        })) as string[];
        if (!cancelled && accounts.length > 0) {
          await syncWallet(accounts[0]);
        }
      } catch {
        // Ignore silent check errors
      }
    };

    void init();

    if (!ethereum?.on) {
      return () => {
        cancelled = true;
      };
    }

    const onAccountsChanged = (...args: unknown[]) => {
      const list = Array.isArray(args[0]) ? (args[0] as string[]) : [];
      if (list.length === 0) setWallet(null);
      else {
        void syncWallet(list[0]).catch((err) => {
          setBanner({
            tone: "error",
            title: "Wallet sync failed",
            detail: extractErrorMessage(err),
          });
        });
      }
    };

    const onChainChanged = () => {
      if (walletAddressRef.current) {
        void syncWallet(walletAddressRef.current)
          .then((roleError) => {
            if (!roleError) {
              setBanner(null);
              void refreshRegistry();
            }
          })
          .catch((err) => {
            setBanner({
              tone: "error",
              title: "Network sync failed",
              detail: extractErrorMessage(err),
            });
          });
      } else {
        void init();
      }
    };

    ethereum.on("accountsChanged", onAccountsChanged);
    ethereum.on("chainChanged", onChainChanged);

    return () => {
      cancelled = true;
      ethereum.removeListener?.("accountsChanged", onAccountsChanged);
      ethereum.removeListener?.("chainChanged", onChainChanged);
    };
  }, [configured, refreshRegistry, syncWallet]);

  const loadBatchForCustody = useCallback(async (id: string) => {
    const trimmed = id.trim();
    if (!trimmed) return;
    setCustodyLoading(true);
    setBanner(null);
    try {
      const bundle = await fetchBatchBundle(trimmed);
      setCustodyBatch(bundle.batch);
      setCustodyRecords(bundle.custody);
      setCustodyLookupId(trimmed);
      const allowed = getAllowedNextStages(bundle.batch.stage);
      if (allowed.length > 0) setNextStage(allowed[0]);
    } catch (err) {
      setCustodyBatch(null);
      setCustodyRecords([]);
      setBanner({
        tone: "error",
        title: "Batch lookup failed",
        detail: extractErrorMessage(err),
      });
    } finally {
      setCustodyLoading(false);
    }
  }, []);

  const loadBatchForVerify = useCallback(
    async (id: string, preserveAlert = false) => {
      const trimmed = parseBatchQrPayload(id);
      if (!trimmed) return;
      setVerifyLoading(true);
      setVerifyError(null);
      if (!preserveAlert) {
        setLastScanAlert(null);
        setLastVerifyTxHash(null);
      }
      try {
        const bundle = await fetchBatchBundle(trimmed);
        setVerifyInputId(trimmed);
        setVerifiedBatch(bundle.batch);
        setVerifiedCustody(bundle.custody);
        setVerifiedScans(bundle.scans);
        setVerifyError(null);
        pushRecentScan(trimmed);
        if (
          bundle.batch.counterfeitFlagged ||
          bundle.batch.stage === BatchStage.Recalled
        ) {
          triggerAlertHaptic();
        }
      } catch (err) {
        const message = extractErrorMessage(err);
        const lower = message.toLowerCase();
        const isNotFound =
          lower.includes("not found") ||
          lower.includes("does not exist") ||
          lower.includes("no batch");
        setVerifyInputId(trimmed);
        setVerifiedBatch(null);
        setVerifiedCustody([]);
        setVerifiedScans([]);
        setVerifyError({ batchId: trimmed, message, isNotFound });
        triggerAlertHaptic();
        setBanner({
          tone: "error",
          title: isNotFound ? "Unverified batch" : "Verification failed",
          detail: message,
        });
      } finally {
        setVerifyLoading(false);
      }
    },
    [pushRecentScan]
  );

  // Hydrate session-local Recent Scans from localStorage
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      await Promise.resolve();
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(RECENT_SCANS_STORAGE_KEY);
        if (!raw) return;
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed
            .filter(
              (item): item is string =>
                typeof item === "string" && item.trim().length > 0
            )
            .slice(0, MAX_RECENT_SCANS);
          if (!cancelled && valid.length > 0) setRecentScans(valid);
        }
      } catch {
        // Ignore storage errors
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  // Direct deep-link QR verification (/?batch=PT-2026-0001)
  useEffect(() => {
    if (deepLinkTriggeredRef.current || !configured) return;
    let cancelled = false;
    let batchParam = "";
    try {
      const params = new URLSearchParams(window.location.search);
      batchParam = params.get("batch")?.trim() ?? "";
    } catch {
      return;
    }
    if (!batchParam) return;
    hasDeepLinkRef.current = true;

    const verifyFromLink = async () => {
      await Promise.resolve();
      if (cancelled || deepLinkTriggeredRef.current) return;
      deepLinkTriggeredRef.current = true;
      setActiveTab("verify");
      setVerifyInputId(batchParam);
      await loadBatchForVerify(batchParam);
    };
    void verifyFromLink();
    return () => {
      cancelled = true;
    };
  }, [configured, loadBatchForVerify]);

  const handleSimulateScan = useCallback(async () => {
    const targetId = parseBatchQrPayload(verifyInputId) || "PT-2026-0001";
    setVerifyInputId(targetId);
    setSimulatingScan(true);
    setBanner(null);
    await new Promise((resolve) => setTimeout(resolve, 1250));
    await loadBatchForVerify(targetId);
    setSimulatingScan(false);
  }, [loadBatchForVerify, verifyInputId]);

  const handleQrDecoded = useCallback(
    (parsedId: string, source: "camera" | "image") => {
      setVerifyInputId(parsedId);
      setBanner({
        tone: "info",
        title: source === "camera" ? "QR code scanned" : "QR image decoded",
        detail: `Loaded batch ${parsedId}`,
      });
      if (configured) void loadBatchForVerify(parsedId);
    },
    [configured, loadBatchForVerify]
  );

  const handleRegisterBatch = async (e: FormEvent) => {
    e.preventDefault();
    const id = newBatchId.trim();
    const drug = drugName.trim();
    const mfg = manufacturerName.trim();
    const qty = Number(quantity);

    if (!id || !drug || !mfg) {
      setBanner({
        tone: "warning",
        title: "Missing batch details",
        detail: "Fill in Batch ID, Drug Name, and Manufacturer Name.",
      });
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      setBanner({
        tone: "warning",
        title: "Invalid quantity",
        detail: "Quantity must be a positive whole number.",
      });
      return;
    }
    if (!expiryDate) {
      setBanner({
        tone: "warning",
        title: "Expiry date required",
        detail: "Select a future expiration date for this batch.",
      });
      return;
    }

    const expiryUnix = Math.floor(
      new Date(`${expiryDate}T23:59:59Z`).getTime() / 1000
    );
    if (!Number.isFinite(expiryUnix) || expiryUnix <= Math.floor(Date.now() / 1000)) {
      setBanner({
        tone: "warning",
        title: "Invalid expiry date",
        detail: "Expiration date must be in the future.",
      });
      return;
    }

    setRegistering(true);
    setBanner(null);
    try {
      const res = await fetch("/api/batches/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: id,
          drugName: drug,
          manufacturerName: mfg,
          quantity: qty,
          expiryDate: expiryUnix,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        txHash?: string;
        error?: string;
        fallbackWallet?: boolean;
      };

      if (res.ok && data.ok) {
        setQrBatchId(id);
        setNewBatchId("");
        setDrugName("");
        setBanner({
          tone: "success",
          title: "Batch registered",
          detail: `Batch ${id} is now anchored on Sepolia.`,
          txHash: data.txHash,
          relayed: true,
        });
        await refreshRegistry();
        return;
      }

      if (!data.fallbackWallet) {
        setBanner({
          tone: "error",
          title: "Registration failed",
          detail: data.error || "Unable to register batch.",
        });
        return;
      }

      const { contract, address } = await getWriteContract();
      const tx = await contract.registerBatch(
        id,
        drug,
        mfg,
        BigInt(qty),
        BigInt(expiryUnix)
      );
      setBanner({
        tone: "info",
        title: "Submitting transaction",
        detail: `Registering ${id} (${drug}) via wallet`,
        txHash: tx.hash,
      });
      await tx.wait();
      setQrBatchId(id);
      setNewBatchId("");
      setDrugName("");
      setBanner({
        tone: "success",
        title: "Batch registered",
        detail: `Batch ${id} is now anchored on Sepolia.`,
        txHash: tx.hash,
      });
      await syncWallet(address);
      await refreshRegistry();
    } catch (err) {
      setBanner({
        tone: "error",
        title: "Registration failed",
        detail: extractErrorMessage(err),
      });
    } finally {
      setRegistering(false);
    }
  };

  const handleRecallBatch = async (e: FormEvent) => {
    e.preventDefault();
    const id = recallBatchId.trim();
    const reason = recallReason.trim() || "Emergency recall issued by Admin";
    if (!id) {
      setBanner({
        tone: "warning",
        title: "Batch ID required",
        detail: "Enter the batch ID to recall.",
      });
      return;
    }

    setRecalling(true);
    setBanner(null);
    try {
      const res = await fetch("/api/batches/recall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId: id, reason }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        txHash?: string;
        error?: string;
        fallbackWallet?: boolean;
      };

      if (res.ok && data.ok) {
        setBanner({
          tone: "warning",
          title: "Batch recalled",
          detail: `Batch ${id} has been permanently recalled.`,
          txHash: data.txHash,
          relayed: true,
        });
        setRecallBatchId("");
        setRecallReason("");
        if (custodyBatch?.batchId === id) void loadBatchForCustody(id);
        if (verifiedBatch?.batchId === id) void loadBatchForVerify(id);
        return;
      }

      if (!data.fallbackWallet) {
        setBanner({
          tone: "error",
          title: "Recall failed",
          detail: data.error || "Unable to recall batch.",
        });
        return;
      }

      const { contract } = await getWriteContract();
      const tx = await contract.recallBatch(id, reason);
      await tx.wait();
      setBanner({
        tone: "warning",
        title: "Batch recalled",
        detail: `Batch ${id} has been permanently recalled.`,
        txHash: tx.hash,
      });
      setRecallBatchId("");
      setRecallReason("");
      if (custodyBatch?.batchId === id) void loadBatchForCustody(id);
      if (verifiedBatch?.batchId === id) void loadBatchForVerify(id);
    } catch (err) {
      setBanner({
        tone: "error",
        title: "Recall failed",
        detail: extractErrorMessage(err),
      });
    } finally {
      setRecalling(false);
    }
  };

  const handleTransferCustody = async (e: FormEvent) => {
    e.preventDefault();
    if (!custodyBatch) return;

    const to = recipientAddr.trim();
    if (!isAddress(to)) {
      setBanner({
        tone: "warning",
        title: "Invalid recipient address",
        detail: "Enter a valid 0x wallet address for the next custodian.",
      });
      return;
    }

    const note = transferNote.trim() || `Transferred to ${STAGE_LABELS[nextStage]}`;
    setTransferring(true);
    setBanner(null);
    try {
      const res = await fetch("/api/batches/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: custodyBatch.batchId,
          to,
          nextStage,
          note,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        txHash?: string;
        error?: string;
        fallbackWallet?: boolean;
      };

      if (res.ok && data.ok) {
        setRecipientAddr("");
        setTransferNote("");
        setBanner({
          tone: "success",
          title: "Custody transferred",
          detail: `${custodyBatch.batchId} handed over to ${shortenAddress(to)} (${STAGE_LABELS[nextStage]}).`,
          txHash: data.txHash,
          relayed: true,
        });
        await loadBatchForCustody(custodyBatch.batchId);
        return;
      }

      if (!data.fallbackWallet) {
        setBanner({
          tone: "error",
          title: "Transfer failed",
          detail: data.error || "Unable to transfer custody.",
        });
        return;
      }

      const { contract } = await getWriteContract();
      const tx = await contract.transferCustody(
        custodyBatch.batchId,
        to,
        nextStage,
        note
      );
      setBanner({
        tone: "info",
        title: "Submitting transfer",
        detail: `${custodyBatch.batchId} → ${STAGE_LABELS[nextStage]}`,
        txHash: tx.hash,
      });
      await tx.wait();
      setRecipientAddr("");
      setTransferNote("");
      setBanner({
        tone: "success",
        title: "Custody transferred",
        detail: `${custodyBatch.batchId} handed over to ${shortenAddress(to)} (${STAGE_LABELS[nextStage]}).`,
        txHash: tx.hash,
      });
      await loadBatchForCustody(custodyBatch.batchId);
    } catch (err) {
      setBanner({
        tone: "error",
        title: "Transfer failed",
        detail: extractErrorMessage(err),
      });
    } finally {
      setTransferring(false);
    }
  };

  const handleLogScan = async () => {
    const id = parseBatchQrPayload(verifyInputId);
    if (!id) {
      setBanner({
        tone: "warning",
        title: "Batch ID required",
        detail: "Scan a QR code or enter a Batch ID first.",
      });
      return;
    }

    const location = scanLocation.trim() || "Public verification checkpoint";
    setLoggingScan(true);
    setBanner(null);
    try {
      const res = await fetch("/api/batches/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId: id, location }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        txHash?: string;
        counterfeitAlert?: boolean;
        error?: string;
        fallbackWallet?: boolean;
      };

      if (res.ok && data.ok) {
        const alertTriggered = Boolean(data.counterfeitAlert);
        setLastScanAlert(alertTriggered);
        setLastVerifyTxHash(data.txHash || null);
        if (alertTriggered) triggerAlertHaptic();
        await loadBatchForVerify(id, true);
        setBanner(
          alertTriggered
            ? {
                tone: "error",
                title: "Counterfeit alert triggered",
                detail: `Batch ${id} was scanned again after dispensing.`,
                txHash: data.txHash,
                relayed: true,
              }
            : {
                tone: "success",
                title: "Scan recorded",
                detail: `Verification scan logged for ${id} at ${location}.`,
                txHash: data.txHash,
                relayed: true,
              }
        );
        return;
      }

      if (!data.fallbackWallet) {
        setBanner({
          tone: "error",
          title: "Scan failed",
          detail: data.error || "Unable to log scan.",
        });
        return;
      }

      const { contract } = await getWriteContract();
      const tx = await contract.logScan(id, location);
      setBanner({
        tone: "info",
        title: "Submitting scan",
        detail: `Recording scan for ${id}`,
        txHash: tx.hash,
      });
      const receipt = await tx.wait();

      let alertTriggered = false;
      if (receipt && Array.isArray(receipt.logs)) {
        for (const log of receipt.logs) {
          try {
            const parsed = contract.interface.parseLog({
              topics: Array.from(log.topics),
              data: log.data,
            });
            if (parsed?.name === "CounterfeitAlert") {
              alertTriggered = true;
              break;
            }
          } catch {
            // Skip unrelated logs
          }
        }
      }

      setLastScanAlert(alertTriggered);
      setLastVerifyTxHash(tx.hash || null);
      if (alertTriggered) triggerAlertHaptic();
      await loadBatchForVerify(id, true);
      setBanner(
        alertTriggered
          ? {
              tone: "error",
              title: "Counterfeit alert triggered",
              detail: `Batch ${id} was scanned again after dispensing.`,
              txHash: tx.hash,
            }
          : {
              tone: "success",
              title: "Scan recorded",
              detail: `Verification scan logged for ${id} at ${location}.`,
              txHash: tx.hash,
            }
      );
    } catch (err) {
      setBanner({
        tone: "error",
        title: "Scan failed",
        detail: extractErrorMessage(err),
      });
    } finally {
      setLoggingScan(false);
    }
  };

  const qrPayload = useMemo(
    () => (qrBatchId.trim() ? buildBatchDeepLink(qrBatchId) : ""),
    [qrBatchId]
  );

  const handleDownloadQrPng = () => {
    const canvas = qrCanvasWrapperRef.current?.querySelector("canvas");
    if (!canvas || !qrBatchId.trim()) return;
    downloadQrLabelPng({
      qrCanvas: canvas,
      batchId: qrBatchId.trim(),
      statusLabel: "Registered",
      statusTone: "neutral",
    });
  };

  const handleDownloadVerifiedQrLabel = () => {
    const canvas = verifyQrWrapperRef.current?.querySelector("canvas");
    if (!canvas || !verifiedBatch) return;
    const { statusLabel, statusTone } = getVerifyLabelMeta(
      verifiedBatch,
      lastScanAlert
    );
    downloadQrLabelPng({
      qrCanvas: canvas,
      batchId: verifiedBatch.batchId,
      statusLabel,
      statusTone,
      drugName: verifiedBatch.drugName,
    });
  };

  const handleCopyBatchId = async () => {
    if (!qrBatchId.trim()) return;
    try {
      await navigator.clipboard.writeText(qrBatchId.trim());
      setCopiedQr(true);
      setTimeout(() => setCopiedQr(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const allowedStages = custodyBatch
    ? getAllowedNextStages(custodyBatch.stage)
    : [];
  const isCurrentCustodian =
    wallet !== null &&
    custodyBatch !== null &&
    wallet.address.toLowerCase() === custodyBatch.currentCustodian.toLowerCase();

  const currentRoleMeta = ROLE_META[role];

  const kpiIndexed = batchIds.length;
  const kpiCounterfeits = verifiedBatch
    ? verifiedBatch.counterfeitFlagged || lastScanAlert
      ? Math.max(1, verifiedBatch.postDispenseScanCount - 1)
      : 0
    : 0;
  const kpiIntegrity = verifiedBatch
    ? verifiedBatch.counterfeitFlagged || lastScanAlert
      ? {
          label: "Counterfeit",
          sub: "Duplicate scan detected",
          color: "text-rose-400",
        }
      : verifiedBatch.stage === BatchStage.Recalled
        ? {
            label: "Recalled",
            sub: "Locked by regulator",
            color: "text-rose-400",
          }
        : {
            label: "Verified",
            sub: `${verifiedCustody.length} custody hops`,
            color: "text-emerald-400",
          }
    : {
        label: "Ready",
        sub: "Connected to Sepolia",
        color: "text-sky-300",
      };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-hidden pb-24 text-slate-100 sm:pb-16">
        <div className="relative z-10 mx-auto max-w-6xl px-4 pt-4 sm:px-6 sm:pt-5">
          {/* Clean Floating Frosted Navbar (NO raw hex wallet or contract pills) */}
          <header className="glass-2026 sticky top-3 z-30 flex items-center justify-between gap-2 rounded-full px-4 py-2 sm:gap-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-lg shadow-indigo-500/25">
                <ShieldCheck className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-white sm:text-base">
                  PharmaTrace
                </p>
                <p className="hidden truncate text-[11px] text-slate-400 sm:block">
                  Supply verification
                </p>
              </div>
            </div>

            {/* Desktop Pill Tabs with layoutId="navPill" */}
            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.04] p-1 lg:flex"
            >
              {visibleTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`relative flex min-h-[36px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? "text-slate-950"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="navPill"
                        transition={SPRING_NAV}
                        className="absolute inset-0 rounded-full bg-white shadow-sm"
                      />
                    ) : null}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Right: Role Badge + Access / Sign out */}
            <div className="flex shrink-0 items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${currentRoleMeta.pill}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${currentRoleMeta.dot}`} />
                <span className="hidden sm:inline">{currentRoleMeta.label}</span>
                <span className="sm:hidden">{currentRoleMeta.shortLabel}</span>
              </span>

              {role === "VERIFIER" ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-slate-100"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Access
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => void handleLogout()}
                  disabled={loggingOut}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-rose-400/40 hover:text-rose-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </motion.button>
              )}
            </div>
          </header>

          <main className="mt-7 space-y-6 sm:mt-9">
            {/* Editorial Headline */}
            <div className="space-y-2 px-1">
              <p className="text-xs font-medium text-indigo-300">
                Ethereum Sepolia · Chain{" "}
                <span className="font-mono">{TARGET_CHAIN_ID}</span>
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-4xl">
                {activeTab === "verify"
                  ? "Verify medicine authenticity in seconds"
                  : activeTab === "custody"
                    ? "Track every supply-chain handover"
                    : "Issue, label, and recall batches"}
              </h1>
              <p className="max-w-2xl text-sm text-slate-400">
                {activeTab === "verify" ? (
                  <>
                    No wallet or account required. Scan a package QR code or
                    inspect sample batch{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyInputId("PT-2026-0001");
                        void loadBatchForVerify("PT-2026-0001");
                      }}
                      className="font-mono font-semibold text-sky-300 underline-offset-2 hover:underline"
                    >
                      PT-2026-0001
                    </button>
                    .
                  </>
                ) : activeTab === "custody"
                  ? "Inspect immutable custody checkpoints and record verified transfers."
                  : "Register new batches, export QR labels, or trigger an emergency recall."}
              </p>
            </div>

            {/* Tablet Navigation Bar */}
            <nav
              aria-label="Tablet navigation"
              className="glass-2026 hidden items-center gap-1 rounded-full p-1.5 sm:flex lg:hidden"
            >
              {visibleTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`relative flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-full px-3 text-xs font-semibold transition-colors ${
                      isActive ? "text-slate-950" : "text-slate-300 hover:text-white"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="navPillTablet"
                        transition={SPRING_NAV}
                        className="absolute inset-0 rounded-full bg-white shadow-sm"
                      />
                    ) : null}
                    <span className="relative z-10 inline-flex items-center gap-2">
                      <Icon className="h-4 w-4" />
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Wrong Chain Notice */}
            {isWrongChain ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-amber-500/12 px-4 py-3 text-xs text-amber-100">
                <span>
                  Connected wallet is on the wrong network. Switch to{" "}
                  <strong>{TARGET_CHAIN_NAME}</strong> ({TARGET_CHAIN_ID}).
                </span>
                <button
                  type="button"
                  onClick={handleSwitchChain}
                  className="min-h-[36px] rounded-full bg-amber-400 px-3.5 text-xs font-semibold text-slate-950 hover:bg-amber-300"
                >
                  Switch network
                </button>
              </div>
            ) : null}

            <NoticeBanner banner={banner} onDismiss={() => setBanner(null)} />

            {/* Smooth Blur-Fade + Lift Tab Content */}
            <AnimatePresence mode="wait">
              {/* VERIFY & SCAN */}
              {activeTab === "verify" ? (
                <ViewTransition key="view-verify" className="space-y-6">
                  {/* KPI Row */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <FloatingPane delay={0} amplitude={3.5} duration={6.5}>
                      <div className="glass-2026 flex h-full flex-col justify-between gap-3 rounded-3xl p-5 sm:p-6">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-slate-400">
                            Indexed batches
                          </span>
                          <Activity className="h-4 w-4 text-sky-300" />
                        </div>
                        <div>
                          <p className="font-mono text-3xl font-bold tracking-tight text-white">
                            <AnimatedCounter value={kpiIndexed} />
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Live on Ethereum Sepolia
                          </p>
                        </div>
                      </div>
                    </FloatingPane>

                    <FloatingPane delay={0.6} amplitude={4} duration={7.2}>
                      <div className="glass-2026 flex h-full flex-col justify-between gap-3 rounded-3xl p-5 sm:p-6">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-slate-400">
                            Integrity status
                          </span>
                          <ShieldCheck className="h-4 w-4 text-emerald-400" />
                        </div>
                        <div>
                          <p className={`text-2xl font-bold tracking-tight ${kpiIntegrity.color}`}>
                            {kpiIntegrity.label}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {kpiIntegrity.sub}
                          </p>
                        </div>
                      </div>
                    </FloatingPane>

                    <FloatingPane delay={1.1} amplitude={3.5} duration={7.8}>
                      <div className="glass-2026 flex h-full flex-col justify-between gap-3 rounded-3xl p-5 sm:p-6">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-slate-400">
                            Counterfeits flagged
                          </span>
                          <ShieldAlert className="h-4 w-4 text-rose-400" />
                        </div>
                        <div>
                          <p className="font-mono text-3xl font-bold tracking-tight text-white">
                            <AnimatedCounter value={kpiCounterfeits} />
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {kpiCounterfeits > 0
                              ? "Post-dispense alert active"
                              : "No duplicate scans detected"}
                          </p>
                        </div>
                      </div>
                    </FloatingPane>
                  </div>

                  {/* Main Verification Split */}
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    <FloatingPane
                      delay={0.3}
                      amplitude={4}
                      duration={7.4}
                      className="lg:col-span-5"
                    >
                      <section className="glass-2026 h-full space-y-4 rounded-3xl p-6">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-base font-bold text-white">
                            Verify &amp; scan
                          </h2>
                          <button
                            type="button"
                            onClick={() => setVerifyInputId("PT-2026-0001")}
                            className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 font-mono text-[11px] font-medium text-sky-300 transition hover:bg-white/10"
                          >
                            PT-2026-0001
                          </button>
                        </div>

                        <QrLaserScan
                          scanning={simulatingScan}
                          batchId={verifyInputId || "PT-2026-0001"}
                        />

                        <motion.button
                          type="button"
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => void handleSimulateScan()}
                          disabled={simulatingScan || !configured}
                          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-slate-950 shadow-lg transition hover:bg-slate-100 disabled:opacity-50"
                        >
                          {simulatingScan ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <ScanLine className="h-4 w-4" />
                          )}
                          {simulatingScan ? "Scanning Sepolia..." : "Simulate QR Scan"}
                        </motion.button>

                        <QrScannerPanel onDecoded={handleQrDecoded} />

                        <div className="space-y-3 border-t border-white/[0.08] pt-4">
                          <input
                            id="verifyBatchId"
                            type="text"
                            value={verifyInputId}
                            onChange={(e) => setVerifyInputId(e.target.value)}
                            placeholder="PT-2026-0001"
                            className="input-2026 min-h-[44px] w-full rounded-full px-4 font-mono text-sm outline-none focus:border-indigo-400"
                          />
                          <div className="relative">
                            <MapPin className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                            <input
                              id="scanLocation"
                              type="text"
                              value={scanLocation}
                              onChange={(e) => setScanLocation(e.target.value)}
                              placeholder="Scan location (optional)"
                              className="input-2026 min-h-[44px] w-full rounded-full pl-10 pr-4 text-sm outline-none focus:border-indigo-400"
                            />
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              onClick={() => void loadBatchForVerify(verifyInputId)}
                              disabled={
                                verifyLoading || !configured || !verifyInputId.trim()
                              }
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-4 text-xs font-semibold text-white transition hover:bg-white/10 disabled:opacity-50"
                            >
                              {verifyLoading ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Search className="h-3.5 w-3.5 text-sky-300" />
                              )}
                              Verify
                            </motion.button>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              onClick={() => void handleLogScan()}
                              disabled={
                                loggingScan || !configured || !verifyInputId.trim()
                              }
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-emerald-500 px-4 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                            >
                              {loggingScan ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <ShieldCheck className="h-3.5 w-3.5" />
                              )}
                              Log scan
                            </motion.button>
                          </div>
                        </div>

                        {recentScans.length > 0 ? (
                          <div className="space-y-2 border-t border-white/[0.08] pt-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                                <History className="h-3.5 w-3.5 text-sky-300" />
                                Recent Scans
                              </span>
                              <button
                                type="button"
                                onClick={clearRecentScans}
                                className="text-[11px] text-slate-500 transition hover:text-slate-300"
                              >
                                Clear
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {recentScans.map((id) => {
                                const isActive =
                                  verifiedBatch?.batchId === id;
                                return (
                                  <button
                                    key={id}
                                    type="button"
                                    onClick={() => {
                                      setVerifyInputId(id);
                                      void loadBatchForVerify(id);
                                    }}
                                    className={`inline-flex min-h-[30px] items-center rounded-full border px-2.5 font-mono text-[11px] transition ${
                                      isActive
                                        ? "border-sky-400/45 bg-sky-500/15 text-sky-200"
                                        : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/20 hover:bg-white/[0.08]"
                                    }`}
                                  >
                                    {id}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}
                      </section>
                    </FloatingPane>

                    <FloatingPane
                      delay={0.85}
                      amplitude={4}
                      duration={8}
                      className="lg:col-span-7"
                    >
                      <section className="glass-2026 h-full space-y-5 rounded-3xl p-6">
                        {!verifiedBatch ? (
                          verifyError ? (
                            <motion.div
                              key={`unverified-${verifyError.batchId}`}
                              initial={{ opacity: 0, x: 0 }}
                              animate={{
                                opacity: 1,
                                x: [0, -6, 6, -4, 4, 0],
                              }}
                              transition={{
                                opacity: { duration: 0.2 },
                                x: { duration: 0.4, ease: "easeOut" },
                              }}
                              className="flex min-h-[340px] flex-col items-center justify-center gap-4 text-center"
                            >
                              <div className="alert-rose-pulse w-full max-w-md rounded-2xl border border-rose-400/70 bg-rose-500/12 p-5 text-left text-rose-100">
                                <div className="flex items-start gap-3">
                                  <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" />
                                  <div className="min-w-0">
                                    <p className="text-sm font-bold text-rose-200 sm:text-base">
                                      Unverified / Potential Counterfeit
                                    </p>
                                    <p className="mt-1 font-mono text-xs text-rose-200/90">
                                      Batch: {verifyError.batchId}
                                    </p>
                                    <p className="mt-1.5 text-xs text-rose-200/80">
                                      {verifyError.isNotFound
                                        ? "This batch ID does not exist on the PharmaTrace Sepolia contract. Do not dispense until verified with the manufacturer."
                                        : verifyError.message}
                                    </p>
                                  </div>
                                </div>
                              </div>
                              <a
                                href={getExplorerContractUrl()}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 transition hover:text-sky-300"
                              >
                                View On-Chain Proof
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </motion.div>
                          ) : (
                            <div className="flex min-h-[380px] flex-col items-center justify-center gap-3 text-center">
                              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] text-indigo-300">
                                <ShieldCheck className="h-7 w-7" />
                              </div>
                              <div>
                                <p className="text-base font-semibold text-white">
                                  Ready to verify
                                </p>
                                <p className="mt-1 max-w-xs text-xs text-slate-400">
                                  Run a simulated scan or tap{" "}
                                  <strong className="text-slate-200">Verify</strong>{" "}
                                  to check{" "}
                                  <span className="font-mono text-sky-300">
                                    PT-2026-0001
                                  </span>{" "}
                                  on Sepolia.
                                </p>
                              </div>
                            </div>
                          )
                        ) : (
                          <>
                            <AnimatePresence mode="wait">
                              {verifiedBatch.counterfeitFlagged || lastScanAlert ? (
                                <motion.div
                                  key={`counterfeit-${verifiedBatch.batchId}`}
                                  initial={{ opacity: 0, x: 0 }}
                                  animate={{
                                    opacity: 1,
                                    x: [0, -6, 6, -4, 4, 0],
                                  }}
                                  exit={{ opacity: 0 }}
                                  transition={{
                                    opacity: { duration: 0.2 },
                                    x: { duration: 0.42, ease: "easeOut" },
                                  }}
                                  className="alert-rose-pulse flex items-start gap-3 rounded-2xl border border-rose-400/70 bg-rose-500/12 p-4 text-rose-100"
                                >
                                  <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" />
                                  <div>
                                    <p className="text-sm font-bold text-rose-200 sm:text-base">
                                      Counterfeit alert detected
                                    </p>
                                    <p className="mt-0.5 text-xs text-rose-200/85">
                                      This batch was scanned{" "}
                                      <span className="font-mono font-bold text-white">
                                        {verifiedBatch.postDispenseScanCount}
                                      </span>{" "}
                                      times after dispensing, indicating possible
                                      cloned packaging.
                                    </p>
                                  </div>
                                </motion.div>
                              ) : verifiedBatch.stage === BatchStage.Recalled ? (
                                <motion.div
                                  key={`recalled-${verifiedBatch.batchId}`}
                                  initial={{ opacity: 0, x: 0 }}
                                  animate={{
                                    opacity: 1,
                                    x: [0, -6, 6, -4, 4, 0],
                                  }}
                                  transition={{
                                    opacity: { duration: 0.2 },
                                    x: { duration: 0.42, ease: "easeOut" },
                                  }}
                                  className="alert-rose-pulse flex items-start gap-3 rounded-2xl border border-rose-400/70 bg-rose-500/12 p-4 text-rose-100"
                                >
                                  <Ban className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" />
                                  <div>
                                    <p className="text-sm font-bold text-rose-200 sm:text-base">
                                      Do Not Dispense — Recalled on Sepolia
                                    </p>
                                    <p className="mt-0.5 text-xs text-rose-200/85">
                                      Officially recalled by the regulator on-chain.
                                      Quarantine this unit immediately.
                                    </p>
                                  </div>
                                </motion.div>
                              ) : (
                                <motion.div
                                  key={`authentic-${verifiedBatch.batchId}`}
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  className="flex items-start gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-500/12 p-4 text-emerald-100"
                                >
                                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" />
                                  <div>
                                    <p className="text-sm font-bold text-emerald-200 sm:text-base">
                                      Authentic medicine verified
                                    </p>
                                    <p className="mt-0.5 text-xs text-emerald-200/85">
                                      {verifiedBatch.stage === BatchStage.Dispensed
                                        ? `Dispensed · Post-dispense scans: ${verifiedBatch.postDispenseScanCount}/1 allowed.`
                                        : `Active in ${STAGE_LABELS[verifiedBatch.stage]} stage with zero alerts.`}
                                    </p>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>

                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="font-mono text-xs text-sky-300">
                                  {verifiedBatch.batchId}
                                </p>
                                <h3 className="text-xl font-bold text-white">
                                  {verifiedBatch.drugName}
                                </h3>
                                <p className="text-xs text-slate-400">
                                  {verifiedBatch.manufacturerName}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <StageBadge stage={verifiedBatch.stage} />
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: 0.97 }}
                                  onClick={handleDownloadVerifiedQrLabel}
                                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 text-[11px] font-medium text-slate-200 transition hover:border-sky-400/35 hover:bg-white/10"
                                >
                                  <Download className="h-3.5 w-3.5 text-sky-300" />
                                  Download QR Label
                                </motion.button>
                                {/* Hidden QR source canvas for printable sticker export */}
                                <div ref={verifyQrWrapperRef} className="hidden" aria-hidden="true">
                                  <QRCodeCanvas
                                    value={buildBatchDeepLink(verifiedBatch.batchId)}
                                    size={360}
                                    level="M"
                                    marginSize={2}
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Expiry / Shelf-Life & Storage Condition Badges */}
                            {(() => {
                              const shelfLife = getShelfLifeMeta(verifiedBatch);
                              return (
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    title={shelfLife.title}
                                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${shelfLife.classes}`}
                                  >
                                    <Clock className="h-3 w-3" />
                                    {shelfLife.label}
                                  </span>
                                  <span
                                    title="Storage condition is not stored on-chain — displaying standard clinical guideline"
                                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-500/15 px-2.5 py-1 text-[11px] font-medium text-slate-200 ring-1 ring-white/12"
                                  >
                                    <Thermometer className="h-3 w-3 text-sky-300" />
                                    Standard Clinical Storage
                                  </span>
                                </div>
                              );
                            })()}

                            <StageStepper stage={verifiedBatch.stage} />

                            <div className="glass-2026-inset grid grid-cols-2 gap-3 rounded-2xl p-4 text-xs sm:grid-cols-4">
                              <div>
                                <p className="text-[11px] text-slate-400">Quantity</p>
                                <p className="mt-1 font-mono text-sm font-semibold text-white">
                                  {verifiedBatch.quantity}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] text-slate-400">Expiry</p>
                                <p className="mt-1 font-mono text-sm font-semibold text-white">
                                  {formatDateOnly(verifiedBatch.expiryDate)}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] text-slate-400">Total scans</p>
                                <p className="mt-1 font-mono text-sm font-semibold text-white">
                                  {verifiedBatch.totalScans}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] text-slate-400">Post-dispense</p>
                                <p
                                  className={`mt-1 font-mono text-sm font-semibold ${
                                    verifiedBatch.postDispenseScanCount > 1
                                      ? "text-rose-400"
                                      : "text-emerald-400"
                                  }`}
                                >
                                  {verifiedBatch.postDispenseScanCount}
                                </p>
                              </div>
                            </div>

                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between">
                                <h4 className="text-sm font-semibold text-white">
                                  Custody timeline
                                </h4>
                                <span className="font-mono text-xs text-slate-400">
                                  {verifiedCustody.length} nodes
                                </span>
                              </div>
                              <CustodyAccordion records={verifiedCustody} />
                            </div>

                            {verifiedScans.length > 0 ? (
                              <div className="space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-sm font-semibold text-white">
                                    Scan audit log
                                  </h4>
                                  <span className="font-mono text-xs text-slate-400">
                                    {verifiedScans.length}
                                  </span>
                                </div>
                                <ul className="space-y-2">
                                  {verifiedScans.map((scan, idx) => (
                                    <li
                                      key={`${scan.timestamp}-${idx}`}
                                      className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
                                        scan.flaggedCounterfeit
                                          ? "border-rose-400/35 bg-rose-500/10"
                                          : "border-white/[0.08] bg-white/[0.03]"
                                      }`}
                                    >
                                      <div className="flex flex-wrap items-center gap-2">
                                        <StageBadge stage={scan.stageAtScan} />
                                        <span className="text-slate-300">
                                          {scan.location || "Unspecified"}
                                        </span>
                                        {scan.flaggedCounterfeit ? (
                                          <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-semibold text-white">
                                            Alert
                                          </span>
                                        ) : null}
                                      </div>
                                      <span className="font-mono text-[11px] text-slate-400">
                                        {formatTimestamp(scan.timestamp)}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ) : null}

                            <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
                              <span className="text-[11px] text-slate-500">
                                Verified on Ethereum Sepolia
                              </span>
                              <a
                                href={
                                  (lastVerifyTxHash
                                    ? getExplorerTxUrl(lastVerifyTxHash)
                                    : null) ?? getExplorerContractUrl()
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-sky-300/90 transition hover:text-sky-200"
                              >
                                View On-Chain Proof
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          </>
                        )}
                      </section>
                    </FloatingPane>
                  </div>
                </ViewTransition>
              ) : null}

              {/* TRANSFER CUSTODY */}
              {activeTab === "custody" &&
              (role === "ADMIN" || role === "SUPPLY_CHAIN") ? (
                <ViewTransition key="view-custody" className="space-y-5">
                  <FloatingPane delay={0.15} amplitude={3.5} duration={7}>
                    <section className="glass-2026 space-y-4 rounded-3xl p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="flex items-center gap-2 text-base font-bold text-white">
                          <Truck className="h-5 w-5 text-sky-300" />
                          Locate batch
                        </h2>
                        <button
                          type="button"
                          onClick={() => void refreshRegistry()}
                          disabled={loadingRegistry || !configured}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${loadingRegistry ? "animate-spin" : ""}`}
                          />
                          <span className="font-mono">{batchIds.length}</span> batches
                        </button>
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void loadBatchForCustody(custodyLookupId);
                        }}
                        className="flex flex-col gap-2.5 sm:flex-row"
                      >
                        <div className="relative flex-1">
                          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                          <input
                            type="text"
                            value={custodyLookupId}
                            onChange={(e) => setCustodyLookupId(e.target.value)}
                            placeholder="PT-2026-0001"
                            className="input-2026 min-h-[44px] w-full rounded-full py-2.5 pl-10 pr-4 font-mono text-sm outline-none focus:border-indigo-400"
                          />
                        </div>
                        <motion.button
                          type="submit"
                          whileTap={{ scale: 0.97 }}
                          disabled={
                            custodyLoading || !configured || !custodyLookupId.trim()
                          }
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-slate-950 transition hover:bg-slate-100 disabled:opacity-50"
                        >
                          {custodyLoading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Search className="h-4 w-4" />
                          )}
                          Load batch
                        </motion.button>
                      </form>

                      {batchIds.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {batchIds.map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => void loadBatchForCustody(id)}
                              className={`min-h-[32px] rounded-full px-3 font-mono text-[11px] font-medium transition ${
                                custodyBatch?.batchId === id
                                  ? "bg-white text-slate-950"
                                  : "border border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/10"
                              }`}
                            >
                              {id}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </section>
                  </FloatingPane>

                  {custodyBatch ? (
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                      <FloatingPane
                        delay={0.5}
                        amplitude={4}
                        duration={7.4}
                        className="lg:col-span-7"
                      >
                        <section className="glass-2026 h-full space-y-5 rounded-3xl p-6">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="font-mono text-xs text-sky-300">
                                {custodyBatch.batchId}
                              </p>
                              <h3 className="text-xl font-bold text-white">
                                {custodyBatch.drugName}
                              </h3>
                              <p className="mt-0.5 text-xs text-slate-400">
                                {custodyBatch.manufacturerName} ·{" "}
                                <span className="font-mono">
                                  {custodyBatch.quantity}
                                </span>{" "}
                                units · Exp{" "}
                                <span className="font-mono">
                                  {formatDateOnly(custodyBatch.expiryDate)}
                                </span>
                              </p>
                            </div>
                            <StageBadge stage={custodyBatch.stage} />
                          </div>

                          <StageStepper stage={custodyBatch.stage} />

                          <div className="glass-2026-inset grid grid-cols-1 gap-3 rounded-2xl p-4 text-xs sm:grid-cols-2">
                            <div>
                              <p className="text-[11px] text-slate-400">
                                Current custodian
                              </p>
                              <p className="mt-1 font-mono font-semibold text-white">
                                {shortenAddress(custodyBatch.currentCustodian)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-slate-400">
                                Lifecycle rule
                              </p>
                              <p className="mt-1 text-slate-200">
                                {STAGE_DESCRIPTIONS[custodyBatch.stage]}
                              </p>
                            </div>
                          </div>

                          {allowedStages.length > 0 ? (
                            <form
                              onSubmit={handleTransferCustody}
                              className="space-y-3.5 border-t border-white/[0.08] pt-5"
                            >
                              {!relayerEnabled && wallet && !isCurrentCustodian ? (
                                <p className="rounded-xl border border-amber-400/35 bg-amber-500/12 px-3 py-2 text-xs text-amber-200">
                                  Connected wallet is not the current custodian.
                                </p>
                              ) : null}
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <input
                                  type="text"
                                  value={recipientAddr}
                                  onChange={(e) => setRecipientAddr(e.target.value)}
                                  placeholder="0x Recipient address"
                                  className="input-2026 min-h-[44px] w-full rounded-full px-4 font-mono text-xs outline-none focus:border-indigo-400"
                                  required
                                />
                                <select
                                  value={nextStage}
                                  onChange={(e) =>
                                    setNextStage(Number(e.target.value) as BatchStage)
                                  }
                                  className="input-2026 min-h-[44px] w-full rounded-full px-4 text-sm outline-none focus:border-indigo-400"
                                >
                                  {allowedStages.map((s) => (
                                    <option
                                      key={s}
                                      value={s}
                                      className="bg-slate-900"
                                    >
                                      {STAGE_LABELS[s]}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <input
                                type="text"
                                value={transferNote}
                                onChange={(e) => setTransferNote(e.target.value)}
                                placeholder="Handover note (e.g. Cold-chain verified 2–8°C)"
                                className="input-2026 min-h-[44px] w-full rounded-full px-4 text-sm outline-none focus:border-indigo-400"
                              />
                              <motion.button
                                type="submit"
                                whileTap={{ scale: 0.98 }}
                                disabled={transferring}
                                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-slate-950 transition hover:bg-slate-100 disabled:opacity-50"
                              >
                                {transferring ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <ArrowRight className="h-4 w-4" />
                                )}
                                Transfer to {STAGE_LABELS[nextStage]}
                              </motion.button>
                            </form>
                          ) : (
                            <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
                              <Lock className="mr-1.5 inline h-3.5 w-3.5" />
                              Custody is locked at{" "}
                              <strong>{STAGE_LABELS[custodyBatch.stage]}</strong>.
                            </div>
                          )}
                        </section>
                      </FloatingPane>

                      <FloatingPane
                        delay={0.9}
                        amplitude={4}
                        duration={7.8}
                        className="lg:col-span-5"
                      >
                        <section className="glass-2026 h-full space-y-4 rounded-3xl p-6">
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-white">
                              Custody timeline
                            </h3>
                            <span className="font-mono text-xs text-slate-400">
                              {custodyRecords.length} nodes
                            </span>
                          </div>
                          <CustodyAccordion records={custodyRecords} />
                        </section>
                      </FloatingPane>
                    </div>
                  ) : null}
                </ViewTransition>
              ) : null}

              {/* MANUFACTURE & ADMIN (RECALL ONLY) */}
              {activeTab === "manufacturer" && role === "ADMIN" ? (
                <ViewTransition key="view-manufacturer" className="space-y-5">
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    <FloatingPane
                      delay={0.2}
                      amplitude={4}
                      duration={7}
                      className="lg:col-span-7"
                    >
                      <section className="glass-2026 h-full space-y-5 rounded-3xl p-6">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h2 className="flex items-center gap-2 text-base font-bold text-white">
                              <PackageCheck className="h-5 w-5 text-indigo-300" />
                              Register new batch
                            </h2>
                            <p className="mt-1 text-xs text-slate-400">
                              {relayerEnabled
                                ? "Server relayer active — gasless registration."
                                : "Protected Admin route — uses wallet fallback if relayer is unset."}
                            </p>
                          </div>
                          <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-medium text-indigo-200 ring-1 ring-indigo-400/30">
                            Admin
                          </span>
                        </div>

                        <form onSubmit={handleRegisterBatch} className="space-y-3.5">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <input
                              type="text"
                              value={newBatchId}
                              onChange={(e) => setNewBatchId(e.target.value)}
                              placeholder="Batch ID (PT-2026-0002)"
                              className="input-2026 min-h-[44px] w-full rounded-full px-4 font-mono text-sm outline-none focus:border-indigo-400"
                              required
                            />
                            <input
                              type="text"
                              value={drugName}
                              onChange={(e) => setDrugName(e.target.value)}
                              placeholder="Drug name"
                              className="input-2026 min-h-[44px] w-full rounded-full px-4 text-sm outline-none focus:border-indigo-400"
                              required
                            />
                          </div>
                          <input
                            type="text"
                            value={manufacturerName}
                            onChange={(e) => setManufacturerName(e.target.value)}
                            placeholder="Manufacturer name"
                            className="input-2026 min-h-[44px] w-full rounded-full px-4 text-sm outline-none focus:border-indigo-400"
                            required
                          />
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <input
                              type="number"
                              min={1}
                              step={1}
                              value={quantity}
                              onChange={(e) => setQuantity(e.target.value)}
                              placeholder="Quantity"
                              className="input-2026 min-h-[44px] w-full rounded-full px-4 font-mono text-sm outline-none focus:border-indigo-400"
                              required
                            />
                            <input
                              type="date"
                              value={expiryDate}
                              onChange={(e) => setExpiryDate(e.target.value)}
                              className="input-2026 min-h-[44px] w-full rounded-full px-4 font-mono text-sm outline-none focus:border-indigo-400"
                              required
                            />
                          </div>
                          <motion.button
                            type="submit"
                            whileTap={{ scale: 0.98 }}
                            disabled={registering || !configured}
                            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-slate-950 transition hover:bg-slate-100 disabled:opacity-50"
                          >
                            {registering ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <PackageCheck className="h-4 w-4" />
                            )}
                            Register batch on Sepolia
                          </motion.button>
                        </form>
                      </section>
                    </FloatingPane>

                    <FloatingPane
                      delay={0.75}
                      amplitude={4}
                      duration={7.6}
                      className="lg:col-span-5"
                    >
                      <section className="glass-2026 h-full space-y-4 rounded-3xl p-6">
                        <h2 className="flex items-center gap-2 text-base font-bold text-white">
                          <QrCode className="h-5 w-5 text-sky-300" />
                          Batch QR label
                        </h2>
                        <input
                          type="text"
                          value={qrBatchId}
                          onChange={(e) => setQrBatchId(e.target.value)}
                          placeholder="PT-2026-0001"
                          className="input-2026 min-h-[44px] w-full rounded-full px-4 font-mono text-sm outline-none focus:border-indigo-400"
                        />
                        <div className="glass-2026-inset flex flex-col items-center rounded-2xl p-5">
                          {qrPayload ? (
                            <>
                              <div
                                ref={qrCanvasWrapperRef}
                                className="rounded-2xl bg-white p-3 shadow-md"
                              >
                                <QRCodeCanvas
                                  value={qrPayload}
                                  size={164}
                                  level="M"
                                  marginSize={2}
                                />
                              </div>
                              <p className="mt-3 font-mono text-xs font-medium text-sky-300">
                                {qrBatchId.trim()}
                              </p>
                              <div className="mt-3 flex w-full gap-2">
                                <button
                                  type="button"
                                  onClick={handleDownloadQrPng}
                                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-xs font-semibold text-slate-950 transition hover:bg-slate-100"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Download QR Label
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyBatchId()}
                                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] text-xs font-medium text-white transition hover:bg-white/10"
                                >
                                  {copiedQr ? (
                                    <ClipboardCheck className="h-3.5 w-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                  {copiedQr ? "Copied" : "Copy ID"}
                                </button>
                              </div>
                            </>
                          ) : null}
                        </div>
                      </section>
                    </FloatingPane>
                  </div>

                  {/* Regulator Administration — RECALL ONLY */}
                  <FloatingPane delay={1.1} amplitude={3.5} duration={8}>
                    <section className="glass-2026 space-y-4 rounded-3xl border-rose-500/25 p-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="flex items-center gap-2 text-base font-bold text-white">
                            <ShieldAlert className="h-5 w-5 text-rose-400" />
                            Regulator administration
                          </h2>
                          <p className="mt-1 text-xs text-slate-400">
                            Issue an emergency on-chain batch recall via the protected Admin backend.
                          </p>
                        </div>
                        <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-200 ring-1 ring-rose-400/35">
                          Recall only
                        </span>
                      </div>

                      <form
                        onSubmit={handleRecallBatch}
                        className="grid grid-cols-1 items-end gap-3 md:grid-cols-12"
                      >
                        <div className="md:col-span-4">
                          <label
                            htmlFor="recallBatchId"
                            className="mb-1.5 block text-xs font-medium text-slate-300"
                          >
                            Batch ID
                          </label>
                          <input
                            id="recallBatchId"
                            type="text"
                            value={recallBatchId}
                            onChange={(e) => setRecallBatchId(e.target.value)}
                            placeholder="PT-2026-0001"
                            className="input-2026 min-h-[44px] w-full rounded-full px-4 font-mono text-sm outline-none focus:border-rose-400"
                            required
                          />
                        </div>
                        <div className="md:col-span-5">
                          <label
                            htmlFor="recallReason"
                            className="mb-1.5 block text-xs font-medium text-slate-300"
                          >
                            Recall reason
                          </label>
                          <input
                            id="recallReason"
                            type="text"
                            value={recallReason}
                            onChange={(e) => setRecallReason(e.target.value)}
                            placeholder="Packaging integrity issue or safety advisory"
                            className="input-2026 min-h-[44px] w-full rounded-full px-4 text-sm outline-none focus:border-rose-400"
                          />
                        </div>
                        <div className="md:col-span-3">
                          <motion.button
                            type="submit"
                            whileTap={{ scale: 0.97 }}
                            disabled={recalling || !configured}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-rose-500 px-4 text-sm font-semibold text-white transition hover:bg-rose-400 disabled:opacity-50"
                          >
                            {recalling ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Ban className="h-4 w-4" />
                            )}
                            {recalling ? "Recalling..." : "Issue recall"}
                          </motion.button>
                        </div>
                      </form>
                    </section>
                  </FloatingPane>
                </ViewTransition>
              ) : null}
            </AnimatePresence>

            {/* How It Works */}
            <ScrollShowcase />
          </main>
        </div>

        {/* Sticky Mobile Bottom Dock */}
        <nav
          aria-label="Mobile navigation"
          className="glass-2026 fixed inset-x-3 bottom-3 z-30 rounded-full px-2 pt-1.5 safe-pb sm:hidden"
        >
          <div className="mx-auto flex max-w-md items-center justify-around gap-1">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`relative flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium transition ${
                    isActive ? "text-slate-950" : "text-slate-300"
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="navPillMobile"
                      transition={SPRING_NAV}
                      className="absolute inset-0 rounded-full bg-white shadow-sm"
                    />
                  ) : null}
                  <span className="relative z-10 flex flex-col items-center gap-0.5">
                    <Icon className="h-4 w-4" />
                    <span>{tab.mobileLabel}</span>
                  </span>
                </button>
              );
            })}
            {role !== "ADMIN" ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium text-slate-300 active:bg-white/10"
              >
                <KeyRound className="h-4 w-4 text-indigo-300" />
                <span>Access</span>
              </button>
            ) : null}
          </div>
        </nav>

        <PasscodeModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={handleAuthSuccess}
        />
      </div>
    </MotionConfig>
  );
}
