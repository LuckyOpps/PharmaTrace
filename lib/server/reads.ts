import { Contract, JsonRpcProvider, Network } from "ethers";
import {
  ContractReadError,
  PHARMATRACE_ABI,
  RPC_TIMEOUT_MS,
  TARGET_CHAIN_ID,
  getReadRpcUrls,
  normalizeBatch,
  normalizeCustodyRecord,
  normalizeScanRecord,
  withTimeout,
  type BatchBundle,
  type InventoryItem,
} from "@/lib/contract";
import { getServerContractConfig } from "@/lib/server/relayer";

const SEPOLIA_NETWORK = Network.from({
  name: "sepolia",
  chainId: TARGET_CHAIN_ID,
});

async function withServerReadContract<T>(
  method: string,
  fn: (contract: Contract, contractAddress: string, rpcUrl: string) => Promise<T>
): Promise<T> {
  const { contractAddress } = getServerContractConfig();
  const rpcUrls = getReadRpcUrls();
  let lastMessage = `Unable to reach Sepolia RPC endpoints for ${method}().`;

  for (const rpcUrl of rpcUrls) {
    try {
      const provider = new JsonRpcProvider(rpcUrl, SEPOLIA_NETWORK, {
        staticNetwork: SEPOLIA_NETWORK,
      });
      const bytecode = await withTimeout(
        provider.getCode(contractAddress),
        RPC_TIMEOUT_MS,
        `getCode via ${rpcUrl}`
      );
      if (!bytecode || bytecode === "0x") {
        lastMessage = `No contract bytecode found at ${contractAddress} on Sepolia (${TARGET_CHAIN_ID}).`;
        continue;
      }

      const contract = new Contract(contractAddress, PHARMATRACE_ABI, provider);
      return await withTimeout(
        fn(contract, contractAddress, rpcUrl),
        RPC_TIMEOUT_MS * 2,
        `${method}() via ${rpcUrl}`
      );
    } catch (err) {
      if (err instanceof ContractReadError && err.kind === "not_found") {
        throw err;
      }
      if (
        err &&
        typeof err === "object" &&
        typeof (err as { reason?: string }).reason === "string" &&
        (err as { reason: string }).reason.startsWith("PharmaTrace:")
      ) {
        const reason = (err as { reason: string }).reason.replace(
          /^PharmaTrace:\s*/,
          ""
        );
        const isNotFound = reason.toLowerCase().includes("batch not found");
        throw new ContractReadError(
          isNotFound ? "not_found" : "contract",
          reason
        );
      }
      lastMessage =
        err instanceof Error
          ? `${method}() failed via ${rpcUrl}: ${err.message}`
          : `${method}() failed via ${rpcUrl}`;
    }
  }

  throw new ContractReadError("network", lastMessage);
}

export async function readBatchBundleOnServer(
  batchId: string
): Promise<BatchBundle> {
  return withServerReadContract(
    "getBatch/getCustodyHistory/getScanHistory",
    async (contract) => {
      const [rawBatch, rawCustody, rawScans] = await Promise.all([
        contract.getBatch(batchId),
        contract.getCustodyHistory(batchId),
        contract.getScanHistory(batchId),
      ]);

      const batch = normalizeBatch(rawBatch);
      if (!batch.exists) {
        throw new ContractReadError(
          "not_found",
          `Batch "${batchId}" was not found on Sepolia.`
        );
      }

      return {
        batch,
        custody: Array.from(rawCustody as Parameters<typeof normalizeCustodyRecord>[0][]).map(
          normalizeCustodyRecord
        ),
        scans: Array.from(rawScans as Parameters<typeof normalizeScanRecord>[0][]).map(
          normalizeScanRecord
        ),
      };
    }
  );
}

export async function readWalletRolesOnServer(address: string): Promise<{
  isRegulator: boolean;
  isVerifiedManufacturer: boolean;
  regulatorAddress: string;
}> {
  return withServerReadContract(
    "regulator/verifiedManufacturers",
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
}

export async function readInventoryOnServer(): Promise<{
  contractAddress: string;
  chainId: number;
  count: number;
  batchIds: string[];
  items: InventoryItem[];
}> {
  const { contractAddress } = getServerContractConfig();

  const result = await withServerReadContract(
    "getAllBatchIds/getBatchCount",
    async (contract) => {
      const [rawIds, rawCount] = (await Promise.all([
        contract.getAllBatchIds(),
        contract.getBatchCount(),
      ])) as [string[], bigint];

      const batchIds = Array.from(rawIds);
      const count = Number(rawCount);
      const items: InventoryItem[] = [];

      const slice = batchIds.slice(0, 50);
      const settled = await Promise.allSettled(
        slice.map(async (id) => {
          const [rawBatch, rawCustody] = await Promise.all([
            contract.getBatch(id),
            contract.getCustodyHistory(id),
          ]);
          const batch = normalizeBatch(rawBatch);
          const custody = Array.from(
            rawCustody as Parameters<typeof normalizeCustodyRecord>[0][]
          ).map(normalizeCustodyRecord);
          return {
            batch,
            latestCustody:
              custody.length > 0 ? custody[custody.length - 1] : null,
          } satisfies InventoryItem;
        })
      );

      for (const entry of settled) {
        if (entry.status === "fulfilled") items.push(entry.value);
      }

      return { count, batchIds, items };
    }
  );

  return {
    contractAddress,
    chainId: TARGET_CHAIN_ID,
    ...result,
  };
}
