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
      <div className="flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-[#64748B]">
        <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin text-[#2563EB]" />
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

const STAGE_BADGE_CLINICAL: Record<BatchStage, string> = {
  [BatchStage.Manufactured]: "bg-blue-50 text-[#1D4ED8] ring-blue-200",
  [BatchStage.Distributed]: "bg-amber-50 text-[#B45309] ring-amber-200",
  [BatchStage.AtPharmacy]: "bg-indigo-50 text-[#4338CA] ring-indigo-200",
  [BatchStage.Dispensed]: "bg-[#ECFDF5] text-[#059669] ring-emerald-200",
  [BatchStage.Recalled]: "bg-[#FEF2F2] text-[#DC2626] ring-red-200",
};

const ROLE_META: Record<
  AppRole,
  { label: string; shortLabel: string; badgeClass: string; dotClass: string }
> = {
  ADMIN: {
    label: "Admin",
    shortLabel: "Admin",
    badgeClass: "bg-blue-50 text-[#1D4ED8] ring-1 ring-blue-200",
    dotClass: "bg-[#2563EB]",
  },
  SUPPLY_CHAIN: {
    label: "Supply Chain",
    shortLabel: "Supply",
    badgeClass: "bg-slate-100 text-[#1E293B] ring-1 ring-slate-200",
    dotClass: "bg-[#1E293B]",
  },
  VERIFIER: {
    label: "Public Verifier",
    shortLabel: "Guest",
    badgeClass: "bg-[#ECFDF5] text-[#059669] ring-1 ring-emerald-200",
    dotClass: "bg-[#059669]",
  },
};

function StageBadge({ stage }: { stage: BatchStage }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${STAGE_BADGE_CLINICAL[stage]}`}
    >
      {STAGE_LABELS[stage]}
    </span>
  );
}

function StageStepper({ stage }: { stage: BatchStage }) {
  if (stage === BatchStage.Recalled) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-[#FEF2F2] px-4 py-3 text-[#DC2626]">
        <Ban className="h-5 w-5 shrink-0" />
        <div>
          <p className="text-sm font-bold">Batch Recalled by Regulator</p>
          <p className="text-xs text-red-700/90">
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
                ? step === BatchStage.Dispensed
                  ? "border-emerald-300 bg-[#ECFDF5] text-[#065F46]"
                  : "border-blue-200 bg-blue-50 text-[#1E3A8A]"
                : isComplete
                  ? "border-slate-200 bg-white text-[#0F172A]"
                  : "border-slate-200/70 bg-slate-50/80 text-[#64748B]"
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-bold ${
                isCurrent
                  ? step === BatchStage.Dispensed
                    ? "bg-[#059669] text-white"
                    : "bg-[#2563EB] text-white"
                  : isComplete
                    ? "bg-[#ECFDF5] text-[#059669] ring-1 ring-emerald-200"
                    : "bg-slate-200/80 text-[#64748B]"
              }`}
            >
              {isComplete ? "✓" : index + 1}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{STAGE_LABELS[step]}</p>
              <p className="truncate text-[10px] opacity-75">
                {isCurrent ? "Current" : isComplete ? "Completed" : "Pending"}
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
      <p className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-4 text-center text-xs text-[#64748B]">
        No custody events recorded yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-2.5 before:absolute before:bottom-4 before:left-[11px] before:top-4 before:w-px before:bg-slate-200">
      {records.map((rec, idx) => {
        const isOpen = expandedIdx === idx;
        return (
          <li key={`${rec.timestamp}-${idx}`} className="relative pl-7">
            <span
              className={`absolute left-[5px] top-4 h-3 w-3 rounded-full border-2 border-[#2563EB] transition-colors ${
                isOpen ? "bg-[#2563EB]" : "bg-white"
              }`}
            />
            <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-[#F8FAFC] transition hover:border-slate-300">
              <button
                type="button"
                onClick={() => setExpandedIdx(isOpen ? null : idx)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <StageBadge stage={rec.stage} />
                  <span className="truncate font-mono text-[11px] text-[#475569]">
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
                    <div className="space-y-2 border-t border-slate-200/80 bg-white px-3.5 py-3 text-[11px]">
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
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                        <span className="text-[#475569]">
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
    success: "border-emerald-200 bg-[#ECFDF5] text-[#065F46]",
    error: "border-red-200 bg-[#FEF2F2] text-[#991B1B]",
    warning: "border-amber-200 bg-amber-50 text-[#92400E]",
    info: "border-blue-200 bg-blue-50 text-[#1E3A8A]",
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
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-sm ${styles[banner.tone]}`}
        >
          <div className="flex min-w-0 items-start gap-2.5">
            {banner.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
            ) : banner.tone === "error" ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
            ) : banner.tone === "warning" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{banner.title}</p>
                {banner.relayed ? (
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#1E293B] ring-1 ring-slate-200">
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
      // Diagnostic already logged by withReadContract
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

  // Dynamic KPI values
  const kpiTotalScans = verifiedBatch ? verifiedBatch.totalScans : batchIds.length;
  const kpiCounterfeits = verifiedBatch
    ? verifiedBatch.counterfeitFlagged || lastScanAlert
      ? Math.max(1, verifiedBatch.postDispenseScanCount - 1)
      : 0
    : 0;
  const kpiStatus = verifiedBatch
    ? verifiedBatch.counterfeitFlagged || lastScanAlert
      ? { label: "Counterfeit Alert", color: "text-[#DC2626]" }
      : verifiedBatch.stage === BatchStage.Recalled
        ? { label: "Recalled", color: "text-[#DC2626]" }
        : { label: "Verified Authentic", color: "text-[#059669]" }
    : { label: "Ready to Verify", color: "text-[#2563EB]" };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-hidden pb-24 text-[#0F172A] sm:pb-16">
        {/* Soft porcelain canvas + delicate slate-blue/teal MolecularBg constellation (z-0) */}
        <MolecularBg />

        {/* App shell cleanly above canvas (z-10) */}
        <div className="relative z-10">
          {/* Clean Frosted-White Floating Navbar (NO raw hex wallet or contract pills) */}
          <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 rounded-2xl border border-slate-900/8 bg-white/85 px-4 py-2.5 shadow-[0_14px_38px_-18px_rgba(15,23,42,0.16)] backdrop-blur-xl sm:gap-4 sm:px-5">
              {/* Brand */}
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1E293B] text-white shadow-sm">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-extrabold tracking-tight text-[#0F172A] sm:text-base">
                      PharmaTrace
                    </span>
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669]" />
                  </div>
                  <p className="hidden truncate text-[11px] font-medium text-[#64748B] sm:block">
                    Clinical provenance &amp; verification
                  </p>
                </div>
              </div>

              {/* Desktop Pill Tabs with layoutId="navPill" */}
              <nav
                aria-label="Primary navigation"
                className="hidden items-center gap-1 rounded-xl border border-slate-200/80 bg-[#F4F6FA] p-1 lg:flex"
              >
                {visibleTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`relative flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        isActive
                          ? "text-white"
                          : "text-[#475569] hover:text-[#0F172A]"
                      }`}
                    >
                      {isActive ? (
                        <motion.span
                          layoutId="navPill"
                          transition={SPRING_NAV}
                          className="absolute inset-0 rounded-lg bg-[#1E293B] shadow-sm"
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
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${currentRoleMeta.badgeClass}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${currentRoleMeta.dotClass}`}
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
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8]"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Access</span>
                  </motion.button>
                ) : (
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => void handleLogout()}
                    disabled={loggingOut}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#475569] transition hover:border-red-200 hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Sign out</span>
                  </motion.button>
                )}
              </div>
            </div>
          </header>

          <main className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6 sm:py-9">
            {/* Editorial Heading Strip */}
            <div className="space-y-1.5 pb-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#64748B]">
                Ethereum Sepolia · Verified Supply Ledger
              </p>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
                {activeTab === "manufacturer"
                  ? "Manufacture, label, and recall batches"
                  : activeTab === "custody"
                    ? "Track every supply-chain handover"
                    : "Verify medicine authenticity in seconds"}
              </h1>
              <p className="max-w-2xl text-sm text-[#475569]">
                {activeTab === "manufacturer"
                  ? "Issue verified batches with downloadable QR labels or trigger an emergency on-chain recall."
                  : activeTab === "custody"
                    ? "Inspect immutable chain-of-custody checkpoints and submit verified handovers."
                    : "Zero wallet or login required. Scan a package QR code or inspect sample batch "}
                {activeTab === "verify" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setVerifyInputId("PT-2026-0001")}
                      className="font-mono font-semibold text-[#2563EB] underline-offset-2 hover:underline"
                    >
                      PT-2026-0001
                    </button>
                    .
                  </>
                ) : null}
              </p>
            </div>

            {/* Tablet Navigation Bar (sm to lg) */}
            <nav
              aria-label="Tablet navigation"
              className="hidden items-center gap-1.5 rounded-2xl border border-slate-900/8 bg-white/85 p-1.5 shadow-sm backdrop-blur-xl sm:flex lg:hidden"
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
                        : "text-[#475569] hover:text-[#0F172A]"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="navPillTablet"
                        transition={SPRING_NAV}
                        className="absolute inset-0 rounded-xl bg-[#1E293B] shadow-sm"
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
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-[#92400E]">
                <span>
                  Connected wallet is on the wrong network. Switch to{" "}
                  <strong>{TARGET_CHAIN_NAME}</strong> (Chain ID {TARGET_CHAIN_ID}).
                </span>
                <button
                  type="button"
                  onClick={handleSwitchChain}
                  className="min-h-[38px] rounded-lg bg-[#1E293B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F172A]"
                >
                  Switch to {TARGET_CHAIN_NAME}
                </button>
              </div>
            ) : null}

            <NoticeBanner banner={banner} onDismiss={() => setBanner(null)} />

            {/* Spatial Blur-Fade Tab Transitions */}
            <AnimatePresence mode="wait">
              {/* TAB 1: MANUFACTURE & ADMIN (RECALL ONLY) */}
              {activeTab === "manufacturer" && role === "ADMIN" ? (
                <ViewTransition
                  key="view-manufacturer"
                  className="grid grid-cols-1 gap-6 lg:grid-cols-12"
                >
                  {/* Register New Batch */}
                  <FloatingPane
                    delay={0.2}
                    amplitude={5}
                    duration={6.6}
                    className="lg:col-span-7"
                  >
                    <section className="porcelain-card h-full space-y-5 rounded-2xl p-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                            <PackageCheck className="h-5 w-5 text-[#2563EB]" />
                            Register New Batch
                          </h2>
                          <p className="mt-1 text-xs text-[#475569]">
                            {relayerEnabled
                              ? "Server relayer active — gasless registration with zero wallet popups."
                              : "Protected Admin route active — uses wallet fallback if relayer is unset."}
                          </p>
                        </div>
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] ring-1 ring-blue-200">
                          Admin
                        </span>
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
                              className="porcelain-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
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
                              className="porcelain-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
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
                            className="porcelain-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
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
                              className="porcelain-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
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
                              className="porcelain-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                              required
                            />
                          </div>
                        </div>

                        <motion.button
                          type="submit"
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          disabled={registering || !configured}
                          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1E293B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0F172A] disabled:opacity-50"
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
                  </FloatingPane>

                  {/* Batch QR Label Generator */}
                  <FloatingPane
                    delay={0.9}
                    amplitude={6}
                    duration={7.4}
                    className="lg:col-span-5"
                  >
                    <section className="porcelain-card h-full space-y-4 rounded-2xl p-6">
                      <div>
                        <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                          <QrCode className="h-5 w-5 text-[#2563EB]" />
                          Batch QR Label
                        </h2>
                        <p className="mt-1 text-xs text-[#475569]">
                          Export PNG labels for optical camera or file scanning.
                        </p>
                      </div>

                      <input
                        id="qrBatchInput"
                        type="text"
                        value={qrBatchId}
                        onChange={(e) => setQrBatchId(e.target.value)}
                        placeholder="PT-2026-0001"
                        className="porcelain-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#2563EB]"
                      />

                      {batchIds.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {batchIds.slice(-6).map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setQrBatchId(id)}
                              className={`min-h-[34px] rounded-full px-3 py-1 font-mono text-[11px] font-medium transition ${
                                qrBatchId === id
                                  ? "bg-[#1E293B] text-white"
                                  : "border border-slate-200 bg-[#F8FAFC] text-[#475569] hover:border-slate-300"
                              }`}
                            >
                              {id}
                            </button>
                          ))}
                        </div>
                      ) : null}

                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-5">
                        {qrPayload ? (
                          <>
                            <div
                              ref={qrCanvasWrapperRef}
                              className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs"
                            >
                              <QRCodeCanvas
                                value={qrPayload}
                                size={172}
                                level="M"
                                marginSize={2}
                              />
                            </div>
                            <p className="mt-3 font-mono text-xs font-semibold text-[#1E293B]">
                              {qrBatchId.trim()}
                            </p>
                            <div className="mt-3 flex w-full gap-2">
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                onClick={handleDownloadQrPng}
                                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#1D4ED8]"
                              >
                                <Download className="h-3.5 w-3.5" />
                                PNG
                              </motion.button>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                onClick={() => void handleCopyBatchId()}
                                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50"
                              >
                                {copiedQr ? (
                                  <ClipboardCheck className="h-3.5 w-3.5 text-[#059669]" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                {copiedQr ? "Copied" : "Copy ID"}
                              </motion.button>
                            </div>
                          </>
                        ) : (
                          <p className="py-6 text-center text-xs text-[#64748B]">
                            Enter a Batch ID to preview its QR code.
                          </p>
                        )}
                      </div>
                    </section>
                  </FloatingPane>

                  {/* Regulator On-Chain Administration — RECALL BATCH ONLY */}
                  <FloatingPane
                    delay={1.3}
                    amplitude={4.5}
                    duration={7.8}
                    className="lg:col-span-12"
                  >
                    <section className="porcelain-card space-y-4 rounded-2xl border-l-4 border-l-[#DC2626] p-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                            <ShieldAlert className="h-5 w-5 text-[#DC2626]" />
                            Regulator On-Chain Administration
                          </h2>
                          <p className="mt-1 text-xs text-[#475569]">
                            Issue an emergency on-chain batch recall via the protected Admin backend.
                          </p>
                        </div>
                        <span className="rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#DC2626] ring-1 ring-red-200">
                          Recall Batch
                        </span>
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
                            className="porcelain-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-red-100"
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
                            className="porcelain-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-red-100"
                          />
                        </div>
                        <div className="md:col-span-3">
                          <motion.button
                            type="submit"
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.98 }}
                            disabled={recalling || !configured}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-50"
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
                  </FloatingPane>
                </ViewTransition>
              ) : null}

              {/* TAB 2: TRANSFER CUSTODY */}
              {activeTab === "custody" &&
              (role === "ADMIN" || role === "SUPPLY_CHAIN") ? (
                <ViewTransition key="view-custody" className="space-y-6">
                  <FloatingPane delay={0.15} amplitude={4.5} duration={6.8}>
                    <section className="porcelain-card space-y-4 rounded-2xl p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                          <Truck className="h-5 w-5 text-[#2563EB]" />
                          Locate Batch &amp; Transfer Custody
                        </h2>
                        <button
                          type="button"
                          onClick={() => void refreshRegistry()}
                          disabled={loadingRegistry || !configured}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#475569] transition hover:border-slate-300 disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 text-[#2563EB] ${loadingRegistry ? "animate-spin" : ""}`}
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
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                          <input
                            type="text"
                            value={custodyLookupId}
                            onChange={(e) => setCustodyLookupId(e.target.value)}
                            placeholder="PT-2026-0001"
                            className="porcelain-input min-h-[44px] w-full rounded-xl py-2.5 pl-9 pr-3.5 font-mono text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                          />
                        </div>
                        <motion.button
                          type="submit"
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          disabled={
                            custodyLoading || !configured || !custodyLookupId.trim()
                          }
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1E293B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0F172A] disabled:opacity-50"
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
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                            On-chain:
                          </span>
                          {batchIds.map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => void loadBatchForCustody(id)}
                              className={`min-h-[34px] rounded-full px-3 py-1 font-mono text-[11px] font-medium transition ${
                                custodyBatch?.batchId === id
                                  ? "bg-[#1E293B] text-white"
                                  : "border border-slate-200 bg-[#F8FAFC] text-[#475569] hover:border-slate-300"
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
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                      <FloatingPane
                        delay={0.5}
                        amplitude={5.5}
                        duration={7.2}
                        className="lg:col-span-7"
                      >
                        <section className="porcelain-card h-full space-y-5 rounded-2xl p-6">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="font-mono text-xs font-semibold text-[#2563EB]">
                                {custodyBatch.batchId}
                              </p>
                              <h3 className="text-xl font-bold text-[#0F172A]">
                                {custodyBatch.drugName}
                              </h3>
                              <p className="mt-0.5 text-xs text-[#475569]">
                                {custodyBatch.manufacturerName} · {custodyBatch.quantity}{" "}
                                units · Exp{" "}
                                <span className="font-mono">
                                  {formatDateOnly(custodyBatch.expiryDate)}
                                </span>
                              </p>
                            </div>
                            <StageBadge stage={custodyBatch.stage} />
                          </div>

                          <StageStepper stage={custodyBatch.stage} />

                          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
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
                              <p className="mt-1 font-medium text-[#475569]">
                                {STAGE_DESCRIPTIONS[custodyBatch.stage]}
                              </p>
                            </div>
                          </div>

                          {allowedStages.length > 0 ? (
                            <form
                              onSubmit={handleTransferCustody}
                              className="space-y-4 border-t border-slate-200 pt-5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h4 className="text-sm font-bold text-[#0F172A]">
                                  Hand Over Custody
                                </h4>
                                {!relayerEnabled && wallet && !isCurrentCustodian ? (
                                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-[#B45309] ring-1 ring-amber-200">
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
                                  className="porcelain-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-xs outline-none focus:border-[#2563EB]"
                                  required
                                />
                                <select
                                  id="nextStage"
                                  value={nextStage}
                                  onChange={(e) =>
                                    setNextStage(Number(e.target.value) as BatchStage)
                                  }
                                  className="porcelain-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#2563EB]"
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
                                className="porcelain-input min-h-[44px] w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-[#2563EB]"
                              />

                              <motion.button
                                type="submit"
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.98 }}
                                disabled={transferring}
                                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:opacity-50"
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
                            <div className="rounded-xl border border-emerald-200 bg-[#ECFDF5] px-4 py-3 text-xs font-medium text-[#065F46]">
                              <Lock className="mr-1.5 inline h-3.5 w-3.5 text-[#059669]" />
                              Custody locked:{" "}
                              <strong>{STAGE_LABELS[custodyBatch.stage]}</strong> is a
                              terminal stage and cannot be transferred further.
                            </div>
                          )}
                        </section>
                      </FloatingPane>

                      <FloatingPane
                        delay={1.0}
                        amplitude={6}
                        duration={7.6}
                        className="lg:col-span-5"
                      >
                        <section className="porcelain-card h-full space-y-4 rounded-2xl p-6">
                          <h3 className="flex items-center justify-between text-sm font-bold text-[#0F172A]">
                            <span>Custody Timeline</span>
                            <span className="text-xs font-medium text-[#64748B]">
                              {custodyRecords.length} nodes
                            </span>
                          </h3>
                          <CustodyAccordion records={custodyRecords} />
                        </section>
                      </FloatingPane>
                    </div>
                  ) : null}
                </ViewTransition>
              ) : null}

              {/* TAB 3: VERIFY & SCAN (PUBLIC — ZERO WALLET / ZERO LOGIN) */}
              {activeTab === "verify" ? (
                <ViewTransition key="view-verify" className="space-y-6">
                  {/* Zero-Gravity Floating KPI Row */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <FloatingPane delay={0} amplitude={5} duration={5.8}>
                      <div className="porcelain-card h-full rounded-2xl p-5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                            {verifiedBatch ? "Batch Total Scans" : "Indexed Batches"}
                          </span>
                          <Activity className="h-4 w-4 text-[#2563EB]" />
                        </div>
                        <p className="mt-2.5 text-3xl font-extrabold tracking-tight text-[#0F172A]">
                          <AnimatedCounter value={kpiTotalScans} />
                        </p>
                      </div>
                    </FloatingPane>

                    <FloatingPane delay={0.7} amplitude={6} duration={6.7}>
                      <div className="porcelain-card h-full rounded-2xl p-5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                            Integrity Status
                          </span>
                          <ShieldCheck className="h-4 w-4 text-[#059669]" />
                        </div>
                        <p
                          className={`mt-2.5 text-2xl font-extrabold tracking-tight ${kpiStatus.color}`}
                        >
                          {kpiStatus.label}
                        </p>
                      </div>
                    </FloatingPane>

                    <FloatingPane delay={1.2} amplitude={5.5} duration={7.5}>
                      <div className="porcelain-card h-full rounded-2xl p-5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                            Counterfeits Flagged
                          </span>
                          <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
                        </div>
                        <p className="mt-2.5 text-3xl font-extrabold tracking-tight text-[#0F172A]">
                          <AnimatedCounter value={kpiCounterfeits} />
                        </p>
                      </div>
                    </FloatingPane>
                  </div>

                  {/* Main Verify Split Grid */}
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    {/* Floating Scanner Card */}
                    <FloatingPane
                      delay={0.4}
                      amplitude={6}
                      duration={7.2}
                      className="lg:col-span-5"
                    >
                      <section className="porcelain-card h-full space-y-4 rounded-2xl p-6">
                        <div>
                          <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                            <ScanLine className="h-5 w-5 text-[#2563EB]" />
                            Verify &amp; Scan
                          </h2>
                          <p className="mt-1 text-xs text-[#475569]">
                            Quick-fill sample{" "}
                            <button
                              type="button"
                              onClick={() => setVerifyInputId("PT-2026-0001")}
                              className="font-mono font-semibold text-[#2563EB] underline-offset-2 hover:underline"
                            >
                              PT-2026-0001
                            </button>{" "}
                            and scan directly from Ethereum Sepolia.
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
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:opacity-50"
                        >
                          {simulatingScan ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <ScanLine className="h-4 w-4" />
                          )}
                          {simulatingScan ? "Scanning Sepolia..." : "Simulate QR Scan"}
                        </motion.button>

                        <QrScannerPanel onDecoded={handleQrDecoded} />

                        <div className="space-y-3 border-t border-slate-200 pt-4">
                          <input
                            id="verifyBatchId"
                            type="text"
                            value={verifyInputId}
                            onChange={(e) => setVerifyInputId(e.target.value)}
                            placeholder="PT-2026-0001"
                            className="porcelain-input min-h-[44px] w-full rounded-xl px-3.5 py-2 font-mono text-sm outline-none focus:border-[#2563EB]"
                          />
                          <div className="relative">
                            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                            <input
                              id="scanLocation"
                              type="text"
                              value={scanLocation}
                              onChange={(e) => setScanLocation(e.target.value)}
                              placeholder="Scan location (optional)"
                              className="porcelain-input min-h-[44px] w-full rounded-xl py-2 pl-9 pr-3.5 text-sm outline-none focus:border-[#2563EB]"
                            />
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <motion.button
                              type="button"
                              whileHover={{ y: -1 }}
                              whileTap={{ scale: 0.98 }}
                              onClick={() => void loadBatchForVerify(verifyInputId)}
                              disabled={
                                verifyLoading || !configured || !verifyInputId.trim()
                              }
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
                            >
                              {verifyLoading ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Search className="h-4 w-4 text-[#2563EB]" />
                              )}
                              Verify (Read-Only)
                            </motion.button>
                            <motion.button
                              type="button"
                              whileHover={{ y: -1 }}
                              whileTap={{ scale: 0.98 }}
                              onClick={() => void handleLogScan()}
                              disabled={
                                loggingScan || !configured || !verifyInputId.trim()
                              }
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1E293B] px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0F172A] disabled:opacity-50"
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
                    </FloatingPane>

                    {/* Floating Result Panel */}
                    <FloatingPane
                      delay={1.0}
                      amplitude={5.5}
                      duration={7.9}
                      className="lg:col-span-7"
                    >
                      <section className="porcelain-card h-full space-y-5 rounded-2xl p-6">
                        {!verifiedBatch ? (
                          <div className="flex min-h-[380px] flex-col items-center justify-center gap-3 text-center">
                            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 text-[#2563EB]">
                              <ShieldCheck className="h-7 w-7" />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-[#0F172A]">
                                Ready to Verify on Sepolia
                              </p>
                              <p className="mt-1 max-w-xs text-xs text-[#475569]">
                                Click <strong>Simulate QR Scan</strong> or{" "}
                                <strong>Verify (Read-Only)</strong> to inspect{" "}
                                <code className="font-mono font-semibold text-[#2563EB]">
                                  PT-2026-0001
                                </code>
                                .
                              </p>
                            </div>
                          </div>
                        ) : (
                          <>
                            {/* Authentic vs Counterfeit Banner */}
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
                                  className="alert-crimson-pulse flex items-start gap-3 rounded-2xl border border-[#DC2626] bg-[#FEF2F2] p-4 text-[#991B1B]"
                                >
                                  <ShieldAlert className="mt-0.5 h-7 w-7 shrink-0 text-[#DC2626]" />
                                  <div>
                                    <p className="text-sm font-extrabold tracking-tight text-[#DC2626] sm:text-base">
                                      COUNTERFEIT ALERT
                                    </p>
                                    <p className="mt-1 text-xs leading-relaxed text-red-800">
                                      Flagged after{" "}
                                      <strong className="font-semibold text-[#0F172A]">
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
                                  className="flex items-start gap-3 rounded-2xl border border-[#DC2626] bg-[#FEF2F2] p-4 text-[#991B1B]"
                                >
                                  <Ban className="mt-0.5 h-6 w-6 shrink-0 text-[#DC2626]" />
                                  <div>
                                    <p className="text-sm font-extrabold text-[#DC2626]">
                                      RECALLED BATCH — Do Not Use
                                    </p>
                                    <p className="mt-1 text-xs text-red-800">
                                      Recalled by regulator. Inspect the custody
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
                                  className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-[#ECFDF5] p-4 text-[#065F46]"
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
                                <p className="font-mono text-xs font-semibold text-[#2563EB]">
                                  {verifiedBatch.batchId}
                                </p>
                                <h3 className="text-xl font-bold text-[#0F172A]">
                                  {verifiedBatch.drugName}
                                </h3>
                                <p className="text-xs text-[#475569]">
                                  {verifiedBatch.manufacturerName}
                                </p>
                              </div>
                              <StageBadge stage={verifiedBatch.stage} />
                            </div>

                            <StageStepper stage={verifiedBatch.stage} />

                            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4 text-xs sm:grid-cols-4">
                              <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                                  Quantity
                                </p>
                                <p className="mt-1 text-sm font-bold text-[#0F172A]">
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
                                <p className="mt-1 text-sm font-bold text-[#0F172A]">
                                  {verifiedBatch.totalScans}
                                </p>
                              </div>
                              <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                                  Post-Dispense
                                </p>
                                <p
                                  className={`mt-1 text-sm font-bold ${
                                    verifiedBatch.postDispenseScanCount > 1
                                      ? "text-[#DC2626]"
                                      : "text-[#059669]"
                                  }`}
                                >
                                  {verifiedBatch.postDispenseScanCount}
                                </p>
                              </div>
                            </div>

                            {/* Interactive Custody Timeline Accordion */}
                            <div className="space-y-2.5">
                              <h4 className="flex items-center justify-between text-sm font-bold text-[#0F172A]">
                                <span>Custody Timeline</span>
                                <span className="text-xs font-medium text-[#64748B]">
                                  {verifiedCustody.length} nodes
                                </span>
                              </h4>
                              <CustodyAccordion records={verifiedCustody} />
                            </div>

                            {/* Scan Audit Log */}
                            <div className="space-y-2.5">
                              <h4 className="flex items-center justify-between text-sm font-bold text-[#0F172A]">
                                <span>On-Chain Scan Audit Log</span>
                                <span className="text-xs font-medium text-[#64748B]">
                                  {verifiedScans.length} records
                                </span>
                              </h4>
                              {verifiedScans.length === 0 ? (
                                <p className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-4 text-center text-xs text-[#64748B]">
                                  No scans logged on-chain yet.
                                </p>
                              ) : (
                                <ul className="space-y-2">
                                  {verifiedScans.map((scan, idx) => (
                                    <li
                                      key={`${scan.timestamp}-${idx}`}
                                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                                        scan.flaggedCounterfeit
                                          ? "border-red-200 bg-[#FEF2F2]"
                                          : "border-slate-200 bg-[#F8FAFC]"
                                      }`}
                                    >
                                      <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <StageBadge stage={scan.stageAtScan} />
                                          {scan.flaggedCounterfeit ? (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-[#DC2626] px-2 py-0.5 text-[10px] font-bold text-white">
                                              <AlertTriangle className="h-3 w-3" />
                                              Counterfeit
                                            </span>
                                          ) : null}
                                        </div>
                                        <p className="text-[11px] text-[#475569]">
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
                      </section>
                    </FloatingPane>
                  </div>
                </ViewTransition>
              ) : null}
            </AnimatePresence>

            {/* Editorial Protocol Showcase */}
            <ScrollShowcase />
          </main>

          {/* Sticky Thumb-Friendly Mobile Bottom Navigation */}
          <nav
            aria-label="Mobile navigation"
            className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-3 pt-2 backdrop-blur-xl safe-pb sm:hidden"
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
                    className={`relative flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition ${
                      isActive ? "text-white" : "text-[#475569]"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="navPillMobile"
                        transition={SPRING_NAV}
                        className="absolute inset-0 rounded-xl bg-[#1E293B] shadow-sm"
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
                  className="flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold text-[#475569] active:bg-slate-100"
                >
                  <KeyRound className="h-4 w-4 text-[#2563EB]" />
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
