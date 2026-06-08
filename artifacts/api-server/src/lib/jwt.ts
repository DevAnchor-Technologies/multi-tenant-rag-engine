/**
 * Minimal HS256 JWT utilities using Node's built-in crypto.
 * Used for email+password API login tokens so protected endpoints
 * can verify them without a browser session cookie.
 */

import { createHmac, timingSafeEqual } from "crypto";

function b64url(input: string | Buffer): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

function getSecret(): string {
  const key = process.env.CLERK_SECRET_KEY;
  if (!key) throw new Error("CLERK_SECRET_KEY is not set");
  return key;
}

export interface TokenClaims {
  sub: string;
  email: string;
  iat: number;
  exp: number;
  typ: "api_session";
}

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7;

export function signApiToken(clerkUserId: string, email: string): string {
  const secret = getSecret();
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenClaims = {
    sub: clerkUserId,
    email,
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
    typ: "api_session",
  };

  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const sig = b64url(createHmac("sha256", secret).update(`${header}.${body}`).digest());
  return `${header}.${body}.${sig}`;
}

export function verifyApiToken(token: string): TokenClaims | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, payload, sig] = parts as [string, string, string];
    const secret = getSecret();
    const expected = b64url(createHmac("sha256", secret).update(`${header}.${payload}`).digest());

    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;

    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as TokenClaims;
    if (claims.typ !== "api_session") return null;
    if (Math.floor(Date.now() / 1000) > claims.exp) return null;
    return claims;
  } catch {
    return null;
  }
}
