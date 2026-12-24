import { NextResponse } from "next/server";
import { ContractReadError, parseBatchQrPayload } from "@/lib/contract";
import { readBatchBundleOnServer } from "@/lib/server/reads";

export async function GET(
  _req: Request,
  context: { params: Promise<{ batchId: string }> }
) {
  const { batchId: rawId } = await context.params;
  const decoded = decodeURIComponent(rawId ?? "");
  const cleanId = parseBatchQrPayload(decoded);

  if (!cleanId || cleanId.length > 64) {
    return NextResponse.json(
      {
        ok: false,
        code: "BATCH_NOT_FOUND",
        error: "Please enter a valid Batch ID.",
      },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const bundle = await readBatchBundleOnServer(cleanId);
    return NextResponse.json(
      { ok: true, ...bundle },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof ContractReadError && err.kind === "not_found") {
      return NextResponse.json(
        {
          ok: false,
          code: "BATCH_NOT_FOUND",
          error: `Batch "${cleanId}" was not found on the Sepolia contract.`,
        },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    const isNetwork = err instanceof ContractReadError && err.kind === "network";
    return NextResponse.json(
      {
        ok: false,
        code: isNetwork ? "RPC_UNAVAILABLE" : "READ_FAILED",
        error:
          err instanceof Error
            ? err.message
            : "Unable to read batch data from Sepolia.",
      },
      {
        status: isNetwork ? 503 : 500,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
