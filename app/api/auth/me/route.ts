import { NextResponse } from "next/server";
import { getSessionRole } from "@/lib/server/auth";
import { isRelayerConfigured } from "@/lib/server/relayer";

export async function GET() {
  const role = await getSessionRole();
  return NextResponse.json(
    {
      role,
      relayerEnabled: isRelayerConfigured(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
