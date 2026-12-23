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
  ArrowDown,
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
      <div className="hud-subpanel flex min-h-[42px] items-center justify-center rounded-[2px] font-mono text-[11px] text-[#94A3B8]">
        <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin text-[#7DD3FC]" />
        INIT.SCANNER...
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

const STAGE_BADGE_HUD: Record<BatchStage, string> = {
  [BatchStage.Manufactured]:
    "bg-[#0C4A6E]/55 text-[#7DD3FC] border-[#38BDF8]/40",
  [BatchStage.Distributed]:
    "bg-[#78350F]/55 text-[#FBBF24] border-[#FBBF24]/40",
  [BatchStage.AtPharmacy]:
    "bg-[#1E3A8A]/55 text-[#BFDBFE] border-[#60A5FA]/40",
  [BatchStage.Dispensed]:
    "bg-[#064E3B]/55 text-[#34D399] border-[#34D399]/40",
  [BatchStage.Recalled]:
    "bg-[#7F1D1D]/60 text-[#F87171] border-[#F87171]/45",
};

const ROLE_META: Record<
  AppRole,
  { label: string; shortLabel: string; dot: string; text: string }
> = {
  ADMIN: {
    label: "ADMIN",
    shortLabel: "ADMIN",
    dot: "bg-[#7DD3FC]",
    text: "text-[#7DD3FC]",
  },
  SUPPLY_CHAIN: {
    label: "SUPPLY",
    shortLabel: "SUPPLY",
    dot: "bg-[#FBBF24]",
    text: "text-[#FBBF24]",
  },
  VERIFIER: {
    label: "PUBLIC VERIFIER",
    shortLabel: "PUBLIC",
    dot: "bg-[#34D399]",
    text: "text-[#34D399]",
  },
};

function StageBadge({ stage }: { stage: BatchStage }) {
  return (
    <span
      className={`inline-flex items-center rounded-[2px] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${STAGE_BADGE_HUD[stage]}`}
    >
      {STAGE_LABELS[stage]}
    </span>
  );
}

function StageStepper({ stage }: { stage: BatchStage }) {
  if (stage === BatchStage.Recalled) {
    return (
      <div className="flex items-center gap-3 rounded-[2px] border border-[#F87171]/60 bg-[#7F1D1D]/35 px-3.5 py-2.5 text-[#FCA5A5]">
        <Ban className="h-4 w-4 shrink-0 text-[#F87171]" />
        <div>
          <p className="font-hud text-xs font-bold uppercase tracking-wider text-[#F87171]">
            BATCH.RECALLED // LOCKED
          </p>
          <p className="text-[11px] text-rose-200/85">
            Custody transfers are locked. Do not distribute or dispense.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
      {SUPPLY_CHAIN_STEPS.map((step, index) => {
        const isComplete = stage > step;
        const isCurrent = stage === step;
        return (
          <li
            key={step}
            className={`flex items-center gap-2 rounded-[2px] border px-2.5 py-2 text-[11px] ${
              isCurrent
                ? step === BatchStage.Dispensed
                  ? "border-[#34D399]/60 bg-[#064E3B]/45 text-[#ECFDF5]"
                  : "border-[#7DD3FC]/60 bg-[#0C4A6E]/45 text-[#E0F2FE]"
                : isComplete
                  ? "border-slate-500/45 bg-slate-800/55 text-[#E2E8F0]"
                  : "border-slate-700/50 bg-slate-900/40 text-[#64748B]"
            }`}
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] font-mono text-[10px] font-bold ${
                isCurrent
                  ? step === BatchStage.Dispensed
                    ? "bg-[#34D399] text-[#022C22]"
                    : "bg-[#7DD3FC] text-[#082F49]"
                  : isComplete
                    ? "bg-[#34D399]/20 text-[#34D399]"
                    : "bg-slate-800 text-[#64748B]"
              }`}
            >
              {isComplete ? "✓" : `0${index + 1}`}
            </span>
            <div className="min-w-0">
              <p className="font-hud truncate text-[11px] font-bold uppercase tracking-wider">
                {STAGE_LABELS[step]}
              </p>
              <p className="font-mono text-[9px] uppercase opacity-75">
                {isCurrent ? "ACTIVE" : isComplete ? "OK" : "WAIT"}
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
      <p className="hud-subpanel rounded-[2px] px-4 py-4 text-center font-mono text-[11px] text-[#64748B]">
        NO.CUSTODY.RECORDS.FOUND
      </p>
    );
  }

  return (
    <ol className="relative space-y-2 before:absolute before:bottom-4 before:left-[9px] before:top-4 before:w-px before:bg-slate-600/70">
      {records.map((rec, idx) => {
        const isOpen = expandedIdx === idx;
        return (
          <li key={`${rec.timestamp}-${idx}`} className="relative pl-6">
            <span
              className={`absolute left-[5px] top-4 h-2.5 w-2.5 border border-[#7DD3FC] ${
                isOpen ? "bg-[#7DD3FC]" : "bg-[#1E293B]"
              }`}
            />
            <div className="overflow-hidden rounded-[2px] border border-slate-600/45 bg-slate-900/55 transition hover:border-slate-400/60">
              <button
                type="button"
                onClick={() => setExpandedIdx(isOpen ? null : idx)}
                className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3 py-2 text-left"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <StageBadge stage={rec.stage} />
                  <span className="truncate font-mono text-[11px] text-[#CBD5E1]">
                    {shortenAddress(rec.from)} → {shortenAddress(rec.to)}
                  </span>
                </div>
                <motion.span
                  animate={{ rotate: isOpen ? 180 : 0 }}
                  transition={SPRING_ACCORDION}
                  className="shrink-0 text-[#94A3B8]"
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
                    <div className="space-y-2 border-t border-slate-700/60 bg-[#0F172A]/75 px-3 py-2.5 text-[11px]">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <p className="font-mono text-[9px] uppercase tracking-wider text-[#64748B]">
                            FROM.ADDR
                          </p>
                          <p className="break-all font-mono text-[#E2E8F0]">
                            {rec.from}
                          </p>
                        </div>
                        <div>
                          <p className="font-mono text-[9px] uppercase tracking-wider text-[#64748B]">
                            TO.ADDR
                          </p>
                          <p className="break-all font-mono text-[#E2E8F0]">
                            {rec.to}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
                        <span className="text-[#CBD5E1]">
                          {rec.note || "Verified custody checkpoint"}
                        </span>
                        <span className="font-mono text-[10px] text-[#94A3B8]">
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
    success: "border-[#34D399]/55 bg-[#064E3B]/50 text-[#D1FAE5]",
    error: "border-[#F87171]/60 bg-[#7F1D1D]/50 text-[#FEE2E2]",
    warning: "border-[#FBBF24]/55 bg-[#78350F]/45 text-[#FEF3C7]",
    info: "border-[#7DD3FC]/55 bg-[#0C4A6E]/50 text-[#E0F2FE]",
  };

  return (
    <AnimatePresence initial={false}>
      {banner ? (
        <motion.div
          key={`${banner.tone}-${banner.title}`}
          role="status"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={SPRING_NAV}
          className={`flex items-start justify-between gap-3 rounded-[2px] border px-3.5 py-2.5 text-xs ${styles[banner.tone]}`}
        >
          <div className="flex min-w-0 items-start gap-2">
            {banner.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
            ) : banner.tone === "error" ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />
            ) : banner.tone === "warning" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FBBF24]" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#7DD3FC]" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-hud text-xs font-bold uppercase tracking-wider">
                  {banner.title}
                </p>
                {banner.relayed ? (
                  <span className="border border-[#7DD3FC]/45 bg-[#0C4A6E]/70 px-1.5 py-px font-mono text-[9px] uppercase text-[#7DD3FC]">
                    RELAYED
                  </span>
                ) : null}
              </div>
              {banner.detail ? (
                <p className="mt-0.5 break-words opacity-90">{banner.detail}</p>
              ) : null}
              {banner.txHash ? (
                <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px] opacity-85">
                  <span>TX {shortenAddress(banner.txHash)}</span>
                  {getExplorerTxUrl(banner.txHash) ? (
                    <a
                      href={getExplorerTxUrl(banner.txHash) ?? "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 underline"
                    >
                      ETHERSCAN <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="font-hud min-h-[28px] shrink-0 px-2 text-[11px] font-bold uppercase tracking-wider opacity-75 hover:opacity-100"
          >
            CLOSE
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
        label: "VERIFY & SCAN",
        mobileLabel: "VERIFY",
        icon: ScanLine,
      },
      {
        key: "custody",
        label: "TRANSFER CUSTODY",
        mobileLabel: "CUSTODY",
        icon: Truck,
      },
      {
        key: "manufacturer",
        label: "MANUFACTURE & ADMIN",
        mobileLabel: "ADMIN",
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
      title: `AUTH.OK // ${ROLE_META[nextRole].label}`,
      detail:
        nextRole === "ADMIN"
          ? "Full access unlocked: Verify, Transfer Custody, and Manufacture & Admin."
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
        title: "SESSION.TERMINATED",
        detail: "Returned to PUBLIC VERIFIER mode.",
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
          title: "ROLE.READ.WARNING",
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
        title: "NETWORK.SWITCH.FAILED",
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
            title: "WALLET.SYNC.FAILED",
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
              title: "NETWORK.SYNC.FAILED",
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
        title: "BATCH.LOOKUP.FAILED",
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
          title: "VERIFICATION.FAILED",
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
    await new Promise((resolve) => setTimeout(resolve, 1250));
    await loadBatchForVerify(targetId);
    setSimulatingScan(false);
  }, [loadBatchForVerify, verifyInputId]);

  const handleQrDecoded = useCallback(
    (parsedId: string, source: "camera" | "image") => {
      setVerifyInputId(parsedId);
      setBanner({
        tone: "info",
        title: source === "camera" ? "QR.DECODED // CAM" : "QR.DECODED // FILE",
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
        title: "MISSING.FIELDS",
        detail: "Fill in Batch ID, Drug Name, and Manufacturer Name.",
      });
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      setBanner({
        tone: "warning",
        title: "INVALID.QUANTITY",
        detail: "Quantity must be a positive whole number.",
      });
      return;
    }
    if (!expiryDate) {
      setBanner({
        tone: "warning",
        title: "EXPIRY.REQUIRED",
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
        title: "INVALID.EXPIRY",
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
          title: "BATCH.REGISTERED",
          detail: `Batch ${id} anchored on Sepolia in Manufactured stage.`,
          txHash: data.txHash,
          relayed: true,
        });
        await refreshRegistry();
        return;
      }

      if (!data.fallbackWallet) {
        setBanner({
          tone: "error",
          title: "REGISTER.FAILED",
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
        title: "TX.SUBMITTING",
        detail: `Submitting ${id} (${drug}) via wallet`,
        txHash: tx.hash,
      });
      await tx.wait();
      setQrBatchId(id);
      setNewBatchId("");
      setDrugName("");
      setBanner({
        tone: "success",
        title: "BATCH.REGISTERED",
        detail: `Batch ${id} anchored on Sepolia.`,
        txHash: tx.hash,
      });
      await syncWallet(address);
      await refreshRegistry();
    } catch (err) {
      setBanner({
        tone: "error",
        title: "REGISTER.FAILED",
        detail: extractErrorMessage(err),
      });
    } finally {
      setRegistering(false);
    }
  };

  // Recall Batch ONLY
  const handleRecallBatch = async (e: FormEvent) => {
    e.preventDefault();
    const id = recallBatchId.trim();
    const reason = recallReason.trim() || "Emergency recall issued by Admin";
    if (!id) {
      setBanner({
        tone: "warning",
        title: "BATCH.ID.REQUIRED",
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
          title: "BATCH.RECALLED",
          detail: `Batch ${id} permanently marked Recalled.`,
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
          title: "RECALL.FAILED",
          detail: data.error || "Unable to recall batch.",
        });
        return;
      }

      const { contract } = await getWriteContract();
      const tx = await contract.recallBatch(id, reason);
      await tx.wait();
      setBanner({
        tone: "warning",
        title: "BATCH.RECALLED",
        detail: `Batch ${id} permanently marked Recalled.`,
        txHash: tx.hash,
      });
      setRecallBatchId("");
      setRecallReason("");
      if (custodyBatch?.batchId === id) void loadBatchForCustody(id);
      if (verifiedBatch?.batchId === id) void loadBatchForVerify(id);
    } catch (err) {
      setBanner({
        tone: "error",
        title: "RECALL.FAILED",
        detail: extractErrorMessage(err),
      });
    } finally {
      setRecalling(false);
    }
  };

  // Transfer Custody
  const handleTransferCustody = async (e: FormEvent) => {
    e.preventDefault();
    if (!custodyBatch) return;

    const to = recipientAddr.trim();
    if (!isAddress(to)) {
      setBanner({
        tone: "warning",
        title: "INVALID.ADDRESS",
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
          title: "CUSTODY.TRANSFERRED",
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
          title: "TRANSFER.FAILED",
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
        title: "TX.SUBMITTING",
        detail: `${custodyBatch.batchId} → ${STAGE_LABELS[nextStage]}`,
        txHash: tx.hash,
      });
      await tx.wait();
      setRecipientAddr("");
      setTransferNote("");
      setBanner({
        tone: "success",
        title: "CUSTODY.TRANSFERRED",
        detail: `${custodyBatch.batchId} handed over to ${shortenAddress(to)} (${STAGE_LABELS[nextStage]}).`,
        txHash: tx.hash,
      });
      await loadBatchForCustody(custodyBatch.batchId);
    } catch (err) {
      setBanner({
        tone: "error",
        title: "TRANSFER.FAILED",
        detail: extractErrorMessage(err),
      });
    } finally {
      setTransferring(false);
    }
  };

  // Log Scan
  const handleLogScan = async () => {
    const id = parseBatchQrPayload(verifyInputId);
    if (!id) {
      setBanner({
        tone: "warning",
        title: "BATCH.ID.REQUIRED",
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
                title: "COUNTERFEIT.ALERT // CLONE",
                detail: `Batch ${id} scanned again post-dispense.`,
                txHash: data.txHash,
                relayed: true,
              }
            : {
                tone: "success",
                title: "SCAN.LOGGED",
                detail: `Scan recorded for ${id} at ${location}.`,
                txHash: data.txHash,
                relayed: true,
              }
        );
        return;
      }

      if (!data.fallbackWallet) {
        setBanner({
          tone: "error",
          title: "SCAN.FAILED",
          detail: data.error || "Unable to log scan.",
        });
        return;
      }

      const { contract } = await getWriteContract();
      const tx = await contract.logScan(id, location);
      setBanner({
        tone: "info",
        title: "TX.SUBMITTING",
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
              title: "COUNTERFEIT.ALERT // CLONE",
              detail: `Batch ${id} scanned again post-dispense.`,
              txHash: tx.hash,
            }
          : {
              tone: "success",
              title: "SCAN.LOGGED",
              detail: `Scan recorded for ${id} at ${location}.`,
              txHash: tx.hash,
            }
      );
    } catch (err) {
      setBanner({
        tone: "error",
        title: "SCAN.FAILED",
        detail: extractErrorMessage(err),
      });
    } finally {
      setLoggingScan(false);
    }
  };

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

  // Lower 3-column telemetry values
  const deckIndexed = batchIds.length;
  const deckCounterfeits = verifiedBatch
    ? verifiedBatch.counterfeitFlagged || lastScanAlert
      ? Math.max(1, verifiedBatch.postDispenseScanCount - 1)
      : 0
    : 0;
  const deckIntegrity = verifiedBatch
    ? verifiedBatch.counterfeitFlagged || lastScanAlert
      ? { label: "ALERT", sub: "Duplicate post-dispense", color: "text-[#F87171]", accent: "crimson" as const }
      : verifiedBatch.stage === BatchStage.Recalled
        ? { label: "RECALLED", sub: "Locked by regulator", color: "text-[#F87171]", accent: "crimson" as const }
        : { label: "VERIFIED", sub: `${verifiedCustody.length} custody hops`, color: "text-[#34D399]", accent: "emerald" as const }
    : { label: "STANDBY", sub: "Sepolia RPC online", color: "text-[#FBBF24]", accent: "amber" as const };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-hidden pb-20 text-[#E2E8F0] sm:pb-12">
        {/* Atmospheric Slate-Navy Dot-Grid & Steel/Ice Constellation Canvas (z-0) */}
        <MolecularBg />

        <div className="relative z-10 mx-auto max-w-6xl px-3 pt-3 sm:px-6 sm:pt-4">
          {/* ═══ TIER 1: TOP CHROME MASTHEAD & TAB STRIP ═══ */}
          <header className="hud-panel sticky top-2 z-30 rounded-[2px]">
            {/* Masthead Strip */}
            <div className="hud-chrome-bar flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border border-slate-950/70 bg-slate-900/75 text-[#7DD3FC]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div className="min-w-0 leading-tight">
                  <p className="font-hud truncate text-base font-bold uppercase tracking-[0.16em] text-[#F8FAFC] sm:text-lg">
                    PHARMATRACE
                  </p>
                  <p className="truncate font-mono text-[10px] uppercase tracking-widest text-slate-200/80">
                    CLINICAL SUPPLY // SEPOLIA
                  </p>
                </div>
              </div>

              {/* Right: Role Indicator + ACCESS / SIGN OUT (no raw hex pills) */}
              <div className="flex shrink-0 items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-slate-950/60 bg-slate-900/65 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider">
                  <span className={`h-2 w-2 ${currentRoleMeta.dot}`} />
                  <span className={`hidden sm:inline ${currentRoleMeta.text}`}>
                    {currentRoleMeta.label}
                  </span>
                  <span className={`sm:hidden ${currentRoleMeta.text}`}>
                    {currentRoleMeta.shortLabel}
                  </span>
                </span>

                {role === "VERIFIER" ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setAuthModalOpen(true)}
                    className="hud-btn-ice font-hud inline-flex min-h-[34px] items-center gap-1.5 rounded-[2px] px-3 text-xs font-bold uppercase tracking-wider"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    ACCESS
                  </motion.button>
                ) : (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => void handleLogout()}
                    disabled={loggingOut}
                    className="hud-btn-chrome font-hud inline-flex min-h-[34px] items-center gap-1.5 rounded-[2px] px-3 text-xs font-bold uppercase tracking-wider hover:text-[#FCA5A5]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">SIGN OUT</span>
                  </motion.button>
                )}
              </div>
            </div>

            {/* Segmented Gunmetal Tab Strip preserving layoutId="navPill" */}
            <nav
              aria-label="Primary HUD navigation"
              className="hidden items-stretch divide-x divide-slate-950/70 bg-[#2A394B] sm:flex"
            >
              {visibleTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`font-hud relative flex min-h-[38px] flex-1 items-center justify-center gap-2 px-4 text-xs font-bold uppercase tracking-[0.14em] transition-colors ${
                      isActive
                        ? "text-[#082F49]"
                        : "text-[#CBD5E1] hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="navPill"
                        transition={SPRING_NAV}
                        className="absolute inset-0 bg-gradient-to-b from-[#BAE6FD] via-[#7DD3FC] to-[#38BDF8] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]"
                      />
                    ) : null}
                    <span className="relative z-10 inline-flex items-center gap-2">
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </span>
                  </button>
                );
              })}
              {role !== "ADMIN" ? (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="font-hud inline-flex min-h-[38px] shrink-0 items-center gap-1.5 px-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#94A3B8] transition hover:bg-white/[0.06] hover:text-[#7DD3FC]"
                >
                  <Lock className="h-3 w-3" />
                  {role === "VERIFIER" ? "UNLOCK ROLES" : "ADMIN"}
                </button>
              ) : null}
            </nav>
          </header>

          <main className="mt-4 space-y-4">
            {/* Wrong Chain Notice */}
            {isWrongChain ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#FBBF24]/55 bg-[#78350F]/45 px-4 py-2.5 text-xs text-[#FEF3C7]">
                <span>
                  Connected wallet is on the wrong network. Switch to{" "}
                  <strong>{TARGET_CHAIN_NAME}</strong> ({TARGET_CHAIN_ID}).
                </span>
                <button
                  type="button"
                  onClick={handleSwitchChain}
                  className="hud-btn-chrome font-hud min-h-[34px] rounded-[2px] px-3 text-[11px] font-bold uppercase tracking-wider"
                >
                  SWITCH NETWORK
                </button>
              </div>
            ) : null}

            <NoticeBanner banner={banner} onDismiss={() => setBanner(null)} />

            {/* ═══ TIER 2: HERO VIEWPORT BAND (ZERO-GRAVITY FLOATING PANE) ═══ */}
            <FloatingPane delay={0} amplitude={5} duration={7}>
              <section className="hud-panel rounded-[2px]">
                <OsTitleBar
                  title={`<< PHARMATRACE.V3 // ${
                    activeTab === "verify"
                      ? "VERIFY.SCAN"
                      : activeTab === "custody"
                        ? "CUSTODY.TRANSFER"
                        : "MANUFACTURE.ADMIN"
                  }`}
                  meta={`CHAIN ${TARGET_CHAIN_ID}`}
                  accent={
                    activeTab === "verify"
                      ? "emerald"
                      : activeTab === "custody"
                        ? "amber"
                        : "ice"
                  }
                />

                <div className="hud-scanlines p-4 sm:p-6">
                  <AnimatePresence mode="wait">
                    {/* VERIFY & SCAN */}
                    {activeTab === "verify" ? (
                      <ViewTransition
                        key="hud-verify"
                        className="grid grid-cols-1 gap-5 lg:grid-cols-12"
                      >
                        {/* Left: Optical Scanner & Controls */}
                        <div className="space-y-3.5 lg:col-span-5">
                          <div className="flex items-center justify-between gap-2 border-b border-slate-600/45 pb-2">
                            <h1 className="font-hud text-lg font-bold uppercase tracking-[0.12em] text-[#F8FAFC]">
                              OPTICAL.VERIFICATION
                            </h1>
                            <button
                              type="button"
                              onClick={() => setVerifyInputId("PT-2026-0001")}
                              className="border border-slate-500/60 bg-slate-900/60 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#7DD3FC] transition hover:border-[#7DD3FC]"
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
                            whileTap={{ scale: 0.98 }}
                            onClick={() => void handleSimulateScan()}
                            disabled={simulatingScan || !configured}
                            className="hud-btn-ice font-hud inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[2px] px-4 text-xs font-bold uppercase tracking-[0.14em] disabled:opacity-50"
                          >
                            {simulatingScan ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <ScanLine className="h-4 w-4" />
                            )}
                            {simulatingScan
                              ? "SCANNING SEPOLIA..."
                              : "SIMULATE QR SCAN"}
                          </motion.button>

                          <QrScannerPanel onDecoded={handleQrDecoded} />

                          <div className="space-y-2.5 border-t border-slate-600/45 pt-3.5">
                            <input
                              id="verifyBatchId"
                              type="text"
                              value={verifyInputId}
                              onChange={(e) => setVerifyInputId(e.target.value)}
                              placeholder="PT-2026-0001"
                              className="hud-input min-h-[42px] w-full rounded-[2px] px-3 font-mono text-sm outline-none focus:border-[#7DD3FC]"
                            />
                            <div className="relative">
                              <MapPin className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                              <input
                                id="scanLocation"
                                type="text"
                                value={scanLocation}
                                onChange={(e) => setScanLocation(e.target.value)}
                                placeholder="Scan location (optional)"
                                className="hud-input min-h-[42px] w-full rounded-[2px] pl-9 pr-3 text-xs outline-none focus:border-[#7DD3FC]"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                onClick={() => void loadBatchForVerify(verifyInputId)}
                                disabled={
                                  verifyLoading || !configured || !verifyInputId.trim()
                                }
                                className="hud-btn-chrome font-hud inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[2px] px-3 text-xs font-bold uppercase tracking-wider disabled:opacity-50"
                              >
                                {verifyLoading ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Search className="h-3.5 w-3.5 text-[#7DD3FC]" />
                                )}
                                VERIFY
                              </motion.button>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                onClick={() => void handleLogScan()}
                                disabled={
                                  loggingScan || !configured || !verifyInputId.trim()
                                }
                                className="hud-btn-emerald font-hud inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[2px] px-3 text-xs font-bold uppercase tracking-wider disabled:opacity-50"
                              >
                                {loggingScan ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                )}
                                LOG SCAN
                              </motion.button>
                            </div>
                          </div>
                        </div>

                        {/* Right: Live Verification Readout & Timeline */}
                        <div className="hud-subpanel space-y-4 rounded-[2px] p-4 sm:p-5 lg:col-span-7">
                          <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
                            <span className="font-hud text-xs font-bold uppercase tracking-[0.14em] text-[#CBD5E1]">
                              VERIFICATION.READOUT
                            </span>
                            <span className="font-mono text-[10px] text-[#94A3B8]">
                              {verifiedBatch ? verifiedBatch.batchId : "AWAITING.INPUT"}
                            </span>
                          </div>

                          {!verifiedBatch ? (
                            <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 text-center">
                              <div className="flex h-12 w-12 items-center justify-center rounded-[2px] border border-slate-600/60 bg-slate-900/70 text-[#7DD3FC]">
                                <ShieldCheck className="h-6 w-6" />
                              </div>
                              <div>
                                <p className="font-hud text-base font-bold uppercase tracking-wider text-[#F8FAFC]">
                                  SYSTEM.READY // SEPOLIA
                                </p>
                                <p className="mt-1 max-w-xs text-xs text-[#94A3B8]">
                                  Execute <strong>SIMULATE QR SCAN</strong> or{" "}
                                  <strong>VERIFY</strong> to inspect{" "}
                                  <code className="font-mono text-[#7DD3FC]">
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
                                    className="alert-red-pulse flex items-start gap-3 rounded-[2px] border border-[#F87171] bg-[#7F1D1D]/45 p-3.5 text-rose-100"
                                  >
                                    <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-[#F87171]" />
                                    <div>
                                      <p className="font-hud text-sm font-bold uppercase tracking-wider text-[#FCA5A5]">
                                        COUNTERFEIT.ALERT // DUPLICATE SCAN
                                      </p>
                                      <p className="mt-0.5 text-xs text-rose-200/90">
                                        Flagged after{" "}
                                        <strong className="font-mono text-white">
                                          {verifiedBatch.postDispenseScanCount}
                                        </strong>{" "}
                                        post-dispense scans. Possible cloned QR code.
                                      </p>
                                    </div>
                                  </motion.div>
                                ) : verifiedBatch.stage === BatchStage.Recalled ? (
                                  <motion.div
                                    key={`recalled-${verifiedBatch.batchId}`}
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    className="flex items-start gap-3 rounded-[2px] border border-[#F87171] bg-[#7F1D1D]/40 p-3.5 text-rose-100"
                                  >
                                    <Ban className="mt-0.5 h-5 w-5 shrink-0 text-[#F87171]" />
                                    <div>
                                      <p className="font-hud text-sm font-bold uppercase tracking-wider text-[#FCA5A5]">
                                        RECALLED.BATCH // DO NOT USE
                                      </p>
                                      <p className="mt-0.5 text-xs text-rose-200/90">
                                        Officially recalled by regulator.
                                      </p>
                                    </div>
                                  </motion.div>
                                ) : (
                                  <motion.div
                                    key={`authentic-${verifiedBatch.batchId}`}
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="flex items-start gap-3 rounded-[2px] border border-[#34D399]/60 bg-[#064E3B]/45 p-3.5 text-emerald-100"
                                  >
                                    <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#34D399]" />
                                    <div>
                                      <p className="font-hud text-sm font-bold uppercase tracking-wider text-[#6EE7B7]">
                                        AUTHENTIC.MEDICINE.VERIFIED
                                      </p>
                                      <p className="mt-0.5 text-xs text-emerald-200/90">
                                        {verifiedBatch.stage === BatchStage.Dispensed
                                          ? `Dispensed · Post-dispense scans: ${verifiedBatch.postDispenseScanCount}/1 allowed.`
                                          : `Active in ${STAGE_LABELS[verifiedBatch.stage]} stage.`}
                                      </p>
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>

                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <p className="font-mono text-xs text-[#7DD3FC]">
                                    {verifiedBatch.batchId}
                                  </p>
                                  <h2 className="text-lg font-bold text-[#F8FAFC]">
                                    {verifiedBatch.drugName}
                                  </h2>
                                  <p className="text-xs text-[#94A3B8]">
                                    {verifiedBatch.manufacturerName}
                                  </p>
                                </div>
                                <StageBadge stage={verifiedBatch.stage} />
                              </div>

                              <StageStepper stage={verifiedBatch.stage} />

                              <div className="grid grid-cols-2 gap-2 border border-slate-700/60 bg-slate-900/55 p-3 text-xs sm:grid-cols-4">
                                <div>
                                  <p className="font-mono text-[9px] uppercase text-[#64748B]">
                                    QTY
                                  </p>
                                  <p className="font-mono font-bold text-[#F8FAFC]">
                                    {verifiedBatch.quantity}
                                  </p>
                                </div>
                                <div>
                                  <p className="font-mono text-[9px] uppercase text-[#64748B]">
                                    EXP
                                  </p>
                                  <p className="font-mono font-semibold text-[#F8FAFC]">
                                    {formatDateOnly(verifiedBatch.expiryDate)}
                                  </p>
                                </div>
                                <div>
                                  <p className="font-mono text-[9px] uppercase text-[#64748B]">
                                    SCANS
                                  </p>
                                  <p className="font-mono font-bold text-[#F8FAFC]">
                                    {verifiedBatch.totalScans}
                                  </p>
                                </div>
                                <div>
                                  <p className="font-mono text-[9px] uppercase text-[#64748B]">
                                    POST.DISP
                                  </p>
                                  <p
                                    className={`font-mono font-bold ${
                                      verifiedBatch.postDispenseScanCount > 1
                                        ? "text-[#F87171]"
                                        : "text-[#34D399]"
                                    }`}
                                  >
                                    {verifiedBatch.postDispenseScanCount}
                                  </p>
                                </div>
                              </div>

                              <div className="space-y-2">
                                <p className="font-hud text-xs font-bold uppercase tracking-wider text-[#CBD5E1]">
                                  CUSTODY.TIMELINE ({verifiedCustody.length})
                                </p>
                                <CustodyAccordion records={verifiedCustody} />
                              </div>

                              {verifiedScans.length > 0 ? (
                                <div className="space-y-2">
                                  <p className="font-hud text-xs font-bold uppercase tracking-wider text-[#CBD5E1]">
                                    SCAN.AUDIT.LOG ({verifiedScans.length})
                                  </p>
                                  <ul className="space-y-1.5">
                                    {verifiedScans.map((scan, idx) => (
                                      <li
                                        key={`${scan.timestamp}-${idx}`}
                                        className={`flex flex-wrap items-center justify-between gap-2 rounded-[2px] border px-3 py-2 text-xs ${
                                          scan.flaggedCounterfeit
                                            ? "border-[#F87171]/55 bg-[#7F1D1D]/30"
                                            : "border-slate-700/60 bg-slate-900/50"
                                        }`}
                                      >
                                        <div className="flex flex-wrap items-center gap-2">
                                          <StageBadge stage={scan.stageAtScan} />
                                          <span className="text-[11px] text-[#CBD5E1]">
                                            {scan.location || "Unspecified"}
                                          </span>
                                          {scan.flaggedCounterfeit ? (
                                            <span className="bg-[#F87171] px-1.5 py-px font-mono text-[9px] font-bold text-[#450A0A]">
                                              ALERT
                                            </span>
                                          ) : null}
                                        </div>
                                        <span className="font-mono text-[10px] text-[#94A3B8]">
                                          {formatTimestamp(scan.timestamp)}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ) : null}
                            </>
                          )}
                        </div>
                      </ViewTransition>
                    ) : null}

                    {/* TRANSFER CUSTODY */}
                    {activeTab === "custody" &&
                    (role === "ADMIN" || role === "SUPPLY_CHAIN") ? (
                      <ViewTransition key="hud-custody" className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-600/45 pb-2.5">
                          <h1 className="font-hud text-lg font-bold uppercase tracking-[0.12em] text-[#F8FAFC]">
                            TRANSFER.CUSTODY // LOGISTICS
                          </h1>
                          <button
                            type="button"
                            onClick={() => void refreshRegistry()}
                            disabled={loadingRegistry || !configured}
                            className="hud-btn-chrome font-hud inline-flex min-h-[34px] items-center gap-1.5 rounded-[2px] px-3 text-[11px] font-bold uppercase tracking-wider disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${loadingRegistry ? "animate-spin" : ""}`}
                            />
                            SYNC ({batchIds.length})
                          </button>
                        </div>

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void loadBatchForCustody(custodyLookupId);
                          }}
                          className="flex flex-col gap-2 sm:flex-row"
                        >
                          <div className="relative flex-1">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                            <input
                              type="text"
                              value={custodyLookupId}
                              onChange={(e) => setCustodyLookupId(e.target.value)}
                              placeholder="PT-2026-0001"
                              className="hud-input min-h-[42px] w-full rounded-[2px] py-2 pl-9 pr-3 font-mono text-sm outline-none focus:border-[#FBBF24]"
                            />
                          </div>
                          <motion.button
                            type="submit"
                            whileTap={{ scale: 0.97 }}
                            disabled={
                              custodyLoading || !configured || !custodyLookupId.trim()
                            }
                            className="hud-btn-ice font-hud inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[2px] px-5 text-xs font-bold uppercase tracking-wider disabled:opacity-50"
                          >
                            {custodyLoading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Search className="h-3.5 w-3.5" />
                            )}
                            LOAD.BATCH
                          </motion.button>
                        </form>

                        {batchIds.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {batchIds.map((id) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => void loadBatchForCustody(id)}
                                className={`min-h-[30px] rounded-[2px] border px-2.5 font-mono text-[10px] font-semibold transition ${
                                  custodyBatch?.batchId === id
                                    ? "border-[#FBBF24] bg-[#FBBF24] text-[#451A03]"
                                    : "border-slate-600/60 bg-slate-900/55 text-[#CBD5E1] hover:border-slate-400"
                                }`}
                              >
                                {id}
                              </button>
                            ))}
                          </div>
                        ) : null}

                        {custodyBatch ? (
                          <div className="grid grid-cols-1 gap-4 pt-2 lg:grid-cols-12">
                            <div className="hud-subpanel space-y-4 rounded-[2px] p-4 lg:col-span-7">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <p className="font-mono text-xs text-[#FBBF24]">
                                    {custodyBatch.batchId}
                                  </p>
                                  <h2 className="text-lg font-bold text-[#F8FAFC]">
                                    {custodyBatch.drugName}
                                  </h2>
                                  <p className="text-xs text-[#94A3B8]">
                                    {custodyBatch.manufacturerName} ·{" "}
                                    <span className="font-mono">
                                      {custodyBatch.quantity}
                                    </span>{" "}
                                    units
                                  </p>
                                </div>
                                <StageBadge stage={custodyBatch.stage} />
                              </div>

                              <StageStepper stage={custodyBatch.stage} />

                              <div className="grid grid-cols-1 gap-2 border border-slate-700/60 bg-slate-900/55 p-3 text-xs sm:grid-cols-2">
                                <div>
                                  <p className="font-mono text-[9px] uppercase text-[#64748B]">
                                    CURRENT.CUSTODIAN
                                  </p>
                                  <p className="font-mono font-semibold text-[#F8FAFC]">
                                    {shortenAddress(custodyBatch.currentCustodian)}
                                  </p>
                                </div>
                                <div>
                                  <p className="font-mono text-[9px] uppercase text-[#64748B]">
                                    RULE
                                  </p>
                                  <p className="text-[#CBD5E1]">
                                    {STAGE_DESCRIPTIONS[custodyBatch.stage]}
                                  </p>
                                </div>
                              </div>

                              {allowedStages.length > 0 ? (
                                <form
                                  onSubmit={handleTransferCustody}
                                  className="space-y-3 border-t border-slate-700/60 pt-3"
                                >
                                  {!relayerEnabled && wallet && !isCurrentCustodian ? (
                                    <p className="border border-[#FBBF24]/50 bg-[#78350F]/35 px-2.5 py-1.5 font-mono text-[10px] text-[#FDE68A]">
                                      WARN: connected wallet is not custodian
                                    </p>
                                  ) : null}
                                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                    <input
                                      type="text"
                                      value={recipientAddr}
                                      onChange={(e) => setRecipientAddr(e.target.value)}
                                      placeholder="0x Recipient address"
                                      className="hud-input min-h-[42px] w-full rounded-[2px] px-3 font-mono text-xs outline-none focus:border-[#FBBF24]"
                                      required
                                    />
                                    <select
                                      value={nextStage}
                                      onChange={(e) =>
                                        setNextStage(Number(e.target.value) as BatchStage)
                                      }
                                      className="hud-input min-h-[42px] w-full rounded-[2px] px-3 text-xs outline-none focus:border-[#FBBF24]"
                                    >
                                      {allowedStages.map((s) => (
                                        <option
                                          key={s}
                                          value={s}
                                          className="bg-[#0F172A]"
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
                                    className="hud-input min-h-[42px] w-full rounded-[2px] px-3 text-xs outline-none focus:border-[#FBBF24]"
                                  />
                                  <motion.button
                                    type="submit"
                                    whileTap={{ scale: 0.97 }}
                                    disabled={transferring}
                                    className="hud-btn-ice font-hud inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[2px] px-4 text-xs font-bold uppercase tracking-wider disabled:opacity-50"
                                  >
                                    {transferring ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <ArrowRight className="h-4 w-4" />
                                    )}
                                    TRANSFER → {STAGE_LABELS[nextStage]}
                                  </motion.button>
                                </form>
                              ) : (
                                <div className="border border-[#34D399]/50 bg-[#064E3B]/35 px-3 py-2.5 text-xs text-[#D1FAE5]">
                                  <Lock className="mr-1.5 inline h-3.5 w-3.5 text-[#34D399]" />
                                  Custody locked at{" "}
                                  <strong>{STAGE_LABELS[custodyBatch.stage]}</strong>.
                                </div>
                              )}
                            </div>

                            <div className="hud-subpanel space-y-3 rounded-[2px] p-4 lg:col-span-5">
                              <p className="font-hud text-xs font-bold uppercase tracking-wider text-[#CBD5E1]">
                                CUSTODY.TIMELINE ({custodyRecords.length})
                              </p>
                              <CustodyAccordion records={custodyRecords} />
                            </div>
                          </div>
                        ) : null}
                      </ViewTransition>
                    ) : null}

                    {/* MANUFACTURE & ADMIN (RECALL ONLY) */}
                    {activeTab === "manufacturer" && role === "ADMIN" ? (
                      <ViewTransition key="hud-admin" className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                          <div className="hud-subpanel space-y-4 rounded-[2px] p-4 lg:col-span-7">
                            <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
                              <h1 className="font-hud flex items-center gap-2 text-base font-bold uppercase tracking-[0.12em] text-[#F8FAFC]">
                                <PackageCheck className="h-4 w-4 text-[#7DD3FC]" />
                                REGISTER.NEW.BATCH
                              </h1>
                              <span className="font-mono text-[10px] text-[#7DD3FC]">
                                {relayerEnabled ? "RELAY.ACTIVE" : "ADMIN"}
                              </span>
                            </div>

                            <form onSubmit={handleRegisterBatch} className="space-y-3">
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <input
                                  type="text"
                                  value={newBatchId}
                                  onChange={(e) => setNewBatchId(e.target.value)}
                                  placeholder="Batch ID (PT-2026-0002)"
                                  className="hud-input min-h-[42px] w-full rounded-[2px] px-3 font-mono text-sm outline-none focus:border-[#7DD3FC]"
                                  required
                                />
                                <input
                                  type="text"
                                  value={drugName}
                                  onChange={(e) => setDrugName(e.target.value)}
                                  placeholder="Drug Name"
                                  className="hud-input min-h-[42px] w-full rounded-[2px] px-3 text-sm outline-none focus:border-[#7DD3FC]"
                                  required
                                />
                              </div>
                              <input
                                type="text"
                                value={manufacturerName}
                                onChange={(e) => setManufacturerName(e.target.value)}
                                placeholder="Manufacturer Name"
                                className="hud-input min-h-[42px] w-full rounded-[2px] px-3 text-sm outline-none focus:border-[#7DD3FC]"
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
                                  className="hud-input min-h-[42px] w-full rounded-[2px] px-3 font-mono text-sm outline-none focus:border-[#7DD3FC]"
                                  required
                                />
                                <input
                                  type="date"
                                  value={expiryDate}
                                  onChange={(e) => setExpiryDate(e.target.value)}
                                  className="hud-input min-h-[42px] w-full rounded-[2px] px-3 font-mono text-sm outline-none focus:border-[#7DD3FC]"
                                  required
                                />
                              </div>
                              <motion.button
                                type="submit"
                                whileTap={{ scale: 0.97 }}
                                disabled={registering || !configured}
                                className="hud-btn-ice font-hud inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[2px] px-4 text-xs font-bold uppercase tracking-wider disabled:opacity-50"
                              >
                                {registering ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <PackageCheck className="h-4 w-4" />
                                )}
                                REGISTER ON SEPOLIA
                              </motion.button>
                            </form>
                          </div>

                          <div className="hud-subpanel space-y-3 rounded-[2px] p-4 lg:col-span-5">
                            <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
                              <h2 className="font-hud flex items-center gap-2 text-sm font-bold uppercase tracking-[0.12em] text-[#F8FAFC]">
                                <QrCode className="h-4 w-4 text-[#7DD3FC]" />
                                QR.ENCODER
                              </h2>
                              <span className="font-mono text-[10px] text-[#94A3B8]">
                                PNG
                              </span>
                            </div>
                            <input
                              type="text"
                              value={qrBatchId}
                              onChange={(e) => setQrBatchId(e.target.value)}
                              placeholder="PT-2026-0001"
                              className="hud-input min-h-[40px] w-full rounded-[2px] px-3 font-mono text-xs outline-none focus:border-[#7DD3FC]"
                            />
                            <div className="flex flex-col items-center border border-slate-700/60 bg-slate-900/50 p-4">
                              {qrPayload ? (
                                <>
                                  <div
                                    ref={qrCanvasWrapperRef}
                                    className="bg-white p-2.5"
                                  >
                                    <QRCodeCanvas
                                      value={qrPayload}
                                      size={148}
                                      level="M"
                                      marginSize={2}
                                    />
                                  </div>
                                  <p className="mt-2 font-mono text-[11px] text-[#7DD3FC]">
                                    {qrBatchId.trim()}
                                  </p>
                                  <div className="mt-2.5 flex w-full gap-2">
                                    <button
                                      type="button"
                                      onClick={handleDownloadQrPng}
                                      className="hud-btn-ice font-hud inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-[2px] text-[11px] font-bold uppercase"
                                    >
                                      <Download className="h-3.5 w-3.5" />
                                      PNG
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleCopyBatchId()}
                                      className="hud-btn-chrome font-hud inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-[2px] text-[11px] font-bold uppercase"
                                    >
                                      {copiedQr ? (
                                        <ClipboardCheck className="h-3.5 w-3.5 text-[#34D399]" />
                                      ) : (
                                        <Copy className="h-3.5 w-3.5" />
                                      )}
                                      {copiedQr ? "OK" : "COPY"}
                                    </button>
                                  </div>
                                </>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {/* Regulator On-Chain Administration — RECALL ONLY */}
                        <div className="hud-subpanel space-y-3 rounded-[2px] border-l-4 border-l-[#F87171] p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <h2 className="font-hud flex items-center gap-2 text-sm font-bold uppercase tracking-[0.12em] text-[#FCA5A5]">
                                <ShieldAlert className="h-4 w-4 text-[#F87171]" />
                                REGULATOR.ADMIN // RECALL BATCH ONLY
                              </h2>
                              <p className="mt-0.5 text-xs text-[#94A3B8]">
                                Issue an emergency on-chain batch recall via the protected Admin backend.
                              </p>
                            </div>
                          </div>

                          <form
                            onSubmit={handleRecallBatch}
                            className="grid grid-cols-1 gap-2.5 md:grid-cols-12"
                          >
                            <input
                              type="text"
                              value={recallBatchId}
                              onChange={(e) => setRecallBatchId(e.target.value)}
                              placeholder="Batch ID (PT-2026-0001)"
                              className="hud-input min-h-[42px] rounded-[2px] px-3 font-mono text-sm outline-none focus:border-[#F87171] md:col-span-4"
                              required
                            />
                            <input
                              type="text"
                              value={recallReason}
                              onChange={(e) => setRecallReason(e.target.value)}
                              placeholder="Recall reason"
                              className="hud-input min-h-[42px] rounded-[2px] px-3 text-sm outline-none focus:border-[#F87171] md:col-span-5"
                            />
                            <motion.button
                              type="submit"
                              whileTap={{ scale: 0.97 }}
                              disabled={recalling || !configured}
                              className="hud-btn-crimson font-hud inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[2px] px-4 text-xs font-bold uppercase tracking-wider disabled:opacity-50 md:col-span-3"
                            >
                              {recalling ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Ban className="h-4 w-4" />
                              )}
                              {recalling ? "RECALLING..." : "ISSUE RECALL"}
                            </motion.button>
                          </form>
                        </div>
                      </ViewTransition>
                    ) : null}
                  </AnimatePresence>
                </div>

                {/* Hero Sub-bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/70 bg-[#1B2636]/90 px-4 py-2 font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
                  <span className="inline-flex items-center gap-1.5">
                    <ArrowDown className="h-3 w-3 text-[#7DD3FC]" />
                    SCROLL.EXTENDED.CONTENT
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className={`h-1.5 w-1.5 ${currentRoleMeta.dot}`} />
                    MODE // {currentRoleMeta.label}
                  </span>
                </div>
              </section>
            </FloatingPane>

            {/* ═══ TIER 3: 3-COLUMN LOWER MODULE DECK ═══ */}
            <section
              aria-label="Telemetry module deck"
              className="grid grid-cols-1 gap-4 md:grid-cols-3"
            >
              {/* Column 1: INDEXED.BATCHES */}
              <div className="hud-panel flex flex-col rounded-[2px]">
                <OsTitleBar title="INDEXED.BATCHES" meta="RPC" accent="ice" />
                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="flex items-start justify-between">
                    <p className="font-mono text-4xl font-bold text-[#F8FAFC]">
                      <AnimatedCounter value={deckIndexed} />
                    </p>
                    <Activity className="h-4 w-4 text-[#7DD3FC]" />
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-slate-700/60 pt-2.5">
                    <span className="text-[11px] text-[#94A3B8]">
                      Sample on Sepolia
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("verify");
                        setVerifyInputId("PT-2026-0001");
                        void loadBatchForVerify("PT-2026-0001");
                      }}
                      className="hud-btn-chrome font-hud inline-flex min-h-[30px] items-center gap-1 rounded-[2px] px-2.5 text-[10px] font-bold uppercase tracking-wider"
                    >
                      PT-2026-0001 <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Column 2: INTEGRITY.STATUS */}
              <div className="hud-panel flex flex-col rounded-[2px]">
                <OsTitleBar
                  title="INTEGRITY.STATUS"
                  meta="LIVE"
                  accent={deckIntegrity.accent}
                />
                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="flex items-start justify-between">
                    <p className={`font-hud text-3xl font-bold uppercase tracking-wider ${deckIntegrity.color}`}>
                      {deckIntegrity.label}
                    </p>
                    <ShieldCheck className="h-4 w-4 text-[#34D399]" />
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-slate-700/60 pt-2.5">
                    <span className="text-[11px] text-[#94A3B8]">
                      {deckIntegrity.sub}
                    </span>
                    <span className="font-mono text-[10px] text-[#CBD5E1]">
                      {verifiedBatch ? `${verifiedBatch.totalScans} SCANS` : "READY"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Column 3: COUNTERFEITS.FLAGGED */}
              <div className="hud-panel flex flex-col rounded-[2px]">
                <OsTitleBar
                  title="COUNTERFEITS.FLAGGED"
                  meta="SEC"
                  accent="crimson"
                />
                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="flex items-start justify-between">
                    <p className="font-mono text-4xl font-bold text-[#F8FAFC]">
                      <AnimatedCounter value={deckCounterfeits} />
                    </p>
                    <ShieldAlert className="h-4 w-4 text-[#F87171]" />
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-slate-700/60 pt-2.5">
                    <span className="text-[11px] text-[#94A3B8]">
                      {deckCounterfeits > 0
                        ? "Clone detected"
                        : "Recall & alert guard"}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        role === "ADMIN"
                          ? setActiveTab("manufacturer")
                          : setAuthModalOpen(true)
                      }
                      className="hud-btn-chrome font-hud inline-flex min-h-[30px] items-center gap-1 rounded-[2px] px-2.5 text-[10px] font-bold uppercase tracking-wider"
                    >
                      {role === "ADMIN" ? "RECALL" : "ACCESS"}
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Extended Architecture Section */}
            <ScrollShowcase />
          </main>
        </div>

        {/* Sticky Mobile Bottom Gunmetal Dock */}
        <nav
          aria-label="Mobile HUD navigation"
          className="hud-chrome-bar fixed inset-x-0 bottom-0 z-30 px-2 pt-1.5 safe-pb sm:hidden"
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
                  className={`font-hud relative flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[2px] text-[10px] font-bold uppercase tracking-wider transition ${
                    isActive ? "text-[#082F49]" : "text-[#E2E8F0]"
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="navPillMobile"
                      transition={SPRING_NAV}
                      className="absolute inset-0 bg-gradient-to-b from-[#BAE6FD] via-[#7DD3FC] to-[#38BDF8]"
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
                className="font-hud flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[2px] text-[10px] font-bold uppercase tracking-wider text-[#E2E8F0]"
              >
                <KeyRound className="h-4 w-4 text-[#7DD3FC]" />
                <span>ACCESS</span>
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
