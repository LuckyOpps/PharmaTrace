"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { isAddress } from "ethers";
import { QRCodeCanvas } from "qrcode.react";
import type { Html5Qrcode } from "html5-qrcode";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  Factory,
  Info,
  Loader2,
  MapPin,
  PackageCheck,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Upload,
  Wallet,
} from "lucide-react";
import {
  BatchStage,
  CONTRACT_ADDRESS,
  STAGE_BADGE_CLASSES,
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

type TabKey = "manufacturer" | "custody" | "verify";

interface StatusBanner {
  tone: "success" | "error" | "info" | "warning";
  title: string;
  detail?: string;
  txHash?: string;
}

const SCANNER_REGION_ID = "pharmatrace-qr-reader";

function StageBadge({ stage }: { stage: BatchStage }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${STAGE_BADGE_CLASSES[stage]}`}
    >
      {STAGE_LABELS[stage]}
    </span>
  );
}

function StageStepper({ stage }: { stage: BatchStage }) {
  if (stage === BatchStage.Recalled) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200">
        <Ban className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
        <div>
          <p className="text-sm font-semibold">Batch Recalled by Regulator</p>
          <p className="text-xs opacity-90">
            Custody transfers are locked. Do not distribute or dispense this batch.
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
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs transition ${
              isCurrent
                ? "border-teal-500 bg-teal-50 text-teal-900 shadow-xs dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-100"
                : isComplete
                  ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300"
                  : "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400"
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                isCurrent
                  ? "bg-teal-600 text-white"
                  : isComplete
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              {isComplete ? "✓" : index + 1}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{STAGE_LABELS[step]}</p>
              <p className="truncate text-[10px] opacity-75">
                {isCurrent ? "Current stage" : isComplete ? "Completed" : "Pending"}
              </p>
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
  if (!banner) return null;

  const styles: Record<StatusBanner["tone"], string> = {
    success:
      "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100",
    error:
      "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-100",
    warning:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100",
    info:
      "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-100",
  };

  const Icon =
    banner.tone === "success"
      ? CheckCircle2
      : banner.tone === "error"
        ? ShieldAlert
        : banner.tone === "warning"
          ? AlertTriangle
          : Info;

  const explorerUrl = banner.txHash ? getExplorerTxUrl(banner.txHash) : null;

  return (
    <div
      role="status"
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${styles[banner.tone]}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="min-w-0">
          <p className="font-semibold">{banner.title}</p>
          {banner.detail ? (
            <p className="mt-0.5 break-words text-xs opacity-90">{banner.detail}</p>
          ) : null}
          {banner.txHash ? (
            <div className="mt-1 flex items-center gap-2 text-xs font-mono opacity-85">
              <span>Tx: {shortenAddress(banner.txHash)}</span>
              {explorerUrl ? (
                <a
                  href={explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-sans font-semibold underline"
                >
                  Explorer <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 rounded-md px-2 py-0.5 text-xs font-medium opacity-70 hover:opacity-100"
      >
        Dismiss
      </button>
    </div>
  );
}

export default function PharmaTracePage() {
  const configured = isContractConfigured();

  const [activeTab, setActiveTab] = useState<TabKey>("manufacturer");
  const [wallet, setWallet] = useState<WalletSnapshot | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [banner, setBanner] = useState<StatusBanner | null>(null);

  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [loadingRegistry, setLoadingRegistry] = useState(false);

  // Tab 1: Manufacture & Regulator Admin
  const [newBatchId, setNewBatchId] = useState("");
  const [drugName, setDrugName] = useState("");
  const [manufacturerName, setManufacturerName] = useState("");
  const [quantity, setQuantity] = useState("1000");
  const [expiryDate, setExpiryDate] = useState("");
  const [registering, setRegistering] = useState(false);
  const [qrBatchId, setQrBatchId] = useState("");
  const [copiedQr, setCopiedQr] = useState(false);
  const qrCanvasWrapperRef = useRef<HTMLDivElement | null>(null);

  const [mfgAddress, setMfgAddress] = useState("");
  const [mfgVerifiedChoice, setMfgVerifiedChoice] = useState<"true" | "false">("true");
  const [updatingMfg, setUpdatingMfg] = useState(false);

  const [recallBatchId, setRecallBatchId] = useState("");
  const [recallReason, setRecallReason] = useState("");
  const [recalling, setRecalling] = useState(false);

  const [newRegulatorAddr, setNewRegulatorAddr] = useState("");
  const [transferringRegulator, setTransferringRegulator] = useState(false);

  // Tab 2: Custody Transfer
  const [custodyLookupId, setCustodyLookupId] = useState("");
  const [custodyLoading, setCustodyLoading] = useState(false);
  const [custodyBatch, setCustodyBatch] = useState<BatchData | null>(null);
  const [custodyRecords, setCustodyRecords] = useState<CustodyRecord[]>([]);
  const [recipientAddr, setRecipientAddr] = useState("");
  const [nextStage, setNextStage] = useState<BatchStage>(BatchStage.Distributed);
  const [transferNote, setTransferNote] = useState("");
  const [transferring, setTransferring] = useState(false);

  // Tab 3: Verify & Scan
  const [verifyInputId, setVerifyInputId] = useState("");
  const [scanLocation, setScanLocation] = useState("");
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [loggingScan, setLoggingScan] = useState(false);
  const [verifiedBatch, setVerifiedBatch] = useState<BatchData | null>(null);
  const [verifiedCustody, setVerifiedCustody] = useState<CustodyRecord[]>([]);
  const [verifiedScans, setVerifiedScans] = useState<ScanRecord[]>([]);
  const [lastScanAlert, setLastScanAlert] = useState<boolean | null>(null);

  const [scannerActive, setScannerActive] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isWrongChain =
    wallet !== null &&
    TARGET_CHAIN_ID > 0 &&
    wallet.chainId !== TARGET_CHAIN_ID;

  const refreshRegistry = useCallback(async () => {
    if (!configured) return;
    setLoadingRegistry(true);
    try {
      const ids = await fetchAllBatchIds();
      setBatchIds(ids);
      setQrBatchId((prev) => prev || (ids.length > 0 ? ids[ids.length - 1] : ""));
    } catch {
      // Quietly ignore initial read failures when RPC isn't reachable yet
    } finally {
      setLoadingRegistry(false);
    }
  }, [configured]);

  const syncWallet = useCallback(async (address: string): Promise<string | undefined> => {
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
  }, []);

  const handleConnectWallet = useCallback(async () => {
    const ethereum = getEthereumProvider();
    if (!ethereum) {
      setBanner({
        tone: "warning",
        title: "MetaMask not detected",
        detail:
          "Install a Web3 wallet extension such as MetaMask to sign transactions.",
      });
      return;
    }

    setConnecting(true);
    try {
      const accounts = (await ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];
      if (accounts.length > 0) {
        const roleError = await syncWallet(accounts[0]);
        if (!roleError) {
          setBanner({
            tone: "success",
            title: "Wallet connected",
            detail: `Connected as ${shortenAddress(accounts[0])}`,
          });
          void refreshRegistry();
        }
      }
    } catch (err) {
      setBanner({
        tone: "error",
        title: "Wallet connection failed",
        detail: extractErrorMessage(err),
      });
    } finally {
      setConnecting(false);
    }
  }, [refreshRegistry, syncWallet]);

  const handleSwitchChain = useCallback(async () => {
    try {
      await switchToTargetNetwork();
      if (wallet) {
        await syncWallet(wallet.address);
      }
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

  // Listen for existing wallet session and account/chain changes
  useEffect(() => {
    const ethereum = getEthereumProvider();
    let cancelled = false;

    const init = async () => {
      if (configured) {
        await refreshRegistry();
      }
      if (!ethereum) return;
      try {
        const accounts = (await ethereum.request({
          method: "eth_accounts",
        })) as string[];
        if (!cancelled && accounts.length > 0) {
          await syncWallet(accounts[0]);
        }
      } catch {
        // Ignore silent session check errors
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
      if (list.length === 0) {
        setWallet(null);
      } else {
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

  // QR Scanner lifecycle helpers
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

  const switchTab = useCallback(
    (tab: TabKey) => {
      if (tab !== "verify" && scannerRef.current) {
        void stopScanner();
      } else if (tab !== "verify") {
        setScannerActive(false);
      }
      setActiveTab(tab);
    },
    [stopScanner]
  );

  // Stop hardware camera stream on unmount without triggering setState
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
      if (allowed.length > 0) {
        setNextStage(allowed[0]);
      }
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
      if (!preserveAlert) {
        setLastScanAlert(null);
      }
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

  const startCameraScanner = useCallback(async () => {
    setScannerError(null);
    await stopScanner();
    setScannerActive(true);

    // Wait one tick for the scanner DOM container to mount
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
            setVerifyInputId(parsedId);
            void stopScanner();
            void loadBatchForVerify(parsedId);
            setBanner({
              tone: "info",
              title: "QR code scanned",
              detail: `Loaded batch ID: ${parsedId}`,
            });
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
  }, [loadBatchForVerify, stopScanner]);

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
        setVerifyInputId(parsedId);
        setBanner({
          tone: "info",
          title: "QR image decoded",
          detail: `Batch ID: ${parsedId}`,
        });
        if (configured) {
          await loadBatchForVerify(parsedId);
        }
      } catch (err) {
        setScannerError(
          `Unable to read QR code from image: ${extractErrorMessage(err)}`
        );
      }
    },
    [configured, loadBatchForVerify]
  );

  // Handlers: Tab 1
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
        detail: "Please fill in Batch ID, Drug Name, and Manufacturer Name.",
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

    const expiryUnix = Math.floor(new Date(`${expiryDate}T23:59:59Z`).getTime() / 1000);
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
      const { contract, address } = await getWriteContract();
      const tx = await contract.registerBatch(id, drug, mfg, BigInt(qty), BigInt(expiryUnix));
      setBanner({
        tone: "info",
        title: "Registering batch on-chain...",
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

  const handleSetManufacturer = async (e: FormEvent) => {
    e.preventDefault();
    const target = mfgAddress.trim();
    if (!isAddress(target)) {
      setBanner({
        tone: "warning",
        title: "Invalid manufacturer address",
        detail: "Enter a valid 0x Ethereum address.",
      });
      return;
    }

    const verified = mfgVerifiedChoice === "true";
    setUpdatingMfg(true);
    setBanner(null);
    try {
      const { contract, address } = await getWriteContract();
      const tx = await contract.setManufacturer(target, verified);
      await tx.wait();
      setBanner({
        tone: "success",
        title: verified ? "Manufacturer verified" : "Manufacturer revoked",
        detail: `${shortenAddress(target)} is now ${verified ? "authorized" : "revoked"} to register batches.`,
        txHash: tx.hash,
      });
      setMfgAddress("");
      await syncWallet(address);
    } catch (err) {
      setBanner({
        tone: "error",
        title: "Role update failed",
        detail: extractErrorMessage(err),
      });
    } finally {
      setUpdatingMfg(false);
    }
  };

  const handleRecallBatch = async (e: FormEvent) => {
    e.preventDefault();
    const id = recallBatchId.trim();
    const reason = recallReason.trim() || "Regulator-initiated safety recall";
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
      if (custodyBatch?.batchId === id) {
        void loadBatchForCustody(id);
      }
      if (verifiedBatch?.batchId === id) {
        void loadBatchForVerify(id);
      }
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

  const handleTransferRegulator = async (e: FormEvent) => {
    e.preventDefault();
    const target = newRegulatorAddr.trim();
    if (!isAddress(target)) {
      setBanner({
        tone: "warning",
        title: "Invalid address",
        detail: "Enter a valid 0x address for the new regulator.",
      });
      return;
    }

    setTransferringRegulator(true);
    setBanner(null);
    try {
      const { contract, address } = await getWriteContract();
      const tx = await contract.transferRegulator(target);
      await tx.wait();
      setBanner({
        tone: "success",
        title: "Regulator role transferred",
        detail: `New regulator: ${shortenAddress(target)}`,
        txHash: tx.hash,
      });
      setNewRegulatorAddr("");
      await syncWallet(address);
    } catch (err) {
      setBanner({
        tone: "error",
        title: "Regulator transfer failed",
        detail: extractErrorMessage(err),
      });
    } finally {
      setTransferringRegulator(false);
    }
  };

  // Handler: Tab 2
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
      const { contract } = await getWriteContract();
      const tx = await contract.transferCustody(
        custodyBatch.batchId,
        to,
        nextStage,
        note
      );
      setBanner({
        tone: "info",
        title: "Submitting custody transfer...",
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

  // Handler: Tab 3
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

    const location = scanLocation.trim() || "Unspecified checkpoint";
    setLoggingScan(true);
    setBanner(null);
    try {
      const { contract } = await getWriteContract();
      const tx = await contract.logScan(id, location);
      setBanner({
        tone: "info",
        title: "Logging verification scan on-chain...",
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
            // Skip logs from other contracts
          }
        }
      }

      setLastScanAlert(alertTriggered);
      await loadBatchForVerify(id, true);

      if (alertTriggered) {
        setBanner({
          tone: "error",
          title: "COUNTERFEIT ALERT TRIGGERED",
          detail: `Batch ${id} was scanned again after being Dispensed. This may indicate a cloned QR code or counterfeit packaging.`,
          txHash: tx.hash,
        });
      } else {
        setBanner({
          tone: "success",
          title: "Scan recorded on-chain",
          detail: `Verification scan logged for ${id} at ${location}.`,
          txHash: tx.hash,
        });
      }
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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">PharmaTrace</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                On-chain drug batch custody &amp; counterfeit verification
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {configured ? (
              <span className="hidden items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 font-mono text-[11px] text-slate-600 sm:inline-flex dark:bg-slate-900 dark:text-slate-300">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {shortenAddress(CONTRACT_ADDRESS)}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-600/20 dark:bg-amber-950/50 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                Contract not configured
              </span>
            )}

            {isWrongChain ? (
              <button
                type="button"
                onClick={handleSwitchChain}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600"
              >
                Switch to {TARGET_CHAIN_NAME}
              </button>
            ) : null}

            {wallet ? (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
                <Wallet className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span className="font-mono text-xs font-semibold">
                  {shortenAddress(wallet.address)}
                </span>
                {wallet.isRegulator ? (
                  <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    Regulator
                  </span>
                ) : null}
                {wallet.isVerifiedManufacturer ? (
                  <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                    Manufacturer
                  </span>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                onClick={handleConnectWallet}
                disabled={connecting}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-700 disabled:opacity-60"
              >
                {connecting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wallet className="h-4 w-4" />
                )}
                Connect Wallet
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {/* Configuration Help Banner */}
        {!configured ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-100">
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-1">
                <p className="font-semibold">Setup required before interacting on-chain</p>
                <p className="text-xs leading-relaxed opacity-90">
                  Deploy{" "}
                  <code className="rounded bg-amber-100 px-1 py-0.5 font-mono dark:bg-amber-900/60">
                    contracts/PharmaTrace.sol
                  </code>{" "}
                  (Solidity 0.8.20), copy{" "}
                  <code className="rounded bg-amber-100 px-1 py-0.5 font-mono dark:bg-amber-900/60">
                    .env.example
                  </code>{" "}
                  to{" "}
                  <code className="rounded bg-amber-100 px-1 py-0.5 font-mono dark:bg-amber-900/60">
                    .env.local
                  </code>
                  , and set{" "}
                  <code className="rounded bg-amber-100 px-1 py-0.5 font-mono dark:bg-amber-900/60">
                    NEXT_PUBLIC_CONTRACT_ADDRESS
                  </code>
                  . You can still preview QR generation and QR image decoding right now.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <NoticeBanner banner={banner} onDismiss={() => setBanner(null)} />

        {/* 3-Tab Navigation */}
        <nav
          aria-label="PharmaTrace workflows"
          className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            onClick={() => switchTab("manufacturer")}
            className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "manufacturer"
                ? "bg-teal-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Factory className="h-4 w-4" />
            Manufacture &amp; Admin
          </button>
          <button
            type="button"
            onClick={() => switchTab("custody")}
            className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "custody"
                ? "bg-teal-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Truck className="h-4 w-4" />
            Transfer Custody
          </button>
          <button
            type="button"
            onClick={() => switchTab("verify")}
            className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "verify"
                ? "bg-teal-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <ScanLine className="h-4 w-4" />
            Verify &amp; Scan
          </button>
        </nav>

        {/* TAB 1: MANUFACTURE & ADMIN */}
        {activeTab === "manufacturer" ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Register Batch Form */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold">
                    <PackageCheck className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                    Register New Batch
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Requires a wallet approved in{" "}
                    <code className="font-mono">verifiedManufacturers</code>.
                  </p>
                </div>
                {wallet?.isVerifiedManufacturer ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Authorized
                  </span>
                ) : null}
              </div>

              <form onSubmit={handleRegisterBatch} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="batchId"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Batch ID
                    </label>
                    <input
                      id="batchId"
                      type="text"
                      value={newBatchId}
                      onChange={(e) => setNewBatchId(e.target.value)}
                      placeholder="PT-2026-0001"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="drugName"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Drug Name / Formulation
                    </label>
                    <input
                      id="drugName"
                      type="text"
                      value={drugName}
                      onChange={(e) => setDrugName(e.target.value)}
                      placeholder="Amoxicillin 500mg"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="manufacturerName"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Manufacturer Name
                  </label>
                  <input
                    id="manufacturerName"
                    type="text"
                    value={manufacturerName}
                    onChange={(e) => setManufacturerName(e.target.value)}
                    placeholder="Apex Pharma Labs"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="quantity"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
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
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="expiryDate"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Expiration Date
                    </label>
                    <input
                      id="expiryDate"
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={registering || !configured}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {registering ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <PackageCheck className="h-4 w-4" />
                  )}
                  Register Batch on Blockchain
                </button>
              </form>
            </section>

            {/* QR Label Generator */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold">
                  <QrCode className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                  Batch QR Label
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Encodes a PharmaTrace JSON payload for camera or file scanning.
                </p>
              </div>

              <div>
                <label
                  htmlFor="qrBatchInput"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Batch ID to Encode
                </label>
                <input
                  id="qrBatchInput"
                  type="text"
                  value={qrBatchId}
                  onChange={(e) => setQrBatchId(e.target.value)}
                  placeholder="Enter or register a batch ID"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              {batchIds.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {batchIds.slice(-6).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setQrBatchId(id)}
                      className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                        qrBatchId === id
                          ? "bg-teal-600 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      }`}
                    >
                      {id}
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 dark:border-slate-700 dark:bg-slate-950/60">
                {qrPayload ? (
                  <>
                    <div
                      ref={qrCanvasWrapperRef}
                      className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200"
                    >
                      <QRCodeCanvas
                        value={qrPayload}
                        size={188}
                        level="M"
                        marginSize={2}
                      />
                    </div>
                    <p className="mt-3 font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {qrBatchId.trim()}
                    </p>
                    <div className="mt-3 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadQrPng}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download PNG
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyBatchId}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {copiedQr ? (
                          <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedQr ? "Copied" : "Copy ID"}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="py-8 text-center text-xs text-slate-500">
                    <QrCode className="mx-auto mb-2 h-8 w-8 opacity-40" />
                    Register a batch or type a Batch ID to preview its QR code.
                  </div>
                )}
              </div>
            </section>

            {/* Regulator Admin Panel */}
            <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-12 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold">
                    <ShieldAlert className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                    Regulator Administration
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Only the contract{" "}
                    <code className="font-mono">regulator</code>
                    {wallet?.regulatorAddress
                      ? ` (${shortenAddress(wallet.regulatorAddress)})`
                      : ""}{" "}
                    can verify manufacturers, recall batches, or transfer the regulator role.
                  </p>
                </div>
                {wallet?.isRegulator ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300">
                    <ShieldCheck className="h-3.5 w-3.5" /> Connected as Regulator
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {/* Verify Manufacturer */}
                <form
                  onSubmit={handleSetManufacturer}
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Verify / Revoke Manufacturer
                  </h3>
                  <input
                    type="text"
                    value={mfgAddress}
                    onChange={(e) => setMfgAddress(e.target.value)}
                    placeholder="0x Manufacturer address"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                    required
                  />
                  <select
                    value={mfgVerifiedChoice}
                    onChange={(e) =>
                      setMfgVerifiedChoice(e.target.value as "true" | "false")
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="true">Approve (Verified)</option>
                    <option value="false">Revoke Access</option>
                  </select>
                  <button
                    type="submit"
                    disabled={updatingMfg || !configured}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {updatingMfg ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    Update Role
                  </button>
                </form>

                {/* Recall Batch */}
                <form
                  onSubmit={handleRecallBatch}
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Recall Batch
                  </h3>
                  <input
                    type="text"
                    value={recallBatchId}
                    onChange={(e) => setRecallBatchId(e.target.value)}
                    placeholder="Batch ID (e.g. PT-2026-0001)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-900"
                    required
                  />
                  <input
                    type="text"
                    value={recallReason}
                    onChange={(e) => setRecallReason(e.target.value)}
                    placeholder="Recall reason (e.g. Packaging defect)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="submit"
                    disabled={recalling || !configured}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    {recalling ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Ban className="h-3.5 w-3.5" />
                    )}
                    Issue Recall
                  </button>
                </form>

                {/* Transfer Regulator */}
                <form
                  onSubmit={handleTransferRegulator}
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Transfer Regulator Role
                  </h3>
                  <input
                    type="text"
                    value={newRegulatorAddr}
                    onChange={(e) => setNewRegulatorAddr(e.target.value)}
                    placeholder="0x New regulator address"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-slate-500 dark:border-slate-700 dark:bg-slate-900"
                    required
                  />
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    Transfers all regulator permissions permanently to the target wallet.
                  </p>
                  <button
                    type="submit"
                    disabled={transferringRegulator || !configured}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {transferringRegulator ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    Transfer Regulator
                  </button>
                </form>
              </div>
            </section>
          </div>
        ) : null}

        {/* TAB 2: TRANSFER CUSTODY */}
        {activeTab === "custody" ? (
          <div className="space-y-6">
            {/* Search & Registry */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold">
                  <Truck className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                  Locate Batch &amp; Transfer Custody
                </h2>
                <button
                  type="button"
                  onClick={() => void refreshRegistry()}
                  disabled={loadingRegistry || !configured}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingRegistry ? "animate-spin" : ""}`}
                  />
                  Refresh Registry ({batchIds.length})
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
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={custodyLookupId}
                    onChange={(e) => setCustodyLookupId(e.target.value)}
                    placeholder="Enter Batch ID (e.g. PT-2026-0001)"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3.5 font-mono text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <button
                  type="submit"
                  disabled={custodyLoading || !configured || !custodyLookupId.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {custodyLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                  Load Batch
                </button>
              </form>

              {batchIds.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Registered:
                  </span>
                  {batchIds.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => void loadBatchForCustody(id)}
                      className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                        custodyBatch?.batchId === id
                          ? "bg-teal-600 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {id}
                    </button>
                  ))}
                </div>
              ) : null}
            </section>

            {custodyBatch ? (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Batch Overview + Transfer Form */}
                <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-slate-500">
                        {custodyBatch.batchId}
                      </p>
                      <h3 className="text-xl font-bold">{custodyBatch.drugName}</h3>
                      <p className="text-xs text-slate-500">
                        {custodyBatch.manufacturerName} · {custodyBatch.quantity} units · Exp{" "}
                        {formatDateOnly(custodyBatch.expiryDate)}
                      </p>
                    </div>
                    <StageBadge stage={custodyBatch.stage} />
                  </div>

                  <StageStepper stage={custodyBatch.stage} />

                  <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2 dark:bg-slate-950/60">
                    <div>
                      <p className="text-slate-500">Current Custodian</p>
                      <p className="mt-0.5 font-mono font-semibold">
                        {shortenAddress(custodyBatch.currentCustodian)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Stage Notes</p>
                      <p className="mt-0.5 font-medium">
                        {STAGE_DESCRIPTIONS[custodyBatch.stage]}
                      </p>
                    </div>
                  </div>

                  {allowedStages.length > 0 ? (
                    <form onSubmit={handleTransferCustody} className="space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-bold">Hand Over Custody</h4>
                        {wallet && !isCurrentCustodian ? (
                          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Connected wallet is not current custodian
                          </span>
                        ) : null}
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="recipientAddr"
                            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                          >
                            Recipient Address
                          </label>
                          <input
                            id="recipientAddr"
                            type="text"
                            value={recipientAddr}
                            onChange={(e) => setRecipientAddr(e.target.value)}
                            placeholder="0x Distributor / Pharmacy / Patient"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                            required
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="nextStage"
                            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                          >
                            Next Stage
                          </label>
                          <select
                            id="nextStage"
                            value={nextStage}
                            onChange={(e) =>
                              setNextStage(Number(e.target.value) as BatchStage)
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                          >
                            {allowedStages.map((s) => (
                              <option key={s} value={s}>
                                {STAGE_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="transferNote"
                          className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Handover Note
                        </label>
                        <input
                          id="transferNote"
                          type="text"
                          value={transferNote}
                          onChange={(e) => setTransferNote(e.target.value)}
                          placeholder="e.g. Cold-chain verified at Mumbai Hub (2–8°C)"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={transferring}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                      >
                        {transferring ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ArrowRight className="h-4 w-4" />
                        )}
                        Transfer Custody to {STAGE_LABELS[nextStage]}
                      </button>
                    </form>
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                      This batch is in a terminal stage (
                      <strong>{STAGE_LABELS[custodyBatch.stage]}</strong>) and cannot be transferred further.
                    </div>
                  )}
                </section>

                {/* Custody Timeline */}
                <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="text-sm font-bold">
                    Custody History ({custodyRecords.length})
                  </h3>
                  <ol className="space-y-3">
                    {custodyRecords.map((rec, idx) => (
                      <li
                        key={`${rec.timestamp}-${idx}`}
                        className="relative rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <StageBadge stage={rec.stage} />
                          <span className="text-[11px] text-slate-500">
                            {formatTimestamp(rec.timestamp)}
                          </span>
                        </div>
                        <p className="mt-2 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                          {shortenAddress(rec.from)} → {shortenAddress(rec.to)}
                        </p>
                        {rec.note ? (
                          <p className="mt-1 text-slate-600 dark:text-slate-400">
                            {rec.note}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* TAB 3: VERIFY & SCAN */}
        {activeTab === "verify" ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Scanner Column */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold">
                  <ScanLine className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                  QR Scanner &amp; Lookup
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Scan using your camera, upload a QR PNG, or type the Batch ID.
                </p>
              </div>

              {/* Camera Viewport */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950/95 dark:border-slate-800">
                {scannerActive ? (
                  <div id={SCANNER_REGION_ID} className="min-h-[260px] w-full" />
                ) : (
                  <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 px-4 py-8 text-center text-slate-400">
                    <Camera className="h-9 w-9 opacity-60" />
                    <p className="text-xs">Camera scanner is paused</p>
                  </div>
                )}
              </div>

              {scannerError ? (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {scannerError}
                </p>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                {scannerActive ? (
                  <button
                    type="button"
                    onClick={() => void stopScanner()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <CameraOff className="h-4 w-4" />
                    Stop Camera
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startCameraScanner()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                  >
                    <Camera className="h-4 w-4" />
                    Start Camera
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <Upload className="h-4 w-4" />
                  Upload QR Image
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleQrImageUpload}
                  className="hidden"
                />
              </div>

              <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <div>
                  <label
                    htmlFor="verifyBatchId"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Batch ID
                  </label>
                  <input
                    id="verifyBatchId"
                    type="text"
                    value={verifyInputId}
                    onChange={(e) => setVerifyInputId(e.target.value)}
                    placeholder="PT-2026-0001"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label
                    htmlFor="scanLocation"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Scan Location (for on-chain audit log)
                  </label>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="scanLocation"
                      type="text"
                      value={scanLocation}
                      onChange={(e) => setScanLocation(e.target.value)}
                      placeholder="e.g. City Care Pharmacy, Bengaluru"
                      className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3.5 text-sm outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void loadBatchForVerify(verifyInputId)}
                    disabled={verifyLoading || !configured || !verifyInputId.trim()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-600 px-3 py-2.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50 dark:border-teal-500 dark:text-teal-300 dark:hover:bg-teal-950/50"
                  >
                    {verifyLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    Verify (Read-Only)
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLogScan()}
                    disabled={loggingScan || !configured || !verifyInputId.trim()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    {loggingScan ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )}
                    Log On-Chain Scan
                  </button>
                </div>
              </div>
            </section>

            {/* Verification Result Column */}
            <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
              {!verifiedBatch ? (
                <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-3 text-center text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="h-12 w-12 opacity-25" />
                  <div>
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      No batch verified yet
                    </p>
                    <p className="mt-1 max-w-sm text-xs">
                      Scan a batch QR code or enter a Batch ID to verify authenticity, inspect custody history, or record a scan on-chain.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Authenticity / Counterfeit Status Banner */}
                  {verifiedBatch.counterfeitFlagged || lastScanAlert ? (
                    <div className="flex items-start gap-3 rounded-2xl border-2 border-rose-500 bg-rose-50 p-4 text-rose-950 dark:bg-rose-950/60 dark:text-rose-100">
                      <ShieldAlert className="mt-0.5 h-7 w-7 shrink-0 text-rose-600 dark:text-rose-400" />
                      <div>
                        <p className="text-base font-extrabold tracking-tight">
                          COUNTERFEIT ALERT — Duplicate Post-Dispense Scan Detected
                        </p>
                        <p className="mt-1 text-xs leading-relaxed">
                          This batch has been scanned{" "}
                          <strong>{verifiedBatch.postDispenseScanCount}</strong> times after being
                          Dispensed. Because genuine single-use packs should not be verified more
                          than once post-dispense, this unit may be cloned or counterfeit.
                        </p>
                      </div>
                    </div>
                  ) : verifiedBatch.stage === BatchStage.Recalled ? (
                    <div className="flex items-start gap-3 rounded-2xl border-2 border-amber-500 bg-amber-50 p-4 text-amber-950 dark:bg-amber-950/60 dark:text-amber-100">
                      <Ban className="mt-0.5 h-7 w-7 shrink-0 text-amber-600 dark:text-amber-400" />
                      <div>
                        <p className="text-base font-extrabold tracking-tight">
                          RECALLED BATCH — Do Not Use
                        </p>
                        <p className="mt-1 text-xs leading-relaxed">
                          This batch was officially recalled by the regulator. Check the custody
                          log below for the recall reason.
                        </p>
                      </div>
                    </div>
                  ) : verifiedBatch.stage === BatchStage.Dispensed ? (
                    <div className="flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-100">
                      <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div>
                        <p className="text-sm font-bold">
                          Dispensed &amp; Authentic (Post-dispense scans:{" "}
                          {verifiedBatch.postDispenseScanCount} / 1 allowed)
                        </p>
                        <p className="mt-0.5 text-xs opacity-90">
                          {verifiedBatch.postDispenseScanCount === 0
                            ? "This dispensed batch has not been scanned yet. One genuine verification scan is permitted."
                            : "This is the first post-dispense scan. Any future scan logged on-chain will trigger a counterfeit alert."}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-100">
                      <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div>
                        <p className="text-sm font-bold">
                          Authentic Batch — Verified On-Chain
                        </p>
                        <p className="mt-0.5 text-xs opacity-90">
                          Currently in the{" "}
                          <strong>{STAGE_LABELS[verifiedBatch.stage]}</strong> stage with no
                          counterfeit flags or recalls.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Metadata Summary */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-slate-500">
                        {verifiedBatch.batchId}
                      </p>
                      <h3 className="text-xl font-bold">{verifiedBatch.drugName}</h3>
                      <p className="text-xs text-slate-500">
                        {verifiedBatch.manufacturerName}
                      </p>
                    </div>
                    <StageBadge stage={verifiedBatch.stage} />
                  </div>

                  <StageStepper stage={verifiedBatch.stage} />

                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-4 dark:bg-slate-950/60">
                    <div>
                      <p className="text-slate-500">Quantity</p>
                      <p className="mt-0.5 font-semibold">{verifiedBatch.quantity}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Expiry</p>
                      <p className="mt-0.5 font-semibold">
                        {formatDateOnly(verifiedBatch.expiryDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Total Scans</p>
                      <p className="mt-0.5 font-semibold">{verifiedBatch.totalScans}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Post-Dispense</p>
                      <p
                        className={`mt-0.5 font-semibold ${
                          verifiedBatch.postDispenseScanCount > 1
                            ? "text-rose-600 dark:text-rose-400"
                            : ""
                        }`}
                      >
                        {verifiedBatch.postDispenseScanCount}
                      </p>
                    </div>
                  </div>

                  {/* Scan Audit History */}
                  <div className="space-y-2">
                    <h4 className="text-sm font-bold">
                      On-Chain Scan Audit Log ({verifiedScans.length})
                    </h4>
                    {verifiedScans.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 px-4 py-4 text-center text-xs text-slate-500 dark:border-slate-800">
                        No scans logged on-chain for this batch yet.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {verifiedScans.map((scan, idx) => (
                          <li
                            key={`${scan.timestamp}-${idx}`}
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                              scan.flaggedCounterfeit
                                ? "border-rose-300 bg-rose-50/80 dark:border-rose-800 dark:bg-rose-950/40"
                                : "border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/50"
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <StageBadge stage={scan.stageAtScan} />
                                {scan.flaggedCounterfeit ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                    <AlertTriangle className="h-3 w-3" />
                                    Counterfeit Flag
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                {scan.location || "Unspecified"} ·{" "}
                                <span className="font-mono">
                                  {shortenAddress(scan.scanner)}
                                </span>
                              </p>
                            </div>
                            <span className="text-[11px] text-slate-500">
                              {formatTimestamp(scan.timestamp)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Custody Summary */}
                  <div className="space-y-2">
                    <h4 className="text-sm font-bold">
                      Custody Trail ({verifiedCustody.length})
                    </h4>
                    <ul className="space-y-1.5">
                      {verifiedCustody.map((rec, idx) => (
                        <li
                          key={`${rec.timestamp}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950/60"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <StageBadge stage={rec.stage} />
                            <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                              {shortenAddress(rec.from)} → {shortenAddress(rec.to)}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500">
                            {formatTimestamp(rec.timestamp)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </section>
          </div>
        ) : null}
      </main>
    </div>
  );
}
