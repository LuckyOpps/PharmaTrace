import { NextResponse } from "next/server";
import { isAddress } from "ethers";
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
  if (role !== "ADMIN" && role !== "SUPPLY_CHAIN") {
    return NextResponse.json(
      { error: "Supply Chain or Admin passcode required to transfer custody." },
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
  const to = typeof record.to === "string" ? record.to.trim() : "";
  const nextStage = Number(record.nextStage);
  const note = sanitizeText(record.note ?? "", 240);

  if (!batchId) {
    return NextResponse.json(
      { error: "Valid Batch ID is required." },
      { status: 400 }
    );
  }
  if (!isAddress(to)) {
    return NextResponse.json(
      { error: "Valid recipient 0x wallet address is required." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(nextStage) || nextStage < 1 || nextStage > 3) {
    return NextResponse.json(
      { error: "Invalid next stage. Allowed: Distributed (1), AtPharmacy (2), Dispensed (3)." },
      { status: 400 }
    );
  }
  if (note === null) {
    return NextResponse.json(
      { error: "Handover note must be under 240 characters." },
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
    const tx = await contract.transferCustody(
      batchId,
      to,
      nextStage,
      note || "Custody transferred via PharmaTrace relayer"
    );
    await tx.wait(1);

    return NextResponse.json({
      ok: true,
      batchId,
      nextStage,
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
