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
  Copy,
  Download,
  ExternalLink,
  Factory,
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
  Truck,
} from "lucide-react";
import {
  BatchStage,
  STAGE_DESCRIPTIONS,
  STAGE_LABELS,
  SUPPLY_CHAIN_STEPS,
  TARGET_CHAIN_ID,
  TARGET_CHAIN_NAME,
  encodeBatchQrPayload,
  extractErrorMessage,
  fetchAllBatchIds,
  fetchBatchBundle,
  formatDateOnly,
  formatTimestamp,
  getAllowedNextStages,
  getEthereumProvider,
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
import { PasscodeModal, type AppRole } from "@/app/components/PasscodeModal";
import { MolecularBg } from "@/components/animations/MolecularBg";
import {
  AnimatedCounter,
  FloatingPane,
  OsTitleBar,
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
      <div className="flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300/60 bg-white/60 text-xs text-[#64748B]">
        <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin text-[#0284C7]" />
        Loading optical reader...
      </div>
    ),
  }
);

type TabKey = "manufacturer" | "custody" | "verify";

interface StatusBanner {
  tone: "success" | "error" | "info" | "warning";
  title: string;
  detail?: string;
  txHash?: string;
  relayed?: boolean;
}

const STAGE_BADGE_Y2K: Record<BatchStage, string> = {
  [BatchStage.Manufactured]: "bg-blue-50/90 text-[#1D4ED8] ring-blue-300/70",
  [BatchStage.Distributed]: "bg-amber-50/90 text-[#B45309] ring-amber-300/70",
  [BatchStage.AtPharmacy]: "bg-cyan-50/90 text-[#0E7490] ring-cyan-300/70",
  [BatchStage.Dispensed]: "bg-emerald-50/90 text-[#047857] ring-emerald-300/70",
  [BatchStage.Recalled]: "bg-rose-50/90 text-[#BE123C] ring-rose-300/80",
};

const ROLE_META: Record<
  AppRole,
  { label: string; shortLabel: string; badgeClass: string; orbClass: string }
> = {
  ADMIN: {
    label: "Admin",
    shortLabel: "Admin",
    badgeClass:
      "bg-gradient-to-b from-white to-blue-50 text-[#1D4ED8] ring-1 ring-blue-300/80",
    orbClass: "bg-gradient-to-b from-[#60a5fa] to-[#2563eb]",
  },
  SUPPLY_CHAIN: {
    label: "Supply Chain",
    shortLabel: "Supply",
    badgeClass:
      "bg-gradient-to-b from-white to-cyan-50 text-[#0E7490] ring-1 ring-cyan-300/80",
    orbClass: "bg-gradient-to-b from-[#67e8f9] to-[#0891b2]",
  },
  VERIFIER: {
    label: "Public Verifier",
    shortLabel: "Guest",
    badgeClass:
      "bg-gradient-to-b from-white to-emerald-50 text-[#047857] ring-1 ring-emerald-300/80",
    orbClass: "bg-gradient-to-b from-[#6ee7b7] to-[#059669]",
  },
};

function StageBadge({ stage }: { stage: BatchStage }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${STAGE_BADGE_Y2K[stage]}`}
    >
      {STAGE_LABELS[stage]}
    </span>
  );
}

function StageStepper({ stage }: { stage: BatchStage }) {
  if (stage === BatchStage.Recalled) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-rose-300 bg-rose-50/90 px-4 py-3 text-[#BE123C]">
        <Ban className="h-5 w-5 shrink-0" />
        <div>
          <p className="text-sm font-bold">Batch Recalled by Regulator</p>
          <p className="text-xs text-rose-700">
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
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
              isCurrent
                ? step === BatchStage.Dispensed
                  ? "border-emerald-300 bg-emerald-50/90 text-[#065F46]"
                  : "border-blue-300 bg-blue-50/90 text-[#1E3A8A]"
                : isComplete
                  ? "border-slate-300/70 bg-white/80 text-[#0F172A]"
                  : "border-slate-300/50 bg-white/45 text-[#64748B]"
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                isCurrent
                  ? step === BatchStage.Dispensed
                    ? "bg-gradient-to-b from-[#34d399] to-[#059669] text-white"
                    : "bg-gradient-to-b from-[#3b82f6] to-[#0891b2] text-white"
                  : isComplete
                    ? "bg-emerald-100 text-[#059669]"
                    : "bg-slate-200/80 text-[#64748B]"
              }`}
            >
              {isComplete ? "✓" : `0${index + 1}`}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{STAGE_LABELS[step]}</p>
              <p className="truncate text-[10px] opacity-75">
                {isCurrent ? "Active" : isComplete ? "Done" : "Queued"}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Interactive vertical Custody Timeline with spring accordion metadata reveal.
 */
function CustodyAccordion({ records }: { records: CustodyRecord[] }) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(
    records.length > 0 ? records.length - 1 : null
  );

  if (records.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300/80 bg-white/50 px-4 py-4 text-center text-xs text-[#64748B]">
        No custody events recorded yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-2.5 before:absolute before:bottom-4 before:left-[11px] before:top-4 before:w-px before:bg-slate-300/90">
      {records.map((rec, idx) => {
        const isOpen = expandedIdx === idx;
        return (
          <li key={`${rec.timestamp}-${idx}`} className="relative pl-7">
            <span
              className={`absolute left-[5px] top-4 h-3 w-3 rounded-full border-2 border-[#0891B2] transition-colors ${
                isOpen ? "bg-[#06B6D4]" : "bg-white"
              }`}
            />
            <div className="overflow-hidden rounded-xl border border-slate-300/75 bg-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] transition hover:border-blue-300">
              <button
                type="button"
                onClick={() => setExpandedIdx(isOpen ? null : idx)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <StageBadge stage={rec.stage} />
                  <span className="truncate font-mono text-[11px] text-[#334155]">
                    {shortenAddress(rec.from)} → {shortenAddress(rec.to)}
                  </span>
                </div>
                <motion.span
                  animate={{ rotate: isOpen ? 180 : 0 }}
                  transition={SPRING_ACCORDION}
                  className="shrink-0 text-[#64748B]"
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
                    <div className="space-y-2 border-t border-slate-200/80 bg-[#F8FBFF]/90 px-3.5 py-3 text-[11px]">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                            From
                          </p>
                          <p className="break-all font-mono text-[#0F172A]">
                            {rec.from}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                            To
                          </p>
                          <p className="break-all font-mono text-[#0F172A]">
                            {rec.to}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-2">
                        <span className="text-[#334155]">
                          {rec.note || "Verified custody checkpoint"}
                        </span>
                        <span className="font-mono text-[10px] text-[#64748B]">
                          {formatTimestamp(rec.timestamp)}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </li>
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
    success: "border-emerald-300 bg-emerald-50/90 text-[#065F46]",
    error: "border-rose-300 bg-rose-50/90 text-[#9F1239]",
    warning: "border-amber-300 bg-amber-50/90 text-[#92400E]",
    info: "border-sky-300 bg-sky-50/90 text-[#0C4A6E]",
  };

  return (
    <AnimatePresence initial={false}>
      {banner ? (
        <motion.div
          key={`${banner.tone}-${banner.title}`}
          role="status"
          initial={{ opacity: 0, y: -8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.98 }}
          transition={SPRING_NAV}
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-sm backdrop-blur-md ${styles[banner.tone]}`}
        >
          <div className="flex min-w-0 items-start gap-2.5">
            {banner.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
            ) : banner.tone === "error" ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48]" />
            ) : banner.tone === "warning" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{banner.title}</p>
                {banner.relayed ? (
                  <span className="rounded-full bg-white/90 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0284C7] ring-1 ring-sky-200">
                    Relayed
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
                      className="inline-flex items-center gap-1 font-sans font-semibold underline"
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
            className="min-h-[32px] shrink-0 rounded-md px-2 text-xs font-medium opacity-70 transition hover:opacity-100"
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

  // RBAC & relayer state
  const [role, setRole] = useState<AppRole>("VERIFIER");
  const [relayerEnabled, setRelayerEnabled] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Public Verify & Scan default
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
        mobileLabel: "Custody",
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
          if (data.role === "ADMIN") setActiveTab("manufacturer");
          else if (data.role === "SUPPLY_CHAIN") setActiveTab("custody");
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
          ? "Full OS access unlocked: Verify, Transfer Custody, and Manufacture & Admin."
          : "Access unlocked: Verify & Scan and Transfer Custody.",
    });
    if (nextRole === "ADMIN") setActiveTab("manufacturer");
    else if (nextRole === "SUPPLY_CHAIN") setActiveTab("custody");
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
        detail: "Switched back to Public Verifier mode.",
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
      if (!preserveAlert) setLastScanAlert(null);
      try {
        const bundle = await fetchBatchBundle(trimmed);
        setVerifyInputId(trimmed);
        setVerifiedBatch(bundle.batch);
        setVerifiedCustody(bundle.custody);
        setVerifiedScans(bundle.scans);
      } catch (err) {
        setVerifiedBatch(null);
        setVerifiedCustody([]);
        setVerifiedScans([]);
        setBanner({
          tone: "error",
          title: "Verification failed",
          detail: extractErrorMessage(err),
        });
      } finally {
        setVerifyLoading(false);
      }
    },
    []
  );

  const handleSimulateScan = useCallback(async () => {
    const targetId = parseBatchQrPayload(verifyInputId) || "PT-2026-0001";
    setVerifyInputId(targetId);
    setSimulatingScan(true);
    setBanner(null);
    await new Promise((resolve) => setTimeout(resolve, 1300));
    await loadBatchForVerify(targetId);
    setSimulatingScan(false);
  }, [loadBatchForVerify, verifyInputId]);

  const handleQrDecoded = useCallback(
    (parsedId: string, source: "camera" | "image") => {
      setVerifyInputId(parsedId);
      setBanner({
        tone: "info",
        title: source === "camera" ? "QR code scanned" : "QR image decoded",
        detail: `Loaded batch ID: ${parsedId}`,
      });
      if (configured) void loadBatchForVerify(parsedId);
    },
    [configured, loadBatchForVerify]
  );

  // Register Batch (Relayer-first with wallet fallback)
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
          title: "Batch registered & QR generated",
          detail: `Batch ${id} is now on-chain in the Manufactured stage.`,
          txHash: data.txHash,
          relayed: true,
        });
        await refreshRegistry();
        return;
      }

      if (!data.fallbackWallet) {
        setBanner({
          tone: "error",
          title: "Batch registration failed",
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
        title: "Registering batch via wallet...",
        detail: `Submitting ${id} (${drug})`,
        txHash: tx.hash,
      });
      await tx.wait();
      setQrBatchId(id);
      setNewBatchId("");
      setDrugName("");
      setBanner({
        tone: "success",
        title: "Batch registered & QR generated",
        detail: `Batch ${id} is now on-chain in the Manufactured stage.`,
        txHash: tx.hash,
      });
      await syncWallet(address);
      await refreshRegistry();
    } catch (err) {
      setBanner({
        tone: "error",
        title: "Batch registration failed",
        detail: extractErrorMessage(err),
      });
    } finally {
      setRegistering(false);
    }
  };

  // Recall Batch ONLY (protected Admin backend with wallet fallback)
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
          detail: `Batch ${id} has been permanently marked as Recalled.`,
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
        detail: `Batch ${id} has been permanently marked as Recalled.`,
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

  // Transfer Custody (Relayer-first with wallet fallback)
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
          detail: `${custodyBatch.batchId} handed over to ${shortenAddress(to)} at stage ${STAGE_LABELS[nextStage]}.`,
          txHash: data.txHash,
          relayed: true,
        });
        await loadBatchForCustody(custodyBatch.batchId);
        return;
      }

      if (!data.fallbackWallet) {
        setBanner({
          tone: "error",
          title: "Custody transfer failed",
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
        title: "Submitting custody transfer via wallet...",
        detail: `${custodyBatch.batchId} → ${STAGE_LABELS[nextStage]}`,
        txHash: tx.hash,
      });
      await tx.wait();
      setRecipientAddr("");
      setTransferNote("");
      setBanner({
        tone: "success",
        title: "Custody transferred",
        detail: `${custodyBatch.batchId} handed over to ${shortenAddress(to)} at stage ${STAGE_LABELS[nextStage]}.`,
        txHash: tx.hash,
      });
      await loadBatchForCustody(custodyBatch.batchId);
    } catch (err) {
      setBanner({
        tone: "error",
        title: "Custody transfer failed",
        detail: extractErrorMessage(err),
      });
    } finally {
      setTransferring(false);
    }
  };

  // Log Scan (Public — gasless relayer with wallet fallback)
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
        await loadBatchForVerify(id, true);
        setBanner(
          alertTriggered
            ? {
                tone: "error",
                title: "COUNTERFEIT ALERT TRIGGERED",
                detail: `Batch ${id} was scanned again after being Dispensed. This may indicate cloned or counterfeit packaging.`,
                txHash: data.txHash,
                relayed: true,
              }
            : {
                tone: "success",
                title: "Scan recorded on-chain",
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
        title: "Logging verification scan via wallet...",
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
      await loadBatchForVerify(id, true);
      setBanner(
        alertTriggered
          ? {
              tone: "error",
              title: "COUNTERFEIT ALERT TRIGGERED",
              detail: `Batch ${id} was scanned again after being Dispensed. This may indicate a cloned QR code.`,
              txHash: tx.hash,
            }
          : {
              tone: "success",
              title: "Scan recorded on-chain",
              detail: `Verification scan logged for ${id} at ${location}.`,
              txHash: tx.hash,
            }
      );
    } catch (err) {
      setBanner({
        tone: "error",
        title: "Failed to log scan",
        detail: extractErrorMessage(err),
      });
    } finally {
      setLoggingScan(false);
    }
  };

  // QR label helpers
  const qrPayload = useMemo(
    () => (qrBatchId.trim() ? encodeBatchQrPayload(qrBatchId) : ""),
    [qrBatchId]
  );

  const handleDownloadQrPng = () => {
    const canvas = qrCanvasWrapperRef.current?.querySelector("canvas");
    if (!canvas || !qrBatchId.trim()) return;
    const url = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = url;
    link.download = `pharmatrace-${qrBatchId.trim()}.png`;
    link.click();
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

  // Live telemetry values for Left Vertical Rail
  const telemetryIndexed = batchIds.length;
  const telemetryCounterfeits = verifiedBatch
    ? verifiedBatch.counterfeitFlagged || lastScanAlert
      ? Math.max(1, verifiedBatch.postDispenseScanCount - 1)
      : 0
    : 0;
  const telemetryIntegrity = verifiedBatch
    ? verifiedBatch.counterfeitFlagged || lastScanAlert
      ? {
          label: "ALERT",
          sub: "Clone detected",
          color: "text-[#E11D48]",
          accent: "crimson" as const,
        }
      : verifiedBatch.stage === BatchStage.Recalled
        ? {
            label: "RECALLED",
            sub: "Locked by admin",
            color: "text-[#E11D48]",
            accent: "crimson" as const,
          }
        : {
            label: "VERIFIED",
            sub: "Chain intact",
            color: "text-[#059669]",
            accent: "emerald" as const,
          }
    : {
        label: "STANDBY",
        sub: "Sepolia synced",
        color: "text-[#0284C7]",
        accent: "aqua" as const,
      };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-hidden pb-24 text-[#0F172A] sm:pb-16">
        {/* Pearlescent Ice-Blue / Silver Geometric Constellation Canvas (z-0) */}
        <MolecularBg />

        {/* App shell cleanly above canvas (z-10) */}
        <div className="relative z-10">
          {/* Top Floating System Dock (NO raw wallet or contract hex pills) */}
          <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
            <div className="y2k-dock mx-auto flex max-w-6xl items-center justify-between gap-2 rounded-2xl px-3.5 py-2 sm:gap-4 sm:px-5">
              {/* Brand Mark */}
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-300/80 bg-gradient-to-b from-[#3b82f6] via-[#2563eb] to-[#0891b2] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_6px_14px_-6px_rgba(37,99,235,0.6)]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-bold tracking-tight text-[#0F172A] sm:text-base">
                      PharmaTrace
                    </span>
                    <span className="hidden rounded-full border border-slate-300/80 bg-white/80 px-1.5 py-px font-mono text-[9px] font-bold uppercase tracking-wider text-[#0284C7] sm:inline">
                      OS v2
                    </span>
                  </div>
                  <p className="hidden truncate font-mono text-[10px] text-[#64748B] sm:block">
                    SEPOLIA · CHAIN {TARGET_CHAIN_ID}
                  </p>
                </div>
              </div>

              {/* Glossy Pill Tabs with layoutId="navPill" */}
              <nav
                aria-label="Primary navigation"
                className="hidden items-center gap-1 rounded-full border border-slate-300/75 bg-white/55 p-1 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] lg:flex"
              >
                {visibleTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`relative flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        isActive
                          ? "text-white"
                          : "text-[#334155] hover:text-[#0F172A]"
                      }`}
                    >
                      {isActive ? (
                        <motion.span
                          layoutId="navPill"
                          transition={SPRING_NAV}
                          className="absolute inset-0 rounded-full border border-blue-700/50 bg-gradient-to-b from-[#3b82f6] via-[#2563eb] to-[#0891b2] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_4px_12px_-4px_rgba(37,99,235,0.6)]"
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

              {/* Right: Role Status Orb + Access / Sign out */}
              <div className="flex shrink-0 items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] ${currentRoleMeta.badgeClass}`}
                >
                  <span
                    className={`h-2 w-2 rounded-full shadow-[inset_0_1px_1px_rgba(255,255,255,0.75)] ${currentRoleMeta.orbClass}`}
                  />
                  <span className="hidden sm:inline">{currentRoleMeta.label}</span>
                  <span className="sm:hidden">{currentRoleMeta.shortLabel}</span>
                </span>

                {role === "VERIFIER" ? (
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setAuthModalOpen(true)}
                    className="y2k-btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold"
                  >
                    <KeyRound className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">Access</span>
                  </motion.button>
                ) : (
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => void handleLogout()}
                    disabled={loggingOut}
                    className="y2k-btn-silver inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold hover:text-[#BE123C]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Sign out</span>
                  </motion.button>
                )}
              </div>
            </div>
          </header>

          <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-7">
            {/* Tablet Pill Bar (sm to lg) */}
            <nav
              aria-label="Tablet navigation"
              className="y2k-dock hidden items-center gap-1.5 rounded-2xl p-1.5 sm:flex lg:hidden"
            >
              {visibleTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`relative flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition-colors ${
                      isActive
                        ? "text-white"
                        : "text-[#334155] hover:text-[#0F172A]"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="navPillTablet"
                        transition={SPRING_NAV}
                        className="absolute inset-0 rounded-xl border border-blue-700/50 bg-gradient-to-b from-[#3b82f6] via-[#2563eb] to-[#0891b2] shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]"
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

            {/* Wrong Chain Banner */}
            {isWrongChain ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-[#92400E] backdrop-blur-md">
                <span>
                  Connected wallet is on the wrong network. Switch to{" "}
                  <strong>{TARGET_CHAIN_NAME}</strong> (Chain ID {TARGET_CHAIN_ID}).
                </span>
                <button
                  type="button"
                  onClick={handleSwitchChain}
                  className="y2k-btn-primary min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-bold"
                >
                  <span className="relative z-10">Switch to {TARGET_CHAIN_NAME}</span>
                </button>
              </div>
            ) : null}

            <NoticeBanner banner={banner} onDismiss={() => setBanner(null)} />

            {/* Asymmetric Y2K Floating OS Grid: 3-col Left Vertical Telemetry Rail + 9-col Main Workspace */}
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
              {/* LEFT VERTICAL TELEMETRY RAIL (3 cols) */}
              <aside
                aria-label="System telemetry"
                className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-3 lg:grid-cols-1"
              >
                <FloatingPane delay={0} amplitude={5} duration={5.8}>
                  <div className="y2k-window overflow-hidden rounded-2xl">
                    <OsTitleBar title="batches.log" meta="LIVE" accent="blue" />
                    <div className="p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#64748B]">
                          Indexed Batches
                        </span>
                        <Activity className="h-4 w-4 text-[#2563EB]" />
                      </div>
                      <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-[#0F172A]">
                        <AnimatedCounter value={telemetryIndexed} />
                      </p>
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        {verifiedBatch
                          ? `${verifiedBatch.totalScans} scans on active batch`
                          : "Synced from Sepolia RPC"}
                      </p>
                    </div>
                  </div>
                </FloatingPane>

                <FloatingPane delay={0.7} amplitude={6} duration={6.9}>
                  <div className="y2k-window overflow-hidden rounded-2xl">
                    <OsTitleBar
                      title="integrity.chk"
                      meta="SHA"
                      accent={telemetryIntegrity.accent}
                    />
                    <div className="p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#64748B]">
                          Integrity Status
                        </span>
                        <ShieldCheck className="h-4 w-4 text-[#059669]" />
                      </div>
                      <p
                        className={`mt-2 font-mono text-xl font-bold tracking-tight ${telemetryIntegrity.color}`}
                      >
                        {telemetryIntegrity.label}
                      </p>
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        {telemetryIntegrity.sub}
                      </p>
                    </div>
                  </div>
                </FloatingPane>

                <FloatingPane delay={1.3} amplitude={5.5} duration={7.7}>
                  <div className="y2k-window overflow-hidden rounded-2xl">
                    <OsTitleBar
                      title="alerts.sys"
                      meta="SEC"
                      accent="crimson"
                    />
                    <div className="p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#64748B]">
                          Counterfeits Flagged
                        </span>
                        <ShieldAlert className="h-4 w-4 text-[#E11D48]" />
                      </div>
                      <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-[#0F172A]">
                        <AnimatedCounter value={telemetryCounterfeits} />
                      </p>
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        {telemetryCounterfeits > 0
                          ? "Post-dispense clone alert"
                          : "Zero duplicate scans"}
                      </p>
                    </div>
                  </div>
                </FloatingPane>

                {/* Quick Sample Shortcut (desktop rail footer) */}
                <div className="hidden rounded-2xl border border-slate-300/65 bg-white/55 p-3.5 text-[11px] text-[#334155] backdrop-blur-md lg:block">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    Sample Batch
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("verify");
                      setVerifyInputId("PT-2026-0001");
                      void loadBatchForVerify("PT-2026-0001");
                    }}
                    className="y2k-btn-silver mt-2 flex min-h-[38px] w-full items-center justify-between rounded-xl px-3 font-mono text-xs font-semibold text-[#0F172A]"
                  >
                    <span>PT-2026-0001</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#0284C7]" />
                  </button>
                </div>
              </aside>

              {/* MAIN FLOATING WORKSPACE (9 cols) */}
              <div className="min-w-0 lg:col-span-9">
                <AnimatePresence mode="wait">
                  {/* VERIFY & SCAN */}
                  {activeTab === "verify" ? (
                    <ViewTransition
                      key="view-verify"
                      className="grid grid-cols-1 gap-5 xl:grid-cols-12"
                    >
                      {/* Optical QR Console Window */}
                      <FloatingPane
                        delay={0.35}
                        amplitude={6}
                        duration={7.2}
                        className="xl:col-span-5"
                      >
                        <section className="y2k-window overflow-hidden rounded-2xl">
                          <OsTitleBar
                            title="qr_scanner.exe"
                            meta="PUBLIC"
                            accent="aqua"
                          />
                          <div className="space-y-4 p-5">
                            <div>
                              <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                                <ScanLine className="h-5 w-5 text-[#0284C7]" />
                                Verify &amp; Scan
                              </h2>
                              <p className="mt-1 text-xs text-[#334155]">
                                Zero login or wallet needed. Quick-fill{" "}
                                <button
                                  type="button"
                                  onClick={() => setVerifyInputId("PT-2026-0001")}
                                  className="font-mono font-semibold text-[#0284C7] underline-offset-2 hover:underline"
                                >
                                  PT-2026-0001
                                </button>
                                .
                              </p>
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
                              className="y2k-btn-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-50"
                            >
                              {simulatingScan ? (
                                <Loader2 className="relative z-10 h-4 w-4 animate-spin" />
                              ) : (
                                <ScanLine className="relative z-10 h-4 w-4" />
                              )}
                              <span className="relative z-10">
                                {simulatingScan
                                  ? "Scanning Sepolia..."
                                  : "Simulate QR Scan"}
                              </span>
                            </motion.button>

                            <QrScannerPanel onDecoded={handleQrDecoded} />

                            <div className="space-y-3 border-t border-slate-300/60 pt-4">
                              <input
                                id="verifyBatchId"
                                type="text"
                                value={verifyInputId}
                                onChange={(e) => setVerifyInputId(e.target.value)}
                                placeholder="PT-2026-0001"
                                className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#0284C7]"
                              />
                              <div className="relative">
                                <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                                <input
                                  id="scanLocation"
                                  type="text"
                                  value={scanLocation}
                                  onChange={(e) => setScanLocation(e.target.value)}
                                  placeholder="Scan location (optional)"
                                  className="y2k-input min-h-[44px] w-full rounded-xl py-2 pl-9 pr-3.5 text-sm outline-none focus:border-[#0284C7]"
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
                                  className="y2k-btn-silver inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-50"
                                >
                                  {verifyLoading ? (
                                    <Loader2 className="h-4 w-4 animate-spin text-[#0284C7]" />
                                  ) : (
                                    <Search className="h-4 w-4 text-[#0284C7]" />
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
                                  className="y2k-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-50"
                                >
                                  {loggingScan ? (
                                    <Loader2 className="relative z-10 h-4 w-4 animate-spin" />
                                  ) : (
                                    <ShieldCheck className="relative z-10 h-4 w-4" />
                                  )}
                                  <span className="relative z-10">Log Scan</span>
                                </motion.button>
                              </div>
                            </div>
                          </div>
                        </section>
                      </FloatingPane>

                      {/* Offset Results / Timeline Window */}
                      <FloatingPane
                        delay={0.9}
                        amplitude={5.5}
                        duration={8}
                        className="xl:col-span-7 xl:mt-4"
                      >
                        <section className="y2k-window overflow-hidden rounded-2xl">
                          <OsTitleBar
                            title="verification_report.win"
                            meta={verifiedBatch ? verifiedBatch.batchId : "IDLE"}
                            accent={
                              verifiedBatch &&
                              (verifiedBatch.counterfeitFlagged ||
                                lastScanAlert ||
                                verifiedBatch.stage === BatchStage.Recalled)
                                ? "crimson"
                                : verifiedBatch
                                  ? "emerald"
                                  : "blue"
                            }
                          />
                          <div className="space-y-5 p-5">
                            {!verifiedBatch ? (
                              <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 text-center">
                                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-200/80 bg-gradient-to-b from-white to-blue-50 text-[#0284C7] shadow-sm">
                                  <ShieldCheck className="h-7 w-7" />
                                </div>
                                <div>
                                  <p className="text-sm font-bold text-[#0F172A]">
                                    Ready to Verify on Sepolia
                                  </p>
                                  <p className="mt-1 max-w-xs text-xs text-[#334155]">
                                    Launch <strong>Simulate QR Scan</strong> or click{" "}
                                    <strong>Verify</strong> to inspect{" "}
                                    <code className="font-mono font-semibold text-[#0284C7]">
                                      PT-2026-0001
                                    </code>
                                    .
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <>
                                <AnimatePresence mode="wait">
                                  {verifiedBatch.counterfeitFlagged || lastScanAlert ? (
                                    <motion.div
                                      key={`counterfeit-${verifiedBatch.batchId}`}
                                      initial={{ opacity: 0, scale: 0.97, x: 0 }}
                                      animate={{
                                        opacity: 1,
                                        scale: 1,
                                        x: [0, -6, 6, -4, 4, 0],
                                      }}
                                      exit={{ opacity: 0, scale: 0.97 }}
                                      transition={{
                                        opacity: { duration: 0.22 },
                                        scale: { duration: 0.22 },
                                        x: { duration: 0.42, ease: "easeOut" },
                                      }}
                                      className="alert-crimson-pulse flex items-start gap-3 rounded-xl border border-rose-500 bg-rose-50/90 p-4 text-[#9F1239]"
                                    >
                                      <ShieldAlert className="mt-0.5 h-7 w-7 shrink-0 text-[#E11D48]" />
                                      <div>
                                        <p className="text-sm font-extrabold tracking-tight text-[#BE123C] sm:text-base">
                                          COUNTERFEIT ALERT
                                        </p>
                                        <p className="mt-1 text-xs leading-relaxed text-rose-800">
                                          Flagged after{" "}
                                          <strong className="font-mono text-[#0F172A]">
                                            {verifiedBatch.postDispenseScanCount}
                                          </strong>{" "}
                                          post-dispense scans. This QR code may be
                                          cloned or attached to counterfeit packaging.
                                        </p>
                                      </div>
                                    </motion.div>
                                  ) : verifiedBatch.stage === BatchStage.Recalled ? (
                                    <motion.div
                                      key={`recalled-${verifiedBatch.batchId}`}
                                      initial={{ opacity: 0, y: 8 }}
                                      animate={{ opacity: 1, y: 0 }}
                                      exit={{ opacity: 0 }}
                                      className="flex items-start gap-3 rounded-xl border border-rose-400 bg-rose-50/90 p-4 text-[#9F1239]"
                                    >
                                      <Ban className="mt-0.5 h-6 w-6 shrink-0 text-[#E11D48]" />
                                      <div>
                                        <p className="text-sm font-extrabold text-[#BE123C]">
                                          RECALLED BATCH — Do Not Use
                                        </p>
                                        <p className="mt-1 text-xs text-rose-800">
                                          Recalled by regulator. Review the custody
                                          timeline below.
                                        </p>
                                      </div>
                                    </motion.div>
                                  ) : (
                                    <motion.div
                                      key={`authentic-${verifiedBatch.batchId}`}
                                      initial={{ opacity: 0, scale: 0.97, y: 8 }}
                                      animate={{ opacity: 1, scale: 1, y: 0 }}
                                      exit={{ opacity: 0 }}
                                      transition={SPRING_NAV}
                                      className="flex items-start gap-3 rounded-xl border border-emerald-300 bg-emerald-50/90 p-4 text-[#065F46]"
                                    >
                                      <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-[#059669]" />
                                      <div>
                                        <p className="text-sm font-bold text-[#059669] sm:text-base">
                                          Authentic Medicine Verified
                                        </p>
                                        <p className="mt-0.5 text-xs text-emerald-800">
                                          {verifiedBatch.stage === BatchStage.Dispensed
                                            ? `Dispensed · Post-dispense scans: ${verifiedBatch.postDispenseScanCount}/1 allowed.`
                                            : `Active in ${STAGE_LABELS[verifiedBatch.stage]} stage with zero alerts.`}
                                        </p>
                                      </div>
                                    </motion.div>
                                  )}
                                </AnimatePresence>

                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <p className="font-mono text-xs font-semibold text-[#0284C7]">
                                      {verifiedBatch.batchId}
                                    </p>
                                    <h3 className="text-xl font-bold text-[#0F172A]">
                                      {verifiedBatch.drugName}
                                    </h3>
                                    <p className="text-xs text-[#334155]">
                                      {verifiedBatch.manufacturerName}
                                    </p>
                                  </div>
                                  <StageBadge stage={verifiedBatch.stage} />
                                </div>

                                <StageStepper stage={verifiedBatch.stage} />

                                <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-300/65 bg-white/65 p-4 text-xs sm:grid-cols-4">
                                  <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                                      Quantity
                                    </p>
                                    <p className="mt-1 font-mono text-sm font-bold text-[#0F172A]">
                                      {verifiedBatch.quantity}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                                      Expiry
                                    </p>
                                    <p className="mt-1 font-mono font-semibold text-[#0F172A]">
                                      {formatDateOnly(verifiedBatch.expiryDate)}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                                      Total Scans
                                    </p>
                                    <p className="mt-1 font-mono text-sm font-bold text-[#0F172A]">
                                      {verifiedBatch.totalScans}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                                      Post-Dispense
                                    </p>
                                    <p
                                      className={`mt-1 font-mono text-sm font-bold ${
                                        verifiedBatch.postDispenseScanCount > 1
                                          ? "text-[#E11D48]"
                                          : "text-[#059669]"
                                      }`}
                                    >
                                      {verifiedBatch.postDispenseScanCount}
                                    </p>
                                  </div>
                                </div>

                                <div className="space-y-2.5">
                                  <h4 className="flex items-center justify-between text-sm font-bold text-[#0F172A]">
                                    <span>Custody Timeline</span>
                                    <span className="font-mono text-xs text-[#64748B]">
                                      {verifiedCustody.length} nodes
                                    </span>
                                  </h4>
                                  <CustodyAccordion records={verifiedCustody} />
                                </div>

                                <div className="space-y-2.5">
                                  <h4 className="flex items-center justify-between text-sm font-bold text-[#0F172A]">
                                    <span>On-Chain Scan Log</span>
                                    <span className="font-mono text-xs text-[#64748B]">
                                      {verifiedScans.length} records
                                    </span>
                                  </h4>
                                  {verifiedScans.length === 0 ? (
                                    <p className="rounded-xl border border-dashed border-slate-300/80 bg-white/50 px-4 py-4 text-center text-xs text-[#64748B]">
                                      No scans logged on-chain yet.
                                    </p>
                                  ) : (
                                    <ul className="space-y-2">
                                      {verifiedScans.map((scan, idx) => (
                                        <li
                                          key={`${scan.timestamp}-${idx}`}
                                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                                            scan.flaggedCounterfeit
                                              ? "border-rose-300 bg-rose-50/85"
                                              : "border-slate-300/70 bg-white/70"
                                          }`}
                                        >
                                          <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                              <StageBadge stage={scan.stageAtScan} />
                                              {scan.flaggedCounterfeit ? (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-[#E11D48] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                                                  <AlertTriangle className="h-3 w-3" />
                                                  ALERT
                                                </span>
                                              ) : null}
                                            </div>
                                            <p className="text-[11px] text-[#334155]">
                                              {scan.location || "Unspecified"} ·{" "}
                                              <span className="font-mono text-[#0F172A]">
                                                {shortenAddress(scan.scanner)}
                                              </span>
                                            </p>
                                          </div>
                                          <span className="font-mono text-[11px] text-[#64748B]">
                                            {formatTimestamp(scan.timestamp)}
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        </section>
                      </FloatingPane>
                    </ViewTransition>
                  ) : null}

                  {/* TRANSFER CUSTODY */}
                  {activeTab === "custody" &&
                  (role === "ADMIN" || role === "SUPPLY_CHAIN") ? (
                    <ViewTransition key="view-custody" className="space-y-5">
                      <FloatingPane delay={0.2} amplitude={5} duration={6.6}>
                        <section className="y2k-window overflow-hidden rounded-2xl">
                          <OsTitleBar
                            title="custody_lookup.exe"
                            meta="LOGISTICS"
                            accent="amber"
                          />
                          <div className="space-y-4 p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                                <Truck className="h-5 w-5 text-[#D97706]" />
                                Locate Batch &amp; Transfer Custody
                              </h2>
                              <button
                                type="button"
                                onClick={() => void refreshRegistry()}
                                disabled={loadingRegistry || !configured}
                                className="y2k-btn-silver inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-semibold disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`h-3.5 w-3.5 text-[#0284C7] ${loadingRegistry ? "animate-spin" : ""}`}
                                />
                                {batchIds.length}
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
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                                <input
                                  type="text"
                                  value={custodyLookupId}
                                  onChange={(e) => setCustodyLookupId(e.target.value)}
                                  placeholder="PT-2026-0001"
                                  className="y2k-input min-h-[44px] w-full rounded-xl py-2.5 pl-9 pr-3.5 font-mono text-sm outline-none focus:border-[#2563EB]"
                                />
                              </div>
                              <motion.button
                                type="submit"
                                whileTap={{ scale: 0.97 }}
                                disabled={
                                  custodyLoading || !configured || !custodyLookupId.trim()
                                }
                                className="y2k-btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold disabled:opacity-50"
                              >
                                {custodyLoading ? (
                                  <Loader2 className="relative z-10 h-4 w-4 animate-spin" />
                                ) : (
                                  <Search className="relative z-10 h-4 w-4" />
                                )}
                                <span className="relative z-10">Load Batch</span>
                              </motion.button>
                            </form>

                            {batchIds.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                                  On-chain:
                                </span>
                                {batchIds.map((id) => (
                                  <button
                                    key={id}
                                    type="button"
                                    onClick={() => void loadBatchForCustody(id)}
                                    className={`min-h-[32px] rounded-full px-3 py-1 font-mono text-[11px] font-semibold transition ${
                                      custodyBatch?.batchId === id
                                        ? "bg-[#2563EB] text-white"
                                        : "y2k-btn-silver text-[#334155]"
                                    }`}
                                  >
                                    {id}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        </section>
                      </FloatingPane>

                      {custodyBatch ? (
                        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                          <FloatingPane
                            delay={0.6}
                            amplitude={5.5}
                            duration={7.3}
                            className="xl:col-span-7"
                          >
                            <section className="y2k-window overflow-hidden rounded-2xl">
                              <OsTitleBar
                                title="handover_tx.win"
                                meta={custodyBatch.batchId}
                                accent="amber"
                              />
                              <div className="space-y-5 p-5">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <p className="font-mono text-xs font-semibold text-[#0284C7]">
                                      {custodyBatch.batchId}
                                    </p>
                                    <h3 className="text-xl font-bold text-[#0F172A]">
                                      {custodyBatch.drugName}
                                    </h3>
                                    <p className="mt-0.5 text-xs text-[#334155]">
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

                                <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-300/65 bg-white/65 p-4 text-xs sm:grid-cols-2">
                                  <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                                      Current Custodian
                                    </p>
                                    <p className="mt-1 font-mono font-semibold text-[#0F172A]">
                                      {shortenAddress(custodyBatch.currentCustodian)}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                                      Lifecycle Rule
                                    </p>
                                    <p className="mt-1 font-medium text-[#334155]">
                                      {STAGE_DESCRIPTIONS[custodyBatch.stage]}
                                    </p>
                                  </div>
                                </div>

                                {allowedStages.length > 0 ? (
                                  <form
                                    onSubmit={handleTransferCustody}
                                    className="space-y-4 border-t border-slate-300/60 pt-5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <h4 className="text-sm font-bold text-[#0F172A]">
                                        Hand Over Custody
                                      </h4>
                                      {!relayerEnabled && wallet && !isCurrentCustodian ? (
                                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-[#B45309] ring-1 ring-amber-300/80">
                                          Connected wallet is not custodian
                                        </span>
                                      ) : null}
                                    </div>

                                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                                      <input
                                        id="recipientAddr"
                                        type="text"
                                        value={recipientAddr}
                                        onChange={(e) => setRecipientAddr(e.target.value)}
                                        placeholder="0x Recipient wallet address"
                                        className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-xs outline-none focus:border-[#2563EB]"
                                        required
                                      />
                                      <select
                                        id="nextStage"
                                        value={nextStage}
                                        onChange={(e) =>
                                          setNextStage(Number(e.target.value) as BatchStage)
                                        }
                                        className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#2563EB]"
                                      >
                                        {allowedStages.map((s) => (
                                          <option key={s} value={s}>
                                            {STAGE_LABELS[s]}
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    <input
                                      id="transferNote"
                                      type="text"
                                      value={transferNote}
                                      onChange={(e) => setTransferNote(e.target.value)}
                                      placeholder="Handover note (e.g. Cold-chain verified 2–8°C)"
                                      className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#2563EB]"
                                    />

                                    <motion.button
                                      type="submit"
                                      whileTap={{ scale: 0.97 }}
                                      disabled={transferring}
                                      className="y2k-btn-primary inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50"
                                    >
                                      {transferring ? (
                                        <Loader2 className="relative z-10 h-4 w-4 animate-spin" />
                                      ) : (
                                        <ArrowRight className="relative z-10 h-4 w-4" />
                                      )}
                                      <span className="relative z-10">
                                        Transfer to {STAGE_LABELS[nextStage]}
                                      </span>
                                    </motion.button>
                                  </form>
                                ) : (
                                  <div className="rounded-xl border border-emerald-300 bg-emerald-50/90 px-4 py-3 text-xs font-medium text-[#065F46]">
                                    <Lock className="mr-1.5 inline h-3.5 w-3.5 text-[#059669]" />
                                    Custody locked:{" "}
                                    <strong>{STAGE_LABELS[custodyBatch.stage]}</strong>{" "}
                                    is a terminal stage and cannot be transferred further.
                                  </div>
                                )}
                              </div>
                            </section>
                          </FloatingPane>

                          <FloatingPane
                            delay={1.0}
                            amplitude={6}
                            duration={7.8}
                            className="xl:col-span-5"
                          >
                            <section className="y2k-window overflow-hidden rounded-2xl">
                              <OsTitleBar
                                title="timeline.log"
                                meta={`${custodyRecords.length} NODES`}
                                accent="blue"
                              />
                              <div className="p-5">
                                <CustodyAccordion records={custodyRecords} />
                              </div>
                            </section>
                          </FloatingPane>
                        </div>
                      ) : null}
                    </ViewTransition>
                  ) : null}

                  {/* MANUFACTURE & ADMIN (RECALL ONLY) */}
                  {activeTab === "manufacturer" && role === "ADMIN" ? (
                    <ViewTransition
                      key="view-manufacturer"
                      className="grid grid-cols-1 gap-5 xl:grid-cols-12"
                    >
                      {/* Register New Batch Window */}
                      <FloatingPane
                        delay={0.25}
                        amplitude={5.5}
                        duration={6.7}
                        className="xl:col-span-7"
                      >
                        <section className="y2k-window overflow-hidden rounded-2xl">
                          <OsTitleBar
                            title="batch_issuer.exe"
                            meta="ADMIN"
                            accent="blue"
                          />
                          <div className="space-y-4 p-5">
                            <div>
                              <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                                <PackageCheck className="h-5 w-5 text-[#2563EB]" />
                                Register New Batch
                              </h2>
                              <p className="mt-1 text-xs text-[#334155]">
                                {relayerEnabled
                                  ? "Server relayer active — gasless registration."
                                  : "Protected Admin route active — uses wallet fallback if relayer is unset."}
                              </p>
                            </div>

                            <form onSubmit={handleRegisterBatch} className="space-y-4">
                              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                  <label
                                    htmlFor="batchId"
                                    className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
                                  >
                                    Batch ID
                                  </label>
                                  <input
                                    id="batchId"
                                    type="text"
                                    value={newBatchId}
                                    onChange={(e) => setNewBatchId(e.target.value)}
                                    placeholder="PT-2026-0002"
                                    className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#2563EB]"
                                    required
                                  />
                                </div>
                                <div>
                                  <label
                                    htmlFor="drugName"
                                    className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
                                  >
                                    Drug Name
                                  </label>
                                  <input
                                    id="drugName"
                                    type="text"
                                    value={drugName}
                                    onChange={(e) => setDrugName(e.target.value)}
                                    placeholder="Amoxicillin 500mg"
                                    className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#2563EB]"
                                    required
                                  />
                                </div>
                              </div>

                              <div>
                                <label
                                  htmlFor="manufacturerName"
                                  className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
                                >
                                  Manufacturer Name
                                </label>
                                <input
                                  id="manufacturerName"
                                  type="text"
                                  value={manufacturerName}
                                  onChange={(e) => setManufacturerName(e.target.value)}
                                  placeholder="Apex Pharma Labs"
                                  className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#2563EB]"
                                  required
                                />
                              </div>

                              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                  <label
                                    htmlFor="quantity"
                                    className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
                                  >
                                    Quantity (units)
                                  </label>
                                  <input
                                    id="quantity"
                                    type="number"
                                    min={1}
                                    step={1}
                                    value={quantity}
                                    onChange={(e) => setQuantity(e.target.value)}
                                    className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#2563EB]"
                                    required
                                  />
                                </div>
                                <div>
                                  <label
                                    htmlFor="expiryDate"
                                    className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
                                  >
                                    Expiration Date
                                  </label>
                                  <input
                                    id="expiryDate"
                                    type="date"
                                    value={expiryDate}
                                    onChange={(e) => setExpiryDate(e.target.value)}
                                    className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#2563EB]"
                                    required
                                  />
                                </div>
                              </div>

                              <motion.button
                                type="submit"
                                whileTap={{ scale: 0.97 }}
                                disabled={registering || !configured}
                                className="y2k-btn-primary inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50"
                              >
                                {registering ? (
                                  <Loader2 className="relative z-10 h-4 w-4 animate-spin" />
                                ) : (
                                  <PackageCheck className="relative z-10 h-4 w-4" />
                                )}
                                <span className="relative z-10">
                                  Register Batch on Sepolia
                                </span>
                              </motion.button>
                            </form>
                          </div>
                        </section>
                      </FloatingPane>

                      {/* QR Label Generator Window */}
                      <FloatingPane
                        delay={0.85}
                        amplitude={6}
                        duration={7.5}
                        className="xl:col-span-5"
                      >
                        <section className="y2k-window overflow-hidden rounded-2xl">
                          <OsTitleBar
                            title="qr_encoder.dll"
                            meta="PNG"
                            accent="aqua"
                          />
                          <div className="space-y-4 p-5">
                            <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                              <QrCode className="h-5 w-5 text-[#0891B2]" />
                              Batch QR Label
                            </h2>

                            <input
                              id="qrBatchInput"
                              type="text"
                              value={qrBatchId}
                              onChange={(e) => setQrBatchId(e.target.value)}
                              placeholder="PT-2026-0001"
                              className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#0284C7]"
                            />

                            {batchIds.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {batchIds.slice(-6).map((id) => (
                                  <button
                                    key={id}
                                    type="button"
                                    onClick={() => setQrBatchId(id)}
                                    className={`min-h-[32px] rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                                      qrBatchId === id
                                        ? "bg-[#2563EB] text-white"
                                        : "y2k-btn-silver text-[#334155]"
                                    }`}
                                  >
                                    {id}
                                  </button>
                                ))}
                              </div>
                            ) : null}

                            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300/80 bg-white/60 p-4">
                              {qrPayload ? (
                                <>
                                  <div
                                    ref={qrCanvasWrapperRef}
                                    className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs"
                                  >
                                    <QRCodeCanvas
                                      value={qrPayload}
                                      size={164}
                                      level="M"
                                      marginSize={2}
                                    />
                                  </div>
                                  <p className="mt-2.5 font-mono text-xs font-semibold text-[#0284C7]">
                                    {qrBatchId.trim()}
                                  </p>
                                  <div className="mt-3 flex w-full gap-2">
                                    <motion.button
                                      type="button"
                                      whileTap={{ scale: 0.97 }}
                                      onClick={handleDownloadQrPng}
                                      className="y2k-btn-primary inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
                                    >
                                      <Download className="relative z-10 h-3.5 w-3.5" />
                                      <span className="relative z-10">PNG</span>
                                    </motion.button>
                                    <motion.button
                                      type="button"
                                      whileTap={{ scale: 0.97 }}
                                      onClick={() => void handleCopyBatchId()}
                                      className="y2k-btn-silver inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                                    >
                                      {copiedQr ? (
                                        <ClipboardCheck className="h-3.5 w-3.5 text-[#059669]" />
                                      ) : (
                                        <Copy className="h-3.5 w-3.5" />
                                      )}
                                      {copiedQr ? "Copied" : "Copy"}
                                    </motion.button>
                                  </div>
                                </>
                              ) : (
                                <p className="py-6 text-center text-xs text-[#64748B]">
                                  Enter a Batch ID to preview its QR code.
                                </p>
                              )}
                            </div>
                          </div>
                        </section>
                      </FloatingPane>

                      {/* Regulator On-Chain Administration — RECALL BATCH ONLY */}
                      <FloatingPane
                        delay={1.25}
                        amplitude={4.5}
                        duration={7.9}
                        className="xl:col-span-12"
                      >
                        <section className="y2k-window overflow-hidden rounded-2xl border-l-4 border-l-[#E11D48]">
                          <OsTitleBar
                            title="regulator_recall.sys"
                            meta="RECALL ONLY"
                            accent="crimson"
                          />
                          <div className="space-y-4 p-5">
                            <div>
                              <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                                <ShieldAlert className="h-5 w-5 text-[#E11D48]" />
                                Regulator On-Chain Administration
                              </h2>
                              <p className="mt-1 text-xs text-[#334155]">
                                Issue an emergency on-chain batch recall via the protected Admin backend.
                              </p>
                            </div>

                            <form
                              onSubmit={handleRecallBatch}
                              className="grid grid-cols-1 items-end gap-3 md:grid-cols-12"
                            >
                              <div className="md:col-span-4">
                                <label
                                  htmlFor="recallBatchId"
                                  className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
                                >
                                  Batch ID
                                </label>
                                <input
                                  id="recallBatchId"
                                  type="text"
                                  value={recallBatchId}
                                  onChange={(e) => setRecallBatchId(e.target.value)}
                                  placeholder="PT-2026-0001"
                                  className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#E11D48]"
                                  required
                                />
                              </div>
                              <div className="md:col-span-5">
                                <label
                                  htmlFor="recallReason"
                                  className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
                                >
                                  Recall Reason
                                </label>
                                <input
                                  id="recallReason"
                                  type="text"
                                  value={recallReason}
                                  onChange={(e) => setRecallReason(e.target.value)}
                                  placeholder="Packaging integrity issue or safety advisory"
                                  className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#E11D48]"
                                />
                              </div>
                              <div className="md:col-span-3">
                                <motion.button
                                  type="submit"
                                  whileTap={{ scale: 0.97 }}
                                  disabled={recalling || !configured}
                                  className="y2k-btn-crimson inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50"
                                >
                                  {recalling ? (
                                    <Loader2 className="relative z-10 h-4 w-4 animate-spin" />
                                  ) : (
                                    <Ban className="relative z-10 h-4 w-4" />
                                  )}
                                  <span className="relative z-10">
                                    {recalling ? "Recalling..." : "Issue Recall"}
                                  </span>
                                </motion.button>
                              </div>
                            </form>
                          </div>
                        </section>
                      </FloatingPane>
                    </ViewTransition>
                  ) : null}
                </AnimatePresence>
              </div>
            </div>

            {/* Scroll-Scrubbed OS Architecture Window */}
            <ScrollShowcase />
          </main>

          {/* Sticky Thumb-Friendly Mobile Bottom Dock */}
          <nav
            aria-label="Mobile navigation"
            className="y2k-dock fixed inset-x-2 bottom-2 z-30 rounded-2xl px-2.5 pt-2 safe-pb sm:hidden"
          >
            <div className="mx-auto flex max-w-md items-center justify-around gap-1.5">
              {visibleTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`relative flex min-h-[46px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition ${
                      isActive ? "text-white" : "text-[#334155]"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="navPillMobile"
                        transition={SPRING_NAV}
                        className="absolute inset-0 rounded-xl border border-blue-700/50 bg-gradient-to-b from-[#3b82f6] via-[#2563eb] to-[#0891b2] shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]"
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
                  className="flex min-h-[46px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold text-[#334155] active:bg-white/60"
                >
                  <KeyRound className="h-4 w-4 text-[#0284C7]" />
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
      </div>
    </MotionConfig>
  );
}
