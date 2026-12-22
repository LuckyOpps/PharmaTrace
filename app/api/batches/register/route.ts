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
      { error: "Admin passcode required to register batches." },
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
  const drugName = sanitizeText(record.drugName, 120);
  const manufacturerName = sanitizeText(record.manufacturerName, 120);
  const quantityNum = Number(record.quantity);
  const expiryUnix = Number(record.expiryDate);

  if (!batchId) {
    return NextResponse.json(
      { error: "Batch ID must be 1–64 characters (letters, numbers, ., _, -)." },
      { status: 400 }
    );
  }
  if (!drugName || drugName.length === 0) {
    return NextResponse.json(
      { error: "Drug name is required (max 120 characters)." },
      { status: 400 }
    );
  }
  if (!manufacturerName || manufacturerName.length === 0) {
    return NextResponse.json(
      { error: "Manufacturer name is required (max 120 characters)." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(quantityNum) || quantityNum <= 0 || quantityNum > 100_000_000) {
    return NextResponse.json(
      { error: "Quantity must be a positive whole number." },
      { status: 400 }
    );
  }
  const nowUnix = Math.floor(Date.now() / 1000);
  if (!Number.isInteger(expiryUnix) || expiryUnix <= nowUnix) {
    return NextResponse.json(
      { error: "Expiration date must be a valid future timestamp." },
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
    const tx = await contract.registerBatch(
      batchId,
      drugName,
      manufacturerName,
      BigInt(quantityNum),
      BigInt(expiryUnix)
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
