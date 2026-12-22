import { Contract, JsonRpcProvider, Network, Wallet, ZeroAddress, isAddress } from "ethers";
import {
  DEFAULT_CONTRACT_ADDRESS,
  DEFAULT_SEPOLIA_RPCS,
  PHARMATRACE_ABI,
} from "@/lib/contract";

const PRIVATE_KEY_PATTERN = /^(0x)?[0-9a-fA-F]{64}$/;
const SEPOLIA_CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID?.trim() || "11155111");
const SEPOLIA_NETWORK = Network.from({ name: "sepolia", chainId: SEPOLIA_CHAIN_ID });

function normalizePrivateKey(raw: string): string | null {
  const trimmed = raw.trim();
  if (!PRIVATE_KEY_PATTERN.test(trimmed)) return null;
  return trimmed.startsWith("0x") ? trimmed : `0x${trimmed}`;
}

export function getServerContractConfig(): {
  contractAddress: string;
  rpcUrl: string;
  relayerPrivateKey: string | null;
} {
  const rawAddr = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS?.trim() ?? "";
  const contractAddress =
    rawAddr && isAddress(rawAddr) && rawAddr !== ZeroAddress
      ? rawAddr
      : DEFAULT_CONTRACT_ADDRESS;
  const rpcUrl =
    process.env.NEXT_PUBLIC_RPC_URL?.trim() || DEFAULT_SEPOLIA_RPCS[0];
  const relayerPrivateKey = normalizePrivateKey(
    process.env.RELAYER_PRIVATE_KEY ?? ""
  );

  return {
    contractAddress,
    rpcUrl,
    relayerPrivateKey,
  };
}

export function isRelayerConfigured(): boolean {
  const { contractAddress, rpcUrl, relayerPrivateKey } =
    getServerContractConfig();
  return Boolean(
    relayerPrivateKey &&
      rpcUrl &&
      contractAddress &&
      isAddress(contractAddress) &&
      contractAddress !== ZeroAddress
  );
}

export async function getRelayerContract(): Promise<{
  contract: Contract;
  provider: JsonRpcProvider;
}> {
  const { contractAddress, rpcUrl, relayerPrivateKey } =
    getServerContractConfig();

  if (!relayerPrivateKey) {
    throw new Error("RELAYER_NOT_CONFIGURED");
  }
  if (!contractAddress || !isAddress(contractAddress) || contractAddress === ZeroAddress) {
    throw new Error("CONTRACT_NOT_CONFIGURED");
  }

  const candidates = [rpcUrl, ...DEFAULT_SEPOLIA_RPCS].filter(
    (url, idx, arr) => url && arr.indexOf(url) === idx
  );

  let lastErr: Error | null = null;
  for (const url of candidates) {
    try {
      const provider = new JsonRpcProvider(url, SEPOLIA_NETWORK, {
        staticNetwork: SEPOLIA_NETWORK,
      });
      const bytecode = await provider.getCode(contractAddress);
      if (!bytecode || bytecode === "0x") {
        lastErr = new Error("CONTRACT_NOT_DEPLOYED");
        continue;
      }
      const wallet = new Wallet(relayerPrivateKey, provider);
      const contract = new Contract(contractAddress, PHARMATRACE_ABI, wallet);
      return { contract, provider };
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error("RPC_UNREACHABLE");
    }
  }

  throw lastErr ?? new Error("CONTRACT_NOT_DEPLOYED");
}

export function safeRelayerError(err: unknown): {
  status: number;
  message: string;
  fallbackWallet?: boolean;
} {
  if (err instanceof Error) {
    if (err.message === "RELAYER_NOT_CONFIGURED") {
      return {
        status: 503,
        message: "Server relayer is not configured. Use wallet signing instead.",
        fallbackWallet: true,
      };
    }
    if (err.message === "CONTRACT_NOT_CONFIGURED") {
      return {
        status: 503,
        message: "Contract address is not configured on the server.",
      };
    }
    if (err.message === "CONTRACT_NOT_DEPLOYED") {
      return {
        status: 503,
        message: "No PharmaTrace contract bytecode found on the configured network.",
      };
    }
  }

  if (err && typeof err === "object") {
    const rec = err as { code?: string | number; reason?: string; message?: string };
    // Expose safe on-chain revert strings authored by PharmaTrace.sol only
    if (
      typeof rec.reason === "string" &&
      rec.reason.startsWith("PharmaTrace:")
    ) {
      return { status: 400, message: rec.reason.replace(/^PharmaTrace:\s*/, "") };
    }
    if (rec.code === "INSUFFICIENT_FUNDS") {
      return {
        status: 503,
        message: "Relayer testnet wallet has insufficient Sepolia ETH for gas.",
        fallbackWallet: true,
      };
    }
    if (rec.code === "CALL_EXCEPTION") {
      return {
        status: 400,
        message: "Transaction reverted by smart contract rules.",
      };
    }
  }

  return {
    status: 500,
    message: "Failed to submit transaction. Please try again shortly.",
  };
}

export function sanitizeText(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  if (cleaned.length > maxLen) return null;
  return cleaned;
}

export function sanitizeBatchId(value: unknown): string | null {
  const cleaned = sanitizeText(value, 64);
  if (!cleaned || cleaned.length === 0) return null;
  if (!/^[A-Za-z0-9._-]+$/.test(cleaned)) return null;
  return cleaned;
}
