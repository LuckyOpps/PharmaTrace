import { NextResponse } from "next/server";
import { ContractReadError } from "@/lib/contract";
import { readInventoryOnServer } from "@/lib/server/reads";

export async function GET() {
  try {
    const data = await readInventoryOnServer();
    return NextResponse.json(
      { ok: true, ...data },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const isNetwork = err instanceof ContractReadError && err.kind === "network";
    const message =
      err instanceof Error
        ? err.message
        : "Unable to load inventory from Sepolia.";
    return NextResponse.json(
      {
        ok: false,
        code: isNetwork ? "RPC_UNAVAILABLE" : "READ_FAILED",
        error: message,
      },
      {
        status: isNetwork ? 503 : 500,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
