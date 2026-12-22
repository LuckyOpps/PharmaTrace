import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

export type AppRole = "ADMIN" | "SUPPLY_CHAIN" | "VERIFIER";
export type AuthenticatedRole = Exclude<AppRole, "VERIFIER">;

export const SESSION_COOKIE_NAME = "pharmatrace_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

// Process-scoped fallback secret only for local development when SESSION_SECRET is absent.
const devFallbackSecret = randomBytes(32).toString("hex");

interface SessionPayload {
  role: AuthenticatedRole;
  iat: number;
  exp: number;
}

function getSessionSecret(): string | null {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV !== "production") {
    return devFallbackSecret;
  }
  return null;
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

function sha256Equal(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

function signPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

export function isAuthConfigured(): boolean {
  const adminPw = process.env.ADMIN_PASSWORD?.trim();
  const supplyPw = process.env.SUPPLY_PASSWORD?.trim();
  return Boolean((adminPw || supplyPw) && getSessionSecret());
}

export function verifyPasscode(passcode: string): AuthenticatedRole | null {
  const trimmed = passcode.trim();
  if (!trimmed) return null;

  const adminPw = process.env.ADMIN_PASSWORD?.trim() ?? "";
  const supplyPw = process.env.SUPPLY_PASSWORD?.trim() ?? "";

  if (adminPw && sha256Equal(trimmed, adminPw)) {
    return "ADMIN";
  }
  if (supplyPw && sha256Equal(trimmed, supplyPw)) {
    return "SUPPLY_CHAIN";
  }
  return null;
}

export function createSessionToken(role: AuthenticatedRole): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error("SESSION_SECRET is not configured on the server.");
  }

  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    role,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };

  const encoded = base64UrlEncode(JSON.stringify(payload));
  const signature = signPayload(encoded, secret);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(
  token: string | undefined | null
): AuthenticatedRole | null {
  if (!token) return null;

  const secret = getSessionSecret();
  if (!secret) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = signPayload(encoded, secret);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded)) as Partial<SessionPayload>;
    if (parsed.role !== "ADMIN" && parsed.role !== "SUPPLY_CHAIN") {
      return null;
    }
    const now = Math.floor(Date.now() / 1000);
    if (typeof parsed.exp !== "number" || parsed.exp <= now) {
      return null;
    }
    return parsed.role;
  } catch {
    return null;
  }
}

export async function getSessionRole(): Promise<AppRole> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token) ?? "VERIFIER";
}

export function applySessionCookie(
  response: NextResponse,
  role: AuthenticatedRole
): void {
  const token = createSessionToken(role);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
}
