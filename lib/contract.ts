import {
  BrowserProvider,
  Contract,
  JsonRpcProvider,
  Network,
  ZeroAddress,
  isAddress,
  type Eip1193Provider,
} from "ethers";

export enum BatchStage {
  Manufactured = 0,
  Distributed = 1,
  AtPharmacy = 2,
  Dispensed = 3,
  Recalled = 4,
}

export const STAGE_LABELS: Record<BatchStage, string> = {
  [BatchStage.Manufactured]: "Manufactured",
  [BatchStage.Distributed]: "Distributed",
  [BatchStage.AtPharmacy]: "At Pharmacy",
  [BatchStage.Dispensed]: "Dispensed",
  [BatchStage.Recalled]: "Recalled",
};

export const STAGE_DESCRIPTIONS: Record<BatchStage, string> = {
  [BatchStage.Manufactured]: "Registered by a verified manufacturer",
  [BatchStage.Distributed]: "In transit or held by a distributor",
  [BatchStage.AtPharmacy]: "Received by pharmacy for patient dispensing",
  [BatchStage.Dispensed]: "Dispensed to patient — post-dispense scans tracked",
  [BatchStage.Recalled]: "Recalled by the regulator — do not dispense or use",
};

export const STAGE_BADGE_CLASSES: Record<BatchStage, string> = {
  [BatchStage.Manufactured]:
    "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-400/30",
  [BatchStage.Distributed]:
    "bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-400/30",
  [BatchStage.AtPharmacy]:
    "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-950/60 dark:text-violet-300 dark:ring-violet-400/30",
  [BatchStage.Dispensed]:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-400/30",
  [BatchStage.Recalled]:
    "bg-amber-50 text-amber-800 ring-amber-600/30 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-400/30",
};

export const SUPPLY_CHAIN_STEPS: BatchStage[] = [
  BatchStage.Manufactured,
  BatchStage.Distributed,
  BatchStage.AtPharmacy,
  BatchStage.Dispensed,
];

// Verified live PharmaTrace contract deployed on Ethereum Sepolia (11155111)
export const DEFAULT_CONTRACT_ADDRESS =
  "0xd580F69808416B7535F1d7600AB7d5059f3Bf629";
export const DEFAULT_SEPOLIA_RPCS = [
  "https://ethereum-sepolia-rpc.publicnode.com",
  "https://rpc.sepolia.org",
  "https://sepolia.drpc.org",
  "https://1rpc.io/sepolia", // last resort only
] as const;

export const RPC_TIMEOUT_MS = 7000;

export type ReadErrorKind = "not_found" | "network" | "contract";

export class ContractReadError extends Error {
  kind: ReadErrorKind;
  constructor(kind: ReadErrorKind, message: string) {
    super(message);
    this.name = "ContractReadError";
    this.kind = kind;
  }
}

export interface InventoryItem {
  batch: BatchData;
  latestCustody: CustodyRecord | null;
}

export interface BatchBundle {
  batch: BatchData;
  custody: CustodyRecord[];
  scans: ScanRecord[];
}

const rawEnvContract = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS?.trim() ?? "";
export const CONTRACT_ADDRESS =
  rawEnvContract && isAddress(rawEnvContract) && rawEnvContract !== ZeroAddress
    ? rawEnvContract
    : DEFAULT_CONTRACT_ADDRESS;

export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL?.trim() || DEFAULT_SEPOLIA_RPCS[0];
export const TARGET_CHAIN_ID = Number(
  process.env.NEXT_PUBLIC_CHAIN_ID?.trim() || "11155111"
);
export const TARGET_CHAIN_NAME =
  process.env.NEXT_PUBLIC_CHAIN_NAME?.trim() || "Sepolia";
export const BLOCK_EXPLORER_URL =
  process.env.NEXT_PUBLIC_BLOCK_EXPLORER_URL?.trim() ||
  "https://sepolia.etherscan.io";

const SEPOLIA_NETWORK = Network.from({
  name: TARGET_CHAIN_NAME.toLowerCase(),
  chainId: TARGET_CHAIN_ID,
});

export const PHARMATRACE_ABI = [
  "constructor()",
  "function regulator() view returns (address)",
  "function verifiedManufacturers(address) view returns (bool)",
  "function transferRegulator(address newRegulator)",
  "function setManufacturer(address manufacturer, bool verified)",
  "function registerBatch(string batchId, string drugName, string manufacturerName, uint256 quantity, uint64 expiryDate)",
  "function transferCustody(string batchId, address to, uint8 nextStage, string note)",
  "function recallBatch(string batchId, string reason)",
  "function logScan(string batchId, string location) returns (bool counterfeitAlert)",
  "function batchExists(string batchId) view returns (bool)",
  "function getBatch(string batchId) view returns (tuple(string batchId, string drugName, string manufacturerName, address manufacturer, address currentCustodian, uint64 manufacturedAt, uint64 expiryDate, uint256 quantity, uint8 stage, bool exists, uint256 totalScans, uint256 postDispenseScanCount, bool counterfeitFlagged))",
  "function getCustodyHistory(string batchId) view returns (tuple(address from, address to, uint8 stage, uint64 timestamp, string note)[])",
  "function getScanHistory(string batchId) view returns (tuple(address scanner, uint64 timestamp, string location, uint8 stageAtScan, bool flaggedCounterfeit)[])",
  "function getAllBatchIds() view returns (string[])",
  "function getBatchCount() view returns (uint256)",
  "event RegulatorTransferred(address indexed previousRegulator, address indexed newRegulator)",
  "event ManufacturerVerificationUpdated(address indexed manufacturer, bool verified)",
  "event BatchCreated(string indexed batchIdIndexed, string batchId, string drugName, address indexed manufacturer, uint256 quantity, uint64 expiryDate)",
  "event CustodyTransferred(string indexed batchIdIndexed, string batchId, address indexed from, address indexed to, uint8 newStage, uint64 timestamp, string note)",
  "event BatchRecalled(string indexed batchIdIndexed, string batchId, address indexed regulator, uint64 timestamp, string reason)",
  "event ScanLogged(string indexed batchIdIndexed, string batchId, address indexed scanner, uint8 stageAtScan, uint64 timestamp, string location, bool counterfeitAlert)",
  "event CounterfeitAlert(string indexed batchIdIndexed, string batchId, address indexed scanner, uint256 postDispenseScanCount, uint64 timestamp, string location)",
] as const;

export interface BatchData {
  batchId: string;
  drugName: string;
  manufacturerName: string;
  manufacturer: string;
  currentCustodian: string;
  manufacturedAt: number;
  expiryDate: number;
  quantity: string;
  stage: BatchStage;
  exists: boolean;
  totalScans: number;
  postDispenseScanCount: number;
  counterfeitFlagged: boolean;
}

export interface CustodyRecord {
  from: string;
  to: string;
  stage: BatchStage;
  timestamp: number;
  note: string;
}

export interface ScanRecord {
  scanner: string;
  timestamp: number;
  location: string;
  stageAtScan: BatchStage;
  flaggedCounterfeit: boolean;
}

export interface WalletSnapshot {
  address: string;
  chainId: number;
  isRegulator: boolean;
  isVerifiedManufacturer: boolean;
  regulatorAddress: string;
}

export interface EthereumProvider extends Eip1193Provider {
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (
    event: string,
    listener: (...args: unknown[]) => void
  ) => void;
}

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

export function isContractConfigured(): boolean {
  return (
    CONTRACT_ADDRESS.length > 0 &&
    isAddress(CONTRACT_ADDRESS) &&
    CONTRACT_ADDRESS !== ZeroAddress
  );
}

export function getEthereumProvider(): EthereumProvider | null {
  if (typeof window === "undefined") return null;
  return window.ethereum ?? null;
}

function isLastResortRpc(url: string): boolean {
  return /(^|\/\/|\.)1rpc\.io(\/|$)/i.test(url.trim());
}

export function getReadRpcUrls(): string[] {
  const candidates = [RPC_URL, ...DEFAULT_SEPOLIA_RPCS];
  const seen = new Set<string>();
  const primary: string[] = [];
  const lastResort: string[] = [];
  for (const url of candidates) {
    const trimmed = url.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    if (isLastResortRpc(trimmed)) lastResort.push(trimmed);
    else primary.push(trimmed);
  }
  return [...primary, ...lastResort];
}

export function withTimeout<T>(
  promise: Promise<T>,
  ms = RPC_TIMEOUT_MS,
  label = "RPC request"
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function isBatchNotFoundError(err: unknown): boolean {
  if (err instanceof ContractReadError) return err.kind === "not_found";
  const text = extractErrorMessage(err).toLowerCase();
  return (
    text.includes("batch not found") ||
    text.includes("does not exist") ||
    text.includes("no batch")
  );
}

export function isNetworkOrRpcError(err: unknown): boolean {
  if (err instanceof ContractReadError) return err.kind === "network";
  const text = extractErrorMessage(err).toLowerCase();
  return (
    text.includes("failed to fetch") ||
    text.includes("network error") ||
    text.includes("network_error") ||
    text.includes("timed out") ||
    text.includes("timeout") ||
    text.includes("econnreset") ||
    text.includes("enotfound") ||
    text.includes("429") ||
    text.includes("rate limit") ||
    text.includes("too many requests") ||
    text.includes("rpc") ||
    text.includes("service unavailable") ||
    text.includes("could not detect network") ||
    text.includes("server_error")
  );
}

/**
 * Always returns a JsonRpcProvider explicitly pinned to Sepolia (chainId 11155111).
 * Never relies on window.ethereum / MetaMask for read-only verification.
 */
export function getReadProvider(rpcUrl?: string): {
  provider: JsonRpcProvider;
  rpcUrl: string;
} {
  const targetUrl = rpcUrl?.trim() || getReadRpcUrls()[0];
  const provider = new JsonRpcProvider(targetUrl, SEPOLIA_NETWORK, {
    staticNetwork: SEPOLIA_NETWORK,
  });
  return { provider, rpcUrl: targetUrl };
}

export function getReadContract(rpcUrl?: string): Contract {
  if (!isContractConfigured()) {
    throw new Error(
      `Invalid contract address configured (${CONTRACT_ADDRESS || "empty"}). Expected deployed Sepolia PharmaTrace address.`
    );
  }
  const { provider } = getReadProvider(rpcUrl);
  return new Contract(CONTRACT_ADDRESS, PHARMATRACE_ABI, provider);
}

function isBadDataError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const rec = err as { code?: string; message?: string };
  return (
    rec.code === "BAD_DATA" ||
    (typeof rec.message === "string" &&
      rec.message.includes("could not decode result data"))
  );
}

function formatReadDiagnostic(
  method: string,
  batchId: string | undefined,
  rpcUrl: string,
  err: unknown
): string {
  const batchPart = batchId ? ` for batch "${batchId}"` : "";
  if (err && typeof err === "object") {
    const rec = err as { reason?: string; code?: string };
    if (typeof rec.reason === "string" && rec.reason.includes("PharmaTrace:")) {
      return rec.reason.replace(/^PharmaTrace:\s*/, "");
    }
    if (isBadDataError(err)) {
      return `ABI decode failed calling ${method}()${batchPart} on ${CONTRACT_ADDRESS} via ${rpcUrl} (BAD_DATA: empty or mismatched response).`;
    }
  }
  return `Read call ${method}()${batchPart} failed on ${CONTRACT_ADDRESS} via ${rpcUrl}: ${extractErrorMessage(err)}`;
}

/**
 * Executes a read-only contract call pinned to Sepolia JsonRpcProvider with:
 * - explicit provider.getCode(CONTRACT_ADDRESS) verification
 * - automatic fallback across reliable Sepolia RPC endpoints
 * - clear diagnostic errors (never raw "could not decode result data")
 */
async function withReadContract<T>(
  method: string,
  batchId: string | undefined,
  fn: (contract: Contract, rpcUrl: string) => Promise<T>
): Promise<T> {
  if (!isContractConfigured()) {
    throw new ContractReadError(
      "contract",
      `Contract address is invalid or missing (${CONTRACT_ADDRESS || "empty"}).`
    );
  }

  const rpcUrls = getReadRpcUrls();
  let lastError: string | null = null;
  let sawNetworkError = false;

  for (const rpcUrl of rpcUrls) {
    try {
      const { provider } = getReadProvider(rpcUrl);
      const code = await withTimeout(
        provider.getCode(CONTRACT_ADDRESS),
        RPC_TIMEOUT_MS,
        `getCode via ${rpcUrl}`
      );
      if (!code || code === "0x") {
        const msg = `No contract bytecode found at ${CONTRACT_ADDRESS} on Sepolia (${TARGET_CHAIN_ID}) via ${rpcUrl}. Check NEXT_PUBLIC_CONTRACT_ADDRESS.`;
        console.warn("[PharmaTrace]", msg);
        lastError = msg;
        continue;
      }

      const contract = new Contract(CONTRACT_ADDRESS, PHARMATRACE_ABI, provider);
      return await withTimeout(
        fn(contract, rpcUrl),
        RPC_TIMEOUT_MS * 2,
        `${method}() via ${rpcUrl}`
      );
    } catch (err) {
      const diagnostic = formatReadDiagnostic(method, batchId, rpcUrl, err);
      console.warn("[PharmaTrace]", diagnostic);
      lastError = diagnostic;

      // Don't retry other RPCs if the contract cleanly reverted ("batch not found")
      if (
        err &&
        typeof err === "object" &&
        typeof (err as { reason?: string }).reason === "string" &&
        (err as { reason: string }).reason.startsWith("PharmaTrace:")
      ) {
        const isNotFound = (err as { reason: string }).reason
          .toLowerCase()
          .includes("batch not found");
        throw new ContractReadError(
          isNotFound ? "not_found" : "contract",
          diagnostic
        );
      }

      if (isNetworkOrRpcError(err)) {
        sawNetworkError = true;
      }
    }
  }

  throw new ContractReadError(
    sawNetworkError ? "network" : "contract",
    lastError ??
      `Unable to reach Sepolia RPC endpoints for ${method}() on ${CONTRACT_ADDRESS}.`
  );
}

export async function getWriteContract(): Promise<{
  contract: Contract;
  provider: BrowserProvider;
  address: string;
  chainId: number;
}> {
  if (!isContractConfigured()) {
    throw new Error(
      "Contract address is not configured. Set NEXT_PUBLIC_CONTRACT_ADDRESS."
    );
  }

  const ethereum = getEthereumProvider();
  if (!ethereum) {
    throw new Error(
      "No Web3 wallet detected. Please install MetaMask to sign transactions."
    );
  }

  const provider = new BrowserProvider(ethereum);
  await provider.send("eth_requestAccounts", []);
  const signer = await provider.getSigner();
  const network = await provider.getNetwork();
  const address = await signer.getAddress();
  const contract = new Contract(CONTRACT_ADDRESS, PHARMATRACE_ABI, signer);

  return {
    contract,
    provider,
    address,
    chainId: Number(network.chainId),
  };
}

export async function switchToTargetNetwork(): Promise<void> {
  const ethereum = getEthereumProvider();
  if (!ethereum) throw new Error("No Web3 wallet detected.");

  const hexChainId = `0x${TARGET_CHAIN_ID.toString(16)}`;
  await ethereum.request({
    method: "wallet_switchEthereumChain",
    params: [{ chainId: hexChainId }],
  });
}

export async function readWalletRoles(address: string): Promise<{
  isRegulator: boolean;
  isVerifiedManufacturer: boolean;
  regulatorAddress: string;
  error?: string;
}> {
  if (!isContractConfigured() || !isAddress(address)) {
    return {
      isRegulator: false,
      isVerifiedManufacturer: false,
      regulatorAddress: "",
    };
  }

  // Prefer server-side API route so browser CORS / Brave Shields never block role reads
  if (typeof window !== "undefined") {
    try {
      const res = await withTimeout(
        fetch(`/api/roles?address=${encodeURIComponent(address)}`, {
          cache: "no-store",
        }),
        RPC_TIMEOUT_MS * 2,
        "Server role lookup"
      );
      const data = (await res.json()) as {
        ok?: boolean;
        isRegulator?: boolean;
        isVerifiedManufacturer?: boolean;
        regulatorAddress?: string;
        error?: string;
      };
      if (res.ok && data.ok) {
        return {
          isRegulator: Boolean(data.isRegulator),
          isVerifiedManufacturer: Boolean(data.isVerifiedManufacturer),
          regulatorAddress: data.regulatorAddress ?? "",
        };
      }
      if (res.status >= 400 && res.status < 500) {
        return {
          isRegulator: false,
          isVerifiedManufacturer: false,
          regulatorAddress: "",
          error: data.error || "Unable to verify wallet roles.",
        };
      }
    } catch (err) {
      console.warn(
        "[PharmaTrace] Server roles route failed; falling back to direct Sepolia RPC:",
        extractErrorMessage(err)
      );
    }
  }

  try {
    return await withReadContract(
      "regulator/verifiedManufacturers",
      undefined,
      async (contract) => {
        const [regulatorAddr, isManufacturer] = (await Promise.all([
          contract.regulator(),
          contract.verifiedManufacturers(address),
        ])) as [string, boolean];

        return {
          isRegulator: regulatorAddr.toLowerCase() === address.toLowerCase(),
          isVerifiedManufacturer: Boolean(isManufacturer),
          regulatorAddress: regulatorAddr,
        };
      }
    );
  } catch (err) {
    return {
      isRegulator: false,
      isVerifiedManufacturer: false,
      regulatorAddress: "",
      error: extractErrorMessage(err),
    };
  }
}

type RawBatchTuple = {
  batchId: string;
  drugName: string;
  manufacturerName: string;
  manufacturer: string;
  currentCustodian: string;
  manufacturedAt: bigint;
  expiryDate: bigint;
  quantity: bigint;
  stage: bigint;
  exists: boolean;
  totalScans: bigint;
  postDispenseScanCount: bigint;
  counterfeitFlagged: boolean;
};

type RawCustodyTuple = {
  from: string;
  to: string;
  stage: bigint;
  timestamp: bigint;
  note: string;
};

type RawScanTuple = {
  scanner: string;
  timestamp: bigint;
  location: string;
  stageAtScan: bigint;
  flaggedCounterfeit: boolean;
};

export function normalizeBatch(raw: RawBatchTuple): BatchData {
  return {
    batchId: raw.batchId,
    drugName: raw.drugName,
    manufacturerName: raw.manufacturerName,
    manufacturer: raw.manufacturer,
    currentCustodian: raw.currentCustodian,
    manufacturedAt: Number(raw.manufacturedAt),
    expiryDate: Number(raw.expiryDate),
    quantity: raw.quantity.toString(),
    stage: Number(raw.stage) as BatchStage,
    exists: raw.exists,
    totalScans: Number(raw.totalScans),
    postDispenseScanCount: Number(raw.postDispenseScanCount),
    counterfeitFlagged: raw.counterfeitFlagged,
  };
}

export function normalizeCustodyRecord(raw: RawCustodyTuple): CustodyRecord {
  return {
    from: raw.from,
    to: raw.to,
    stage: Number(raw.stage) as BatchStage,
    timestamp: Number(raw.timestamp),
    note: raw.note,
  };
}

export function normalizeScanRecord(raw: RawScanTuple): ScanRecord {
  return {
    scanner: raw.scanner,
    timestamp: Number(raw.timestamp),
    location: raw.location,
    stageAtScan: Number(raw.stageAtScan) as BatchStage,
    flaggedCounterfeit: raw.flaggedCounterfeit,
  };
}

async function fetchBatchBundleDirect(batchId: string): Promise<BatchBundle> {
  return withReadContract(
    "getBatch/getCustodyHistory/getScanHistory",
    batchId,
    async (contract) => {
      const [rawBatch, rawCustody, rawScans] = (await Promise.all([
        contract.getBatch(batchId),
        contract.getCustodyHistory(batchId),
        contract.getScanHistory(batchId),
      ])) as [RawBatchTuple, RawCustodyTuple[], RawScanTuple[]];

      const batch = normalizeBatch(rawBatch);
      if (!batch.exists) {
        throw new ContractReadError(
          "not_found",
          `Batch "${batchId}" was not found on Sepolia.`
        );
      }

      return {
        batch,
        custody: rawCustody.map(normalizeCustodyRecord),
        scans: rawScans.map(normalizeScanRecord),
      };
    }
  );
}

/**
 * Fetches a full batch bundle.
 * In the browser, prefers the Next.js server-side read API (/api/batches/[batchId])
 * to avoid CORS, Brave Shields, and flaky browser-side RPC blocks, then falls
 * back cleanly to the ordered client-side Sepolia RPC chain.
 */
export async function fetchBatchBundle(batchId: string): Promise<BatchBundle> {
  const cleanId = parseBatchQrPayload(batchId);
  if (!cleanId) {
    throw new ContractReadError("not_found", "Please enter a valid Batch ID.");
  }

  if (typeof window !== "undefined") {
    try {
      const res = await withTimeout(
        fetch(`/api/batches/${encodeURIComponent(cleanId)}`, {
          cache: "no-store",
        }),
        RPC_TIMEOUT_MS * 2,
        "Server batch lookup"
      );
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        error?: string;
        batch?: BatchData;
        custody?: CustodyRecord[];
        scans?: ScanRecord[];
      };

      if (res.ok && data.ok && data.batch) {
        return {
          batch: data.batch,
          custody: Array.isArray(data.custody) ? data.custody : [],
          scans: Array.isArray(data.scans) ? data.scans : [],
        };
      }

      if (res.status === 404 && data.code === "BATCH_NOT_FOUND") {
        throw new ContractReadError(
          "not_found",
          data.error || `Batch "${cleanId}" was not found on Sepolia.`
        );
      }
      // For 5xx / RPC_UNAVAILABLE, fall through to direct Sepolia fallback chain
    } catch (err) {
      if (err instanceof ContractReadError && err.kind === "not_found") {
        throw err;
      }
      console.warn(
        "[PharmaTrace] Server read route failed; falling back to direct Sepolia RPC:",
        extractErrorMessage(err)
      );
    }
  }

  return fetchBatchBundleDirect(cleanId);
}

async function fetchAllBatchIdsDirect(): Promise<string[]> {
  return withReadContract("getAllBatchIds", undefined, async (contract) => {
    const ids = (await contract.getAllBatchIds()) as string[];
    return Array.from(ids);
  });
}

export async function fetchInventoryRegistry(): Promise<{
  count: number;
  batchIds: string[];
  items: InventoryItem[];
}> {
  if (typeof window !== "undefined") {
    try {
      const res = await withTimeout(
        fetch("/api/batches", { cache: "no-store" }),
        RPC_TIMEOUT_MS * 2,
        "Server inventory lookup"
      );
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        error?: string;
        count?: number;
        batchIds?: string[];
        items?: InventoryItem[];
      };
      if (res.status === 401 || res.status === 403) {
        throw new ContractReadError(
          "contract",
          data.error ||
            "Access Restricted — Sign in with Supply or Admin passcode."
        );
      }
      if (res.ok && data.ok && Array.isArray(data.batchIds)) {
        return {
          count:
            typeof data.count === "number" ? data.count : data.batchIds.length,
          batchIds: data.batchIds,
          items: Array.isArray(data.items) ? data.items : [],
        };
      }
    } catch (err) {
      // Never bypass server auth guard with direct browser RPC reads
      if (
        err instanceof ContractReadError &&
        err.message.toLowerCase().includes("access restricted")
      ) {
        throw err;
      }
      console.warn(
        "[PharmaTrace] Server inventory route failed; falling back to direct Sepolia RPC:",
        extractErrorMessage(err)
      );
    }
  }

  const ids = await fetchAllBatchIdsDirect();
  const items: InventoryItem[] = [];
  for (const id of ids.slice(0, 50)) {
    try {
      const bundle = await fetchBatchBundleDirect(id);
      items.push({
        batch: bundle.batch,
        latestCustody:
          bundle.custody.length > 0
            ? bundle.custody[bundle.custody.length - 1]
            : null,
      });
    } catch {
      // Skip individual failed item hydration; ID stays in batchIds
    }
  }

  return {
    count: ids.length,
    batchIds: ids,
    items,
  };
}

export async function fetchAllBatchIds(): Promise<string[]> {
  const registry = await fetchInventoryRegistry();
  return registry.batchIds;
}

export function getAllowedNextStages(current: BatchStage): BatchStage[] {
  switch (current) {
    case BatchStage.Manufactured:
      return [
        BatchStage.Distributed,
        BatchStage.AtPharmacy,
        BatchStage.Dispensed,
      ];
    case BatchStage.Distributed:
      return [
        BatchStage.Distributed,
        BatchStage.AtPharmacy,
        BatchStage.Dispensed,
      ];
    case BatchStage.AtPharmacy:
      return [BatchStage.Dispensed];
    default:
      return [];
  }
}

export function encodeBatchQrPayload(batchId: string): string {
  return JSON.stringify({
    app: "pharmatrace",
    v: 1,
    batchId: batchId.trim(),
  });
}

export function parseBatchQrPayload(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "batchId" in parsed &&
      typeof (parsed as { batchId: unknown }).batchId === "string"
    ) {
      return (parsed as { batchId: string }).batchId.trim();
    }
  } catch {
    // Check URL deep-link or plain batchId fallback below
  }

  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const url = new URL(trimmed);
      const fromParam = url.searchParams.get("batch");
      if (fromParam && fromParam.trim()) {
        return fromParam.trim();
      }
    }
  } catch {
    // Plain batchId QR code fallback
  }

  return trimmed;
}

export function shortenAddress(addr: string): string {
  if (!addr || addr === ZeroAddress) return "Origin (Mint)";
  if (addr.length < 10) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function formatTimestamp(unixSeconds: number): string {
  if (!unixSeconds) return "—";
  return new Date(unixSeconds * 1000).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateOnly(unixSeconds: number): string {
  if (!unixSeconds) return "—";
  return new Date(unixSeconds * 1000).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function getExplorerTxUrl(txHash: string): string | null {
  if (!BLOCK_EXPLORER_URL || !txHash) return null;
  const base = BLOCK_EXPLORER_URL.replace(/\/$/, "");
  return `${base}/tx/${txHash}`;
}

export function getExplorerContractUrl(): string {
  const base = (BLOCK_EXPLORER_URL || "https://sepolia.etherscan.io").replace(
    /\/$/,
    ""
  );
  return `${base}/address/${CONTRACT_ADDRESS}`;
}

export function extractErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const record = err as {
      code?: string | number;
      shortMessage?: string;
      reason?: string;
      message?: string;
    };
    if (record.code === "ACTION_REJECTED" || record.code === 4001) {
      return "Transaction was rejected in your wallet.";
    }
    if (record.reason) return record.reason;
    if (record.shortMessage) return record.shortMessage;
    if (record.message) return record.message;
  }
  return "An unexpected error occurred.";
}
