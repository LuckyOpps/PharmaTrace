import { NextResponse } from "next/server";
import {
  applySessionCookie,
  isAuthConfigured,
  verifyPasscode,
} from "@/lib/server/auth";
import {
  checkRateLimit,
  getClientIp,
  recordRateLimitHit,
  resetRateLimit,
} from "@/lib/server/rate-limit";

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 60 * 1000;

export async function POST(request: Request) {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { error: "Passcode authentication is not configured on the server." },
      { status: 503 }
    );
  }

  const ip = getClientIp(request);
  const rateKey = `login-fail:${ip}`;
  const currentLimit = checkRateLimit(rateKey, MAX_FAILED_ATTEMPTS, WINDOW_MS);

  if (!currentLimit.allowed) {
    return NextResponse.json(
      {
        error: `Too many failed attempts. Try again in ${currentLimit.retryAfterSeconds}s.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(currentLimit.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const passcode =
    typeof body === "object" &&
    body !== null &&
    "passcode" in body &&
    typeof (body as { passcode: unknown }).passcode === "string"
      ? (body as { passcode: string }).passcode
      : "";

  if (!passcode.trim() || passcode.length > 128) {
    return NextResponse.json(
      { error: "Please enter a valid passcode." },
      { status: 400 }
    );
  }

  const matchedRole = verifyPasscode(passcode);
  if (!matchedRole) {
    const failed = recordRateLimitHit(rateKey, MAX_FAILED_ATTEMPTS, WINDOW_MS);
    const remaining = Math.max(0, failed.remaining);
    return NextResponse.json(
      {
        error:
          remaining > 0
            ? `Invalid passcode. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining this minute.`
            : "Invalid passcode. Too many attempts — please wait 60 seconds.",
      },
      { status: 401 }
    );
  }

  resetRateLimit(rateKey);

  const response = NextResponse.json({
    ok: true,
    role: matchedRole,
  });
  applySessionCookie(response, matchedRole);
  return response;
}
