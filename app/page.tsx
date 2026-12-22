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
  CONTRACT_ADDRESS,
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
  SPRING_ACCORDION,
  SPRING_NAV,
  StaggerCard,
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
      <div className="flex min-h-[44px] items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-xs text-slate-400">
        <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin text-[#00E5FF]" />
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

const STAGE_BADGE_DARK: Record<BatchStage, string> = {
  [BatchStage.Manufactured]:
    "bg-[#00E5FF]/12 text-[#67e8f9] ring-[#00E5FF]/35",
  [BatchStage.Distributed]:
    "bg-[#F59E0B]/12 text-[#fcd34d] ring-[#F59E0B]/35",
  [BatchStage.AtPharmacy]:
    "bg-indigo-500/15 text-indigo-300 ring-indigo-400/35",
  [BatchStage.Dispensed]:
    "bg-[#10B981]/14 text-[#6ee7b7] ring-[#10B981]/35",
  [BatchStage.Recalled]:
    "bg-[#F43F5E]/15 text-[#fda4af] ring-[#F43F5E]/40",
};

const TAB_PILL_STYLES: Record<
  TabKey,
  { pill: string; text: string }
> = {
  manufacturer: {
    pill: "bg-[#00E5FF] shadow-[0_0_20px_-4px_rgba(0,229,255,0.65)]",
    text: "text-[#050810]",
  },
  custody: {
    pill: "bg-[#F59E0B] shadow-[0_0_20px_-4px_rgba(245,158,11,0.6)]",
    text: "text-[#050810]",
  },
  verify: {
    pill: "bg-[#10B981] shadow-[0_0_20px_-4px_rgba(16,185,129,0.6)]",
    text: "text-[#050810]",
  },
};

const ROLE_META: Record<
  AppRole,
  { label: string; shortLabel: string; badgeClass: string; dotClass: string }
> = {
  ADMIN: {
    label: "Admin",
    shortLabel: "Admin",
    badgeClass: "bg-[#00E5FF]/12 text-[#67e8f9] ring-1 ring-[#00E5FF]/35",
    dotClass: "bg-[#00E5FF]",
  },
  SUPPLY_CHAIN: {
    label: "Supply Chain",
    shortLabel: "Supply",
    badgeClass: "bg-[#F59E0B]/12 text-[#fcd34d] ring-1 ring-[#F59E0B]/35",
    dotClass: "bg-[#F59E0B]",
  },
  VERIFIER: {
    label: "Public Verifier",
    shortLabel: "Guest",
    badgeClass: "bg-white/[0.06] text-slate-300 ring-1 ring-white/15",
    dotClass: "bg-[#10B981]",
  },
};

function StageBadge({ stage }: { stage: BatchStage }) {
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-medium ring-1 ring-inset ${STAGE_BADGE_DARK[stage]}`}
    >
      {STAGE_LABELS[stage]}
    </span>
  );
}

function StageStepper({ stage }: { stage: BatchStage }) {
  if (stage === BatchStage.Recalled) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-4 py-3 text-rose-100">
        <Ban className="h-5 w-5 shrink-0 text-[#F43F5E]" />
        <div>
          <p className="text-sm font-bold">Batch Recalled by Regulator</p>
          <p className="text-xs text-rose-200/85">
            Custody transfers are permanently locked. Do not distribute or dispense.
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
            className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs ${
              isCurrent
                ? step === BatchStage.Distributed
                  ? "border-[#F59E0B]/55 bg-[#F59E0B]/10 text-amber-100"
                  : step === BatchStage.Dispensed
                    ? "border-[#10B981]/55 bg-[#10B981]/10 text-emerald-100"
                    : "border-[#00E5FF]/55 bg-[#00E5FF]/10 text-cyan-100"
                : isComplete
                  ? "border-white/15 bg-white/[0.04] text-slate-200"
                  : "border-white/8 bg-[#050810]/50 text-slate-500"
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                isCurrent
                  ? step === BatchStage.Distributed
                    ? "bg-[#F59E0B] text-[#050810]"
                    : step === BatchStage.Dispensed
                      ? "bg-[#10B981] text-[#050810]"
                      : "bg-[#00E5FF] text-[#050810]"
                  : isComplete
                    ? "bg-[#10B981]/20 text-[#6ee7b7] ring-1 ring-[#10B981]/35"
                    : "bg-white/10 text-slate-400"
              }`}
            >
              {isComplete ? "✓" : `0${index + 1}`}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{STAGE_LABELS[step]}</p>
              <p className="truncate font-mono text-[10px] opacity-75">
                {isCurrent ? "ACTIVE" : isComplete ? "DONE" : "NEXT"}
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
function CustodyAccordion({
  records,
  accentColor = "#00E5FF",
}: {
  records: CustodyRecord[];
  accentColor?: "#00E5FF" | "#F59E0B";
}) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(
    records.length > 0 ? records.length - 1 : null
  );

  if (records.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-white/12 bg-[#050810]/45 px-4 py-4 text-center text-xs text-slate-500">
        No custody events recorded yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-2.5 before:absolute before:bottom-4 before:left-[11px] before:top-4 before:w-px before:bg-white/12">
      {records.map((rec, idx) => {
        const isOpen = expandedIdx === idx;
        return (
          <li key={`${rec.timestamp}-${idx}`} className="relative pl-7">
            <span
              style={{
                backgroundColor: isOpen ? accentColor : "#1e293b",
                borderColor: accentColor,
              }}
              className="absolute left-[5px] top-4 h-3 w-3 rounded-full border-2 transition-transform"
            />
            <div className="overflow-hidden rounded-xl border border-white/10 bg-[#050810]/60 transition hover:border-white/25">
              <button
                type="button"
                onClick={() => setExpandedIdx(isOpen ? null : idx)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <StageBadge stage={rec.stage} />
                  <span className="truncate font-mono text-[11px] text-slate-300">
                    {shortenAddress(rec.from)} → {shortenAddress(rec.to)}
                  </span>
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
                    <div className="space-y-2 border-t border-white/10 px-3.5 py-3 text-[11px]">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                            From Address
                          </p>
                          <p className="break-all font-mono text-slate-300">
                            {rec.from}
                          </p>
                        </div>
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                            To Address
                          </p>
                          <p className="break-all font-mono text-slate-300">
                            {rec.to}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-2">
                        <span className="text-slate-300">
                          {rec.note || "Verified custody checkpoint"}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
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
    success: "border-[#10B981]/40 bg-[#10B981]/10 text-emerald-100",
    error: "border-[#F43F5E]/45 bg-[#F43F5E]/12 text-rose-100",
    warning: "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-amber-100",
    info: "border-[#00E5FF]/40 bg-[#00E5FF]/10 text-cyan-100",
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
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm backdrop-blur-xl ${styles[banner.tone]}`}
        >
          <div className="flex min-w-0 items-start gap-2.5">
            {banner.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
            ) : banner.tone === "error" ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F43F5E]" />
            ) : banner.tone === "warning" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#00E5FF]" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{banner.title}</p>
                {banner.relayed ? (
                  <span className="rounded bg-[#00E5FF]/20 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#00E5FF]">
                    Gasless Relay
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
                  <span>TX {shortenAddress(banner.txHash)}</span>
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
            className="min-h-[32px] shrink-0 rounded-md px-2 text-xs font-medium opacity-75 transition hover:opacity-100"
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

  // Public Verify & Scan is the zero-friction default view
  const [activeTab, setActiveTab] = useState<TabKey>("verify");
  const [wallet, setWallet] = useState<WalletSnapshot | null>(null);
  const [banner, setBanner] = useState<StatusBanner | null>(null);

  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [loadingRegistry, setLoadingRegistry] = useState(false);

  // Tab 1: Manufacture & Recall Only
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

  // Tab 2: Custody Transfer
  const [custodyLookupId, setCustodyLookupId] = useState("PT-2026-0001");
  const [custodyLoading, setCustodyLoading] = useState(false);
  const [custodyBatch, setCustodyBatch] = useState<BatchData | null>(null);
  const [custodyRecords, setCustodyRecords] = useState<CustodyRecord[]>([]);
  const [recipientAddr, setRecipientAddr] = useState("");
  const [nextStage, setNextStage] = useState<BatchStage>(BatchStage.Distributed);
  const [transferNote, setTransferNote] = useState("");
  const [transferring, setTransferring] = useState(false);

  // Tab 3: Verify & Scan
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
        key: "manufacturer",
        label: "Manufacture & Admin",
        mobileLabel: "Admin",
        icon: Factory,
      },
      {
        key: "custody",
        label: "Transfer Custody",
        mobileLabel: "Custody",
        icon: Truck,
      },
      {
        key: "verify",
        label: "Verify & Scan",
        mobileLabel: "Verify",
        icon: ScanLine,
      },
    ];
    if (role === "ADMIN") return all;
    if (role === "SUPPLY_CHAIN") return all.filter((t) => t.key !== "manufacturer");
    return all.filter((t) => t.key === "verify");
  }, [role]);

  // Fetch RBAC session role + relayer status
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
          ? "Full access unlocked: Manufacture & Admin, Transfer Custody, and Verify & Scan."
          : "Access unlocked: Transfer Custody and Verify & Scan.",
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
      // Quietly ignore initial RPC errors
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
    await new Promise((resolve) => setTimeout(resolve, 1350));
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

  // Dynamic KPI values for Verify & Scan
  const kpiTotalScans = verifiedBatch ? verifiedBatch.totalScans : batchIds.length;
  const kpiCounterfeits = verifiedBatch
    ? verifiedBatch.counterfeitFlagged || lastScanAlert
      ? Math.max(1, verifiedBatch.postDispenseScanCount - 1)
      : 0
    : 0;
  const kpiStatus = verifiedBatch
    ? verifiedBatch.counterfeitFlagged || lastScanAlert
      ? { label: "COUNTERFEIT", color: "text-[#F43F5E]" }
      : verifiedBatch.stage === BatchStage.Recalled
        ? { label: "RECALLED", color: "text-[#F43F5E]" }
        : { label: "VERIFIED", color: "text-[#10B981]" }
    : { label: "STANDBY", color: "text-[#00E5FF]" };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-hidden pb-24 text-slate-100 sm:pb-14">
        {/* Interactive Canvas Molecular Constellation Background (z-0) */}
        <MolecularBg />

        {/* App Shell sits cleanly above the canvas (z-10 / sticky z-30) */}
        <div className="relative z-10">
        {/* Floating Glass Navbar */}
        <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#050810]/75 px-3.5 py-2.5 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:gap-4 sm:px-5">
            {/* Brand Logo with Glowing Cyan Pulse Dot */}
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF] shadow-[0_0_20px_-6px_rgba(0,229,255,0.65)]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-extrabold tracking-tight text-white sm:text-base">
                    PharmaTrace
                  </span>
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00E5FF] opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#00E5FF]" />
                  </span>
                  {configured ? (
                    <span className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] text-slate-300 md:inline-flex">
                      {shortenAddress(CONTRACT_ADDRESS)}
                    </span>
                  ) : null}
                </div>
                <p className="hidden truncate font-mono text-[10px] text-slate-500 sm:block">
                  SEPOLIA · CHAIN {TARGET_CHAIN_ID}
                </p>
              </div>
            </div>

            {/* Desktop Sliding Glass Tab Pills (layoutId="navPill") */}
            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 lg:flex"
            >
              {visibleTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                const style = TAB_PILL_STYLES[tab.key];
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`relative flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                      isActive
                        ? style.text
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="navPill"
                        transition={SPRING_NAV}
                        className={`absolute inset-0 rounded-lg ${style.pill}`}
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

            {/* Right Controls: Clean Role Badge + Access / Sign out (no raw wallet address) */}
            <div className="flex shrink-0 items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${currentRoleMeta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${currentRoleMeta.dotClass}`} />
                <span className="hidden sm:inline">{currentRoleMeta.label}</span>
                <span className="sm:hidden">{currentRoleMeta.shortLabel}</span>
              </span>

              {role === "VERIFIER" ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#00E5FF] px-3.5 py-2 text-xs font-bold text-[#050810] shadow-[0_0_20px_-6px_rgba(0,229,255,0.6)] transition hover:bg-[#33ebff]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Access</span>
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => void handleLogout()}
                  disabled={loggingOut}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#F43F5E]/50 hover:text-rose-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </motion.button>
              )}
            </div>
          </div>
        </header>

        <main className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
          {/* Tablet Tab Bar (shown between sm and lg where header nav hides) */}
          <nav
            aria-label="Tablet navigation"
            className="hidden items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] p-1.5 backdrop-blur-xl sm:flex lg:hidden"
          >
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              const style = TAB_PILL_STYLES[tab.key];
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`relative flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold transition-colors ${
                    isActive ? style.text : "text-slate-300 hover:text-white"
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="navPillTablet"
                      transition={SPRING_NAV}
                      className={`absolute inset-0 rounded-xl ${style.pill}`}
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
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 text-xs text-amber-100 backdrop-blur-xl">
              <span>
                Connected wallet is on the wrong network. Switch to{" "}
                <strong>{TARGET_CHAIN_NAME}</strong> (Chain ID {TARGET_CHAIN_ID}).
              </span>
              <button
                type="button"
                onClick={handleSwitchChain}
                className="min-h-[38px] rounded-lg bg-[#F59E0B] px-3 py-1.5 text-xs font-bold text-[#050810] hover:bg-amber-400"
              >
                Switch to {TARGET_CHAIN_NAME}
              </button>
            </div>
          ) : null}

          <NoticeBanner banner={banner} onDismiss={() => setBanner(null)} />

          {/* Main Blur-Fade View Transitions */}
          <AnimatePresence mode="wait">
            {/* TAB 1: MANUFACTURE & ADMIN (RECALL ONLY) */}
            {activeTab === "manufacturer" && role === "ADMIN" ? (
              <ViewTransition key="view-manufacturer" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Register New Batch */}
                <StaggerCard index={0} className="lg:col-span-7">
                  <section className="glass-panel glass-panel-cyan space-y-5 rounded-2xl p-6">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h2 className="flex items-center gap-2 text-base font-bold text-white">
                          <PackageCheck className="h-5 w-5 text-[#00E5FF]" />
                          Register New Batch
                        </h2>
                        <p className="mt-1 text-xs text-slate-400">
                          {relayerEnabled
                            ? "Gasless server relayer active — zero MetaMask popups."
                            : "Protected Admin route active — falls back to wallet if relayer is unset."}
                        </p>
                      </div>
                      <span className="rounded-md bg-[#00E5FF]/12 px-2 py-0.5 font-mono text-[10px] font-bold text-[#00E5FF] ring-1 ring-[#00E5FF]/30">
                        ADMIN
                      </span>
                    </div>

                    <form onSubmit={handleRegisterBatch} className="space-y-4">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="batchId"
                            className="mb-1.5 block text-xs font-semibold text-slate-300"
                          >
                            Batch ID
                          </label>
                          <input
                            id="batchId"
                            type="text"
                            value={newBatchId}
                            onChange={(e) => setNewBatchId(e.target.value)}
                            placeholder="PT-2026-0002"
                            className="obsidian-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                            required
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="drugName"
                            className="mb-1.5 block text-xs font-semibold text-slate-300"
                          >
                            Drug Name
                          </label>
                          <input
                            id="drugName"
                            type="text"
                            value={drugName}
                            onChange={(e) => setDrugName(e.target.value)}
                            placeholder="Amoxicillin 500mg"
                            className="obsidian-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="manufacturerName"
                          className="mb-1.5 block text-xs font-semibold text-slate-300"
                        >
                          Manufacturer Name
                        </label>
                        <input
                          id="manufacturerName"
                          type="text"
                          value={manufacturerName}
                          onChange={(e) => setManufacturerName(e.target.value)}
                          placeholder="Apex Pharma Labs"
                          className="obsidian-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                          required
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="quantity"
                            className="mb-1.5 block text-xs font-semibold text-slate-300"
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
                            className="obsidian-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                            required
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="expiryDate"
                            className="mb-1.5 block text-xs font-semibold text-slate-300"
                          >
                            Expiration Date
                          </label>
                          <input
                            id="expiryDate"
                            type="date"
                            value={expiryDate}
                            onChange={(e) => setExpiryDate(e.target.value)}
                            className="obsidian-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#00E5FF] focus:ring-2 focus:ring-[#00E5FF]/20"
                            required
                          />
                        </div>
                      </div>

                      <motion.button
                        type="submit"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.97 }}
                        disabled={registering || !configured}
                        className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-2.5 text-sm font-bold text-[#050810] shadow-[0_0_24px_-6px_rgba(0,229,255,0.65)] transition hover:bg-[#33ebff] disabled:opacity-50"
                      >
                        {registering ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <PackageCheck className="h-4 w-4" />
                        )}
                        Register Batch on Sepolia
                      </motion.button>
                    </form>
                  </section>
                </StaggerCard>

                {/* Batch QR Label Generator */}
                <StaggerCard index={1} className="lg:col-span-5">
                  <section className="glass-panel glass-panel-cyan space-y-4 rounded-2xl p-6">
                    <div>
                      <h2 className="flex items-center gap-2 text-base font-bold text-white">
                        <QrCode className="h-5 w-5 text-[#00E5FF]" />
                        Batch QR Label
                      </h2>
                      <p className="mt-1 text-xs text-slate-400">
                        Export PNG labels for optical camera or file scanning.
                      </p>
                    </div>

                    <input
                      id="qrBatchInput"
                      type="text"
                      value={qrBatchId}
                      onChange={(e) => setQrBatchId(e.target.value)}
                      placeholder="PT-2026-0001"
                      className="obsidian-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#00E5FF]"
                    />

                    {batchIds.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {batchIds.slice(-6).map((id) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setQrBatchId(id)}
                            className={`min-h-[34px] rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                              qrBatchId === id
                                ? "bg-[#00E5FF] text-[#050810]"
                                : "border border-white/10 bg-white/[0.04] text-slate-300 hover:border-[#00E5FF]/45"
                            }`}
                          >
                            {id}
                          </button>
                        ))}
                      </div>
                    ) : null}

                    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#050810]/60 p-5">
                      {qrPayload ? (
                        <>
                          <div
                            ref={qrCanvasWrapperRef}
                            className="rounded-xl bg-white p-3"
                          >
                            <QRCodeCanvas
                              value={qrPayload}
                              size={172}
                              level="M"
                              marginSize={2}
                            />
                          </div>
                          <p className="mt-3 font-mono text-xs font-semibold text-[#00E5FF]">
                            {qrBatchId.trim()}
                          </p>
                          <div className="mt-3 flex w-full gap-2">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              onClick={handleDownloadQrPng}
                              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#050810] transition hover:bg-slate-200"
                            >
                              <Download className="h-3.5 w-3.5" />
                              PNG
                            </motion.button>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              onClick={() => void handleCopyBatchId()}
                              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white transition hover:border-[#00E5FF]/50"
                            >
                              {copiedQr ? (
                                <ClipboardCheck className="h-3.5 w-3.5 text-[#10B981]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              {copiedQr ? "Copied" : "Copy ID"}
                            </motion.button>
                          </div>
                        </>
                      ) : (
                        <p className="py-6 text-center text-xs text-slate-500">
                          Enter a Batch ID to preview its QR code.
                        </p>
                      )}
                    </div>
                  </section>
                </StaggerCard>

                {/* Regulator On-Chain Administration — RECALL BATCH ONLY */}
                <StaggerCard index={2} className="lg:col-span-12">
                  <section className="glass-panel glass-panel-crimson space-y-4 rounded-2xl border-l-4 border-l-[#F43F5E] p-6">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h2 className="flex items-center gap-2 text-base font-bold text-white">
                          <ShieldAlert className="h-5 w-5 text-[#F43F5E]" />
                          Regulator On-Chain Administration
                        </h2>
                        <p className="mt-1 text-xs text-slate-400">
                          Issue an emergency on-chain batch recall via the protected Admin backend.
                        </p>
                      </div>
                      <span className="rounded-md bg-[#F43F5E]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#fda4af] ring-1 ring-[#F43F5E]/35">
                        RECALL BATCH
                      </span>
                    </div>

                    <form
                      onSubmit={handleRecallBatch}
                      className="grid grid-cols-1 items-end gap-3 md:grid-cols-12"
                    >
                      <div className="md:col-span-4">
                        <label
                          htmlFor="recallBatchId"
                          className="mb-1.5 block text-xs font-semibold text-slate-300"
                        >
                          Batch ID
                        </label>
                        <input
                          id="recallBatchId"
                          type="text"
                          value={recallBatchId}
                          onChange={(e) => setRecallBatchId(e.target.value)}
                          placeholder="e.g. PT-2026-0001"
                          className="obsidian-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#F43F5E] focus:ring-2 focus:ring-[#F43F5E]/20"
                          required
                        />
                      </div>
                      <div className="md:col-span-5">
                        <label
                          htmlFor="recallReason"
                          className="mb-1.5 block text-xs font-semibold text-slate-300"
                        >
                          Recall Reason
                        </label>
                        <input
                          id="recallReason"
                          type="text"
                          value={recallReason}
                          onChange={(e) => setRecallReason(e.target.value)}
                          placeholder="Packaging integrity issue or safety advisory"
                          className="obsidian-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#F43F5E] focus:ring-2 focus:ring-[#F43F5E]/20"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <motion.button
                          type="submit"
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.97 }}
                          disabled={recalling || !configured}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F43F5E] px-4 py-2.5 text-sm font-bold text-white shadow-[0_0_20px_-6px_rgba(244,63,94,0.7)] transition hover:bg-rose-500 disabled:opacity-50"
                        >
                          {recalling ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Ban className="h-4 w-4" />
                          )}
                          {recalling ? "Recalling..." : "Issue Recall"}
                        </motion.button>
                      </div>
                    </form>
                  </section>
                </StaggerCard>
              </ViewTransition>
            ) : null}

            {/* TAB 2: TRANSFER CUSTODY (AMBER GLASS) */}
            {activeTab === "custody" &&
            (role === "ADMIN" || role === "SUPPLY_CHAIN") ? (
              <ViewTransition key="view-custody" className="space-y-6">
                <StaggerCard index={0}>
                  <section className="glass-panel glass-panel-amber space-y-4 rounded-2xl p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="flex items-center gap-2 text-base font-bold text-white">
                        <Truck className="h-5 w-5 text-[#F59E0B]" />
                        Locate Batch &amp; Transfer Custody
                      </h2>
                      <button
                        type="button"
                        onClick={() => void refreshRegistry()}
                        disabled={loadingRegistry || !configured}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-1.5 font-mono text-xs text-slate-300 transition hover:border-[#F59E0B]/45 disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 text-[#F59E0B] ${loadingRegistry ? "animate-spin" : ""}`}
                        />
                        {batchIds.length} batches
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
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          type="text"
                          value={custodyLookupId}
                          onChange={(e) => setCustodyLookupId(e.target.value)}
                          placeholder="PT-2026-0001"
                          className="obsidian-input min-h-[44px] w-full rounded-xl py-2.5 pl-9 pr-3.5 font-mono text-sm outline-none focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20"
                        />
                      </div>
                      <motion.button
                        type="submit"
                        whileTap={{ scale: 0.97 }}
                        disabled={
                          custodyLoading || !configured || !custodyLookupId.trim()
                        }
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-5 py-2.5 text-sm font-bold text-[#050810] transition hover:bg-amber-400 disabled:opacity-50"
                      >
                        {custodyLoading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Search className="h-4 w-4" />
                        )}
                        Load Batch
                      </motion.button>
                    </form>

                    {batchIds.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                          On-chain:
                        </span>
                        {batchIds.map((id) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => void loadBatchForCustody(id)}
                            className={`min-h-[34px] rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                              custodyBatch?.batchId === id
                                ? "bg-[#F59E0B] text-[#050810]"
                                : "border border-white/10 bg-white/[0.04] text-slate-300 hover:border-[#F59E0B]/50"
                            }`}
                          >
                            {id}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </section>
                </StaggerCard>

                {custodyBatch ? (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <StaggerCard index={1} className="lg:col-span-7">
                      <section className="glass-panel glass-panel-amber space-y-5 rounded-2xl p-6">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-xs text-[#F59E0B]">
                              {custodyBatch.batchId}
                            </p>
                            <h3 className="text-xl font-bold text-white">
                              {custodyBatch.drugName}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-400">
                              {custodyBatch.manufacturerName} ·{" "}
                              <span className="font-mono">{custodyBatch.quantity}</span> units · Exp{" "}
                              <span className="font-mono">
                                {formatDateOnly(custodyBatch.expiryDate)}
                              </span>
                            </p>
                          </div>
                          <StageBadge stage={custodyBatch.stage} />
                        </div>

                        <StageStepper stage={custodyBatch.stage} />

                        <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#050810]/60 p-4 text-xs sm:grid-cols-2">
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                              Current Custodian
                            </p>
                            <p className="mt-1 font-mono font-semibold text-white">
                              {shortenAddress(custodyBatch.currentCustodian)}
                            </p>
                          </div>
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                              Lifecycle Rule
                            </p>
                            <p className="mt-1 font-medium text-slate-300">
                              {STAGE_DESCRIPTIONS[custodyBatch.stage]}
                            </p>
                          </div>
                        </div>

                        {allowedStages.length > 0 ? (
                          <form
                            onSubmit={handleTransferCustody}
                            className="space-y-4 border-t border-white/10 pt-5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-sm font-bold text-white">
                                Hand Over Custody
                              </h4>
                              {!relayerEnabled && wallet && !isCurrentCustodian ? (
                                <span className="rounded bg-[#F59E0B]/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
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
                                className="obsidian-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-xs outline-none focus:border-[#F59E0B]"
                                required
                              />
                              <select
                                id="nextStage"
                                value={nextStage}
                                onChange={(e) =>
                                  setNextStage(Number(e.target.value) as BatchStage)
                                }
                                className="obsidian-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#F59E0B]"
                              >
                                {allowedStages.map((s) => (
                                  <option key={s} value={s} className="bg-[#050810]">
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
                              className="obsidian-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#F59E0B]"
                            />

                            <motion.button
                              type="submit"
                              whileTap={{ scale: 0.97 }}
                              disabled={transferring}
                              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-4 py-2.5 text-sm font-bold text-[#050810] transition hover:bg-amber-400 disabled:opacity-50"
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
                          <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-3 text-xs text-emerald-100">
                            <Lock className="mr-1.5 inline h-3.5 w-3.5 text-[#10B981]" />
                            Custody locked: <strong>{STAGE_LABELS[custodyBatch.stage]}</strong>{" "}
                            is a terminal stage and cannot be transferred further.
                          </div>
                        )}
                      </section>
                    </StaggerCard>

                    <StaggerCard index={2} className="lg:col-span-5">
                      <section className="glass-panel glass-panel-amber space-y-4 rounded-2xl p-6">
                        <h3 className="flex items-center justify-between text-sm font-bold text-white">
                          <span>Custody Timeline</span>
                          <span className="font-mono text-xs text-[#F59E0B]">
                            {custodyRecords.length} nodes
                          </span>
                        </h3>
                        <CustodyAccordion
                          records={custodyRecords}
                          accentColor="#F59E0B"
                        />
                      </section>
                    </StaggerCard>
                  </div>
                ) : null}
              </ViewTransition>
            ) : null}

            {/* TAB 3: VERIFY & SCAN (PUBLIC — ZERO WALLET / ZERO LOGIN) */}
            {activeTab === "verify" ? (
              <ViewTransition key="view-verify" className="space-y-6">
                {/* Animated KPI Counters */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <StaggerCard index={0}>
                    <div className="glass-panel glass-panel-cyan rounded-2xl p-4 sm:p-5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                          {verifiedBatch ? "Batch Total Scans" : "Indexed Batches"}
                        </span>
                        <Activity className="h-4 w-4 text-[#00E5FF]" />
                      </div>
                      <p className="mt-2 font-mono text-2xl font-bold text-white sm:text-3xl">
                        <AnimatedCounter value={kpiTotalScans} />
                      </p>
                    </div>
                  </StaggerCard>

                  <StaggerCard index={1}>
                    <div className="glass-panel glass-panel-emerald rounded-2xl p-4 sm:p-5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                          Integrity Status
                        </span>
                        <ShieldCheck className="h-4 w-4 text-[#10B981]" />
                      </div>
                      <p
                        className={`mt-2 font-mono text-xl font-extrabold tracking-tight sm:text-2xl ${kpiStatus.color}`}
                      >
                        {kpiStatus.label}
                      </p>
                    </div>
                  </StaggerCard>

                  <StaggerCard index={2}>
                    <div className="glass-panel glass-panel-crimson rounded-2xl p-4 sm:p-5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                          Counterfeits Flagged
                        </span>
                        <ShieldAlert className="h-4 w-4 text-[#F43F5E]" />
                      </div>
                      <p className="mt-2 font-mono text-2xl font-bold text-white sm:text-3xl">
                        <AnimatedCounter value={kpiCounterfeits} />
                      </p>
                    </div>
                  </StaggerCard>
                </div>

                {/* Main Verify Split Grid */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Scanner & Lookup Card */}
                  <StaggerCard index={1} className="lg:col-span-5">
                    <section className="glass-panel glass-panel-cyan space-y-4 rounded-2xl p-6">
                      <div>
                        <h2 className="flex items-center gap-2 text-base font-bold text-white">
                          <ScanLine className="h-5 w-5 text-[#00E5FF]" />
                          Verify &amp; Scan
                        </h2>
                        <p className="mt-1 text-xs text-slate-400">
                          Zero wallet, zero login. Quick-fill sample{" "}
                          <button
                            type="button"
                            onClick={() => setVerifyInputId("PT-2026-0001")}
                            className="font-mono font-semibold text-[#00E5FF] underline-offset-2 hover:underline"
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
                        whileTap={{ scale: 0.97 }}
                        onClick={() => void handleSimulateScan()}
                        disabled={simulatingScan || !configured}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-2.5 text-xs font-bold text-[#050810] shadow-[0_0_24px_-6px_rgba(0,229,255,0.65)] transition hover:bg-[#33ebff] disabled:opacity-50"
                      >
                        {simulatingScan ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ScanLine className="h-4 w-4" />
                        )}
                        {simulatingScan ? "Scanning Sepolia..." : "Simulate QR Scan"}
                      </motion.button>

                      <QrScannerPanel onDecoded={handleQrDecoded} />

                      <div className="space-y-3 border-t border-white/10 pt-4">
                        <input
                          id="verifyBatchId"
                          type="text"
                          value={verifyInputId}
                          onChange={(e) => setVerifyInputId(e.target.value)}
                          placeholder="PT-2026-0001"
                          className="obsidian-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#00E5FF]"
                        />
                        <div className="relative">
                          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                          <input
                            id="scanLocation"
                            type="text"
                            value={scanLocation}
                            onChange={(e) => setScanLocation(e.target.value)}
                            placeholder="Scan location (optional)"
                            className="obsidian-input min-h-[44px] w-full rounded-xl py-2 pl-9 pr-3.5 text-sm outline-none focus:border-[#00E5FF]"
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
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-bold text-slate-100 transition hover:border-[#00E5FF]/55 disabled:opacity-50"
                          >
                            {verifyLoading ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Search className="h-4 w-4 text-[#00E5FF]" />
                            )}
                            Verify (Read-Only)
                          </motion.button>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            onClick={() => void handleLogScan()}
                            disabled={
                              loggingScan || !configured || !verifyInputId.trim()
                            }
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#10B981] px-3 py-2 text-xs font-bold text-[#050810] transition hover:bg-emerald-400 disabled:opacity-50"
                          >
                            {loggingScan ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <ShieldCheck className="h-4 w-4" />
                            )}
                            Log On-Chain Scan
                          </motion.button>
                        </div>
                      </div>
                    </section>
                  </StaggerCard>

                  {/* Verification Result + Interactive Custody Accordion */}
                  <StaggerCard index={2} className="lg:col-span-7">
                    <section className="glass-panel glass-panel-emerald space-y-5 rounded-2xl p-6">
                      {!verifiedBatch ? (
                        <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 text-center">
                          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#00E5FF]/30 bg-[#00E5FF]/10 text-[#00E5FF]">
                            <ShieldCheck className="h-7 w-7" />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-white">
                              Ready to Verify on Sepolia
                            </p>
                            <p className="mt-1 max-w-xs text-xs text-slate-400">
                              Click <strong>Simulate QR Scan</strong> or{" "}
                              <strong>Verify (Read-Only)</strong> to inspect{" "}
                              <code className="font-mono text-[#00E5FF]">
                                PT-2026-0001
                              </code>
                              .
                            </p>
                          </div>
                        </div>
                      ) : (
                        <>
                          {/* Certificate vs Counterfeit Alert Reveal */}
                          <AnimatePresence mode="wait">
                            {verifiedBatch.counterfeitFlagged || lastScanAlert ? (
                              <motion.div
                                key={`counterfeit-${verifiedBatch.batchId}`}
                                initial={{ opacity: 0, scale: 0.96, x: 0 }}
                                animate={{
                                  opacity: 1,
                                  scale: 1,
                                  x: [0, -6, 6, -4, 4, 0],
                                }}
                                exit={{ opacity: 0, scale: 0.96 }}
                                transition={{
                                  opacity: { duration: 0.22 },
                                  scale: { duration: 0.22 },
                                  x: { duration: 0.42, ease: "easeOut" },
                                }}
                                className="alert-crimson-pulse flex items-start gap-3 rounded-2xl border-2 border-[#F43F5E] bg-[#F43F5E]/15 p-4 text-rose-100"
                              >
                                <ShieldAlert className="mt-0.5 h-7 w-7 shrink-0 text-[#F43F5E]" />
                                <div>
                                  <p className="text-sm font-extrabold tracking-tight sm:text-base">
                                    COUNTERFEIT ALERT
                                  </p>
                                  <p className="mt-1 text-xs leading-relaxed text-rose-200/90">
                                    Flagged after{" "}
                                    <strong className="font-mono text-white">
                                      {verifiedBatch.postDispenseScanCount}
                                    </strong>{" "}
                                    post-dispense scans. This QR code may be cloned
                                    or attached to counterfeit packaging.
                                  </p>
                                </div>
                              </motion.div>
                            ) : verifiedBatch.stage === BatchStage.Recalled ? (
                              <motion.div
                                key={`recalled-${verifiedBatch.batchId}`}
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0 }}
                                className="flex items-start gap-3 rounded-2xl border-2 border-[#F43F5E] bg-[#F43F5E]/15 p-4 text-rose-100"
                              >
                                <Ban className="mt-0.5 h-6 w-6 shrink-0 text-[#F43F5E]" />
                                <div>
                                  <p className="text-sm font-extrabold">
                                    RECALLED BATCH — Do Not Use
                                  </p>
                                  <p className="mt-1 text-xs text-rose-200/90">
                                    Recalled by regulator. Inspect the custody
                                    timeline below.
                                  </p>
                                </div>
                              </motion.div>
                            ) : (
                              <motion.div
                                key={`authentic-${verifiedBatch.batchId}`}
                                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0 }}
                                transition={SPRING_NAV}
                                className="flex items-start gap-3 rounded-2xl border border-[#10B981]/50 bg-[#10B981]/12 p-4 text-emerald-100"
                              >
                                <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-[#10B981]" />
                                <div>
                                  <p className="text-sm font-bold sm:text-base">
                                    Authentic Medicine Verified
                                  </p>
                                  <p className="mt-0.5 text-xs text-emerald-200/90">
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
                              <p className="font-mono text-xs text-[#00E5FF]">
                                {verifiedBatch.batchId}
                              </p>
                              <h3 className="text-xl font-bold text-white">
                                {verifiedBatch.drugName}
                              </h3>
                              <p className="text-xs text-slate-400">
                                {verifiedBatch.manufacturerName}
                              </p>
                            </div>
                            <StageBadge stage={verifiedBatch.stage} />
                          </div>

                          <StageStepper stage={verifiedBatch.stage} />

                          <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#050810]/60 p-4 text-xs sm:grid-cols-4">
                            <div>
                              <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                Quantity
                              </p>
                              <p className="mt-1 font-mono font-bold text-white">
                                {verifiedBatch.quantity}
                              </p>
                            </div>
                            <div>
                              <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                Expiry
                              </p>
                              <p className="mt-1 font-mono font-bold text-white">
                                {formatDateOnly(verifiedBatch.expiryDate)}
                              </p>
                            </div>
                            <div>
                              <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                Total Scans
                              </p>
                              <p className="mt-1 font-mono font-bold text-white">
                                {verifiedBatch.totalScans}
                              </p>
                            </div>
                            <div>
                              <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                Post-Dispense
                              </p>
                              <p
                                className={`mt-1 font-mono font-bold ${
                                  verifiedBatch.postDispenseScanCount > 1
                                    ? "text-[#F43F5E]"
                                    : "text-[#10B981]"
                                }`}
                              >
                                {verifiedBatch.postDispenseScanCount}
                              </p>
                            </div>
                          </div>

                          {/* Interactive Custody Timeline Accordion */}
                          <div className="space-y-2.5">
                            <h4 className="flex items-center justify-between text-sm font-bold text-white">
                              <span>Custody Timeline (click node to expand)</span>
                              <span className="font-mono text-xs text-[#00E5FF]">
                                {verifiedCustody.length} nodes
                              </span>
                            </h4>
                            <CustodyAccordion records={verifiedCustody} />
                          </div>

                          {/* Scan Audit Log */}
                          <div className="space-y-2.5">
                            <h4 className="flex items-center justify-between text-sm font-bold text-white">
                              <span>On-Chain Scan Audit Log</span>
                              <span className="font-mono text-xs text-slate-400">
                                {verifiedScans.length} records
                              </span>
                            </h4>
                            {verifiedScans.length === 0 ? (
                              <p className="rounded-xl border border-dashed border-white/12 bg-[#050810]/45 px-4 py-4 text-center text-xs text-slate-500">
                                No scans logged on-chain yet.
                              </p>
                            ) : (
                              <ul className="space-y-2">
                                {verifiedScans.map((scan, idx) => (
                                  <li
                                    key={`${scan.timestamp}-${idx}`}
                                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                                      scan.flaggedCounterfeit
                                        ? "border-[#F43F5E]/45 bg-[#F43F5E]/10"
                                        : "border-white/10 bg-[#050810]/55"
                                    }`}
                                  >
                                    <div className="space-y-1">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <StageBadge stage={scan.stageAtScan} />
                                        {scan.flaggedCounterfeit ? (
                                          <span className="inline-flex items-center gap-1 rounded bg-[#F43F5E] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                                            <AlertTriangle className="h-3 w-3" />
                                            COUNTERFEIT
                                          </span>
                                        ) : null}
                                      </div>
                                      <p className="text-[11px] text-slate-400">
                                        {scan.location || "Unspecified"} ·{" "}
                                        <span className="font-mono text-slate-300">
                                          {shortenAddress(scan.scanner)}
                                        </span>
                                      </p>
                                    </div>
                                    <span className="font-mono text-[11px] text-slate-500">
                                      {formatTimestamp(scan.timestamp)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </>
                      )}
                    </section>
                  </StaggerCard>
                </div>
              </ViewTransition>
            ) : null}
          </AnimatePresence>

          {/* Scroll-Scrubbed Clinical Architecture Showcase */}
          <ScrollShowcase />
        </main>

        {/* Thumb-Friendly Sticky Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#050810]/90 px-3 pt-2 backdrop-blur-xl safe-pb sm:hidden"
        >
          <div className="mx-auto flex max-w-md items-center justify-around gap-1.5">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              const style = TAB_PILL_STYLES[tab.key];
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`relative flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold transition ${
                    isActive ? style.text : "text-slate-400"
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="navPillMobile"
                      transition={SPRING_NAV}
                      className={`absolute inset-0 rounded-xl ${style.pill}`}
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
                className="flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold text-slate-400 active:bg-white/10"
              >
                <KeyRound className="h-4 w-4 text-[#00E5FF]" />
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
