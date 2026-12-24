import { NextResponse } from "next/server";
import { ContractReadError } from "@/lib/contract";
import { getSessionRole } from "@/lib/server/auth";
import { readInventoryOnServer } from "@/lib/server/reads";

export async function GET() {
  const role = await getSessionRole();
  if (role !== "ADMIN" && role !== "SUPPLY_CHAIN") {
    return NextResponse.json(
      {
        ok: false,
        code: "UNAUTHORIZED",
        error: "Access Restricted — Sign in with Supply or Admin passcode.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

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
