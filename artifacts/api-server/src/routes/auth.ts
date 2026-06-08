import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, companyMembersTable } from "@workspace/db";
import {
  LoginBody,
  ChangePasswordBody,
  ForgotPasswordBody,
  ResetPasswordBody,
} from "@workspace/api-zod";
import { requireAuth } from "../middlewares/requireAuth";
import { resolveTenant } from "../lib/tenant";
import {
  getClerkUserByEmail,
  updateClerkUserPassword,
  verifyClerkPassword,
  ClerkApiError,
} from "../lib/clerk";
import { signApiToken } from "../lib/jwt";

const router: IRouter = Router();

function getClerkUserId(req: Parameters<typeof requireAuth>[0]): string {
  return (req as unknown as { clerkUserId: string }).clerkUserId;
}

router.get("/v1/auth/me", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);
  const tenant = await resolveTenant(clerkUserId);

  res.json({
    clerk_user_id: clerkUserId,
    email: tenant?.email ?? null,
    company_id: tenant?.companyId ?? null,
    role: tenant?.role ?? null,
  });
});

router.get("/v1/auth/me/company", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);
  const tenant = await resolveTenant(clerkUserId);

  if (!tenant) {
    res.status(403).json({ error: "Not a member of any company" });
    return;
  }

  res.json({
    clerk_user_id: clerkUserId,
    email: tenant.email,
    company_id: tenant.companyId,
    role: tenant.role,
  });
});

router.post("/v1/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { email, password } = parsed.data;

  const clerkUser = await getClerkUserByEmail(email);
  if (!clerkUser) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  const valid = await verifyClerkPassword(clerkUser.id, password);
  if (!valid) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  const [member] = await db
    .select()
    .from(companyMembersTable)
    .where(eq(companyMembersTable.clerkUserId, clerkUser.id));

  let accessToken: string;
  try {
    accessToken = signApiToken(clerkUser.id, email);
  } catch {
    res.status(500).json({ error: "Failed to generate access token" });
    return;
  }

  res.json({
    access_token: accessToken,
    token_type: "bearer",
    user: {
      clerk_user_id: clerkUser.id,
      email,
      company_id: member?.companyId ?? null,
      role: member?.role ?? null,
      must_change_password: member?.mustChangePassword ?? false,
    },
  });
});

router.post("/v1/auth/password", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);

  const parsed = ChangePasswordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { current_password, new_password } = parsed.data;

  const valid = await verifyClerkPassword(clerkUserId, current_password);
  if (!valid) {
    res.status(401).json({ error: "Current password is incorrect" });
    return;
  }

  try {
    await updateClerkUserPassword(clerkUserId, new_password);

    await db
      .update(companyMembersTable)
      .set({ mustChangePassword: false })
      .where(eq(companyMembersTable.clerkUserId, clerkUserId));

    res.json({ detail: "Password updated successfully" });
  } catch (err) {
    if (err instanceof ClerkApiError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    throw err;
  }
});

router.post("/v1/auth/forgot-password", async (req, res): Promise<void> => {
  const parsed = ForgotPasswordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { email } = parsed.data;
  const clerkUser = await getClerkUserByEmail(email);
  if (!clerkUser) {
    res.status(404).json({ error: "Email not found" });
    return;
  }

  try {
    const secretKey = process.env.CLERK_SECRET_KEY ?? "";
    const response = await fetch(`https://api.clerk.com/v1/users/${clerkUser.id}/reset_password`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });

    let token = "";
    if (response.ok) {
      const body = (await response.json()) as { token?: string };
      token = body.token ?? "";
    }

    res.json({ detail: "Password reset token generated", token });
  } catch {
    res.status(500).json({ error: "Failed to generate reset token" });
  }
});

router.post("/v1/auth/reset-password", async (req, res): Promise<void> => {
  const parsed = ResetPasswordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { token, new_password } = parsed.data;

  try {
    const secretKey = process.env.CLERK_SECRET_KEY ?? "";
    const response = await fetch("https://api.clerk.com/v1/users/reset_password", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ token, password: new_password }),
    });

    if (!response.ok) {
      const body = (await response.json()) as { errors?: Array<{ long_message?: string }> };
      const msg = body.errors?.[0]?.long_message ?? "Invalid or expired token";
      res.status(400).json({ error: msg });
      return;
    }

    res.json({ detail: "Password reset successfully" });
  } catch {
    res.status(500).json({ error: "Failed to reset password" });
  }
});

export default router;
