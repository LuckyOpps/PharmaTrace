import { NextResponse } from "next/server";
import {
  getClientIp,
  recordRateLimitHit,
} from "@/lib/server/rate-limit";
import {
  getRelayerContract,
  isRelayerConfigured,
  safeRelayerError,
  sanitizeBatchId,
  sanitizeText,
} from "@/lib/server/relayer";

const MAX_SCANS_PER_MIN = 10;
const WINDOW_MS = 60 * 1000;

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = recordRateLimitHit(
    `scan:${ip}`,
    MAX_SCANS_PER_MIN,
    WINDOW_MS
  );
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Scan rate limit reached. Please wait ${limit.retryAfterSeconds}s before logging another scan.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const record = body as Record<string, unknown>;
  const batchId = sanitizeBatchId(record.batchId);
  const location = sanitizeText(record.location ?? "", 160);

  if (!batchId) {
    return NextResponse.json(
      { error: "Valid Batch ID is required." },
      { status: 400 }
    );
  }
  if (location === null) {
    return NextResponse.json(
      { error: "Scan location must be under 160 characters." },
      { status: 400 }
    );
  }

  if (!isRelayerConfigured()) {
    return NextResponse.json(
      {
        error: "Server relayer is not configured. Use wallet signing instead.",
        fallbackWallet: true,
      },
      { status: 503 }
    );
  }

  try {
    const { contract } = await getRelayerContract();
    const tx = await contract.logScan(
      batchId,
      location || "Public verification checkpoint"
    );
    const receipt = await tx.wait(1);

    let counterfeitAlert = false;
    if (receipt && Array.isArray(receipt.logs)) {
      for (const log of receipt.logs) {
        try {
          const parsed = contract.interface.parseLog({
            topics: Array.from(log.topics),
            data: log.data,
          });
          if (parsed?.name === "CounterfeitAlert") {
            counterfeitAlert = true;
            break;
          }
        } catch {
          // Ignore logs from unrelated contracts
        }
      }
    }

    return NextResponse.json({
      ok: true,
      batchId,
      counterfeitAlert,
      txHash: tx.hash as string,
      relayed: true,
    });
  } catch (err) {
    const mapped = safeRelayerError(err);
    return NextResponse.json(
      {
        error: mapped.message,
        ...(mapped.fallbackWallet ? { fallbackWallet: true } : {}),
      },
      { status: mapped.status }
    );
  }
}
