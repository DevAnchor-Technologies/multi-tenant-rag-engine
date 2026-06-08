import { getAuth } from "@clerk/express";
import type { Request, Response, NextFunction } from "express";
import { verifyApiToken } from "../lib/jwt";

/**
 * requireAuth — attaches clerkUserId to the request.
 *
 * Accepts two token types:
 *   1. Our own HS256 API tokens (issued by POST /v1/auth/login for
 *      email+password headless clients). Verified with our signing secret.
 *   2. Clerk session tokens (issued by Clerk SDK for SSO/browser flows).
 *      Verified via the @clerk/express clerkMiddleware context.
 *
 * Returns 401 when neither path produces a valid user ID.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (bearerToken) {
    const claims = verifyApiToken(bearerToken);
    if (claims) {
      (req as Request & { clerkUserId: string }).clerkUserId = claims.sub;
      next();
      return;
    }
  }

  const auth = getAuth(req);
  const userId = auth?.userId;
  if (userId) {
    (req as Request & { clerkUserId: string }).clerkUserId = userId;
    next();
    return;
  }

  res.status(401).json({ error: "Unauthorized" });
}
