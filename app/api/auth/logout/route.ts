import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/server/auth";

export async function POST() {
  const response = NextResponse.json({
    ok: true,
    role: "VERIFIER",
  });
  clearSessionCookie(response);
  return response;
}
