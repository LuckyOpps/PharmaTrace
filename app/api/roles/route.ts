import { NextResponse } from "next/server";
import { isAddress } from "ethers";
import { ContractReadError } from "@/lib/contract";
import { readWalletRolesOnServer } from "@/lib/server/reads";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const address = searchParams.get("address")?.trim() ?? "";

  if (!address || !isAddress(address)) {
    return NextResponse.json(
      { ok: false, error: "Valid Ethereum address is required." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const roles = await readWalletRolesOnServer(address);
    return NextResponse.json(
      { ok: true, ...roles },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const isNetwork = err instanceof ContractReadError && err.kind === "network";
    const message =
      err instanceof Error
        ? err.message
        : "Unable to read wallet roles from Sepolia.";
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
