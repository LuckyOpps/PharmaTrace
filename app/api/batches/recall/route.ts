import { NextResponse } from "next/server";
import { getSessionRole } from "@/lib/server/auth";
import {
  getRelayerContract,
  isRelayerConfigured,
  safeRelayerError,
  sanitizeBatchId,
  sanitizeText,
} from "@/lib/server/relayer";

export async function POST(request: Request) {
  const role = await getSessionRole();
  if (role !== "ADMIN") {
    return NextResponse.json(
      { error: "Admin passcode required to issue a batch recall." },
      { status: 403 }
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
  const reason = sanitizeText(record.reason ?? "", 240);

  if (!batchId) {
    return NextResponse.json(
      { error: "Valid Batch ID is required." },
      { status: 400 }
    );
  }
  if (reason === null) {
    return NextResponse.json(
      { error: "Recall reason must be under 240 characters." },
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
    const tx = await contract.recallBatch(
      batchId,
      reason || "Emergency recall issued by Admin"
    );
    await tx.wait(1);

    return NextResponse.json({
      ok: true,
      batchId,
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
