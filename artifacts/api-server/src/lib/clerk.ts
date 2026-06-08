/**
 * Clerk Backend API helpers
 * Uses CLERK_SECRET_KEY to call the Clerk Backend API.
 */

const CLERK_API_BASE = "https://api.clerk.com/v1";

function clerkHeaders(): Record<string, string> {
  const secret = process.env.CLERK_SECRET_KEY;
  if (!secret) throw new Error("CLERK_SECRET_KEY is not set");
  return {
    Authorization: `Bearer ${secret}`,
    "Content-Type": "application/json",
  };
}

export interface ClerkUserData {
  id: string;
  email_addresses: Array<{ email_address: string; id: string }>;
  first_name: string | null;
  last_name: string | null;
}

export async function createClerkUser(params: {
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
}): Promise<ClerkUserData> {
  const nameParts = (params.firstName ?? "").trim().split(" ");
  const firstName = nameParts[0] ?? "";
  const lastName = (nameParts.slice(1).join(" ") || params.lastName) ?? "";

  const response = await fetch(`${CLERK_API_BASE}/users`, {
    method: "POST",
    headers: clerkHeaders(),
    body: JSON.stringify({
      email_address: [params.email],
      password: params.password,
      first_name: firstName || undefined,
      last_name: lastName || undefined,
      skip_password_checks: false,
      skip_password_requirement: false,
    }),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const msg = (body as { errors?: Array<{ long_message?: string }> })?.errors?.[0]?.long_message ?? "Failed to create Clerk user";
    throw new ClerkApiError(msg, response.status);
  }

  return response.json() as Promise<ClerkUserData>;
}

export async function getClerkUserByEmail(email: string): Promise<ClerkUserData | null> {
  const response = await fetch(
    `${CLERK_API_BASE}/users?email_address=${encodeURIComponent(email)}&limit=1`,
    { headers: clerkHeaders() },
  );
  if (!response.ok) return null;
  const users = (await response.json()) as ClerkUserData[];
  return users[0] ?? null;
}

export async function updateClerkUserPassword(clerkUserId: string, newPassword: string): Promise<void> {
  const response = await fetch(`${CLERK_API_BASE}/users/${clerkUserId}`, {
    method: "PATCH",
    headers: clerkHeaders(),
    body: JSON.stringify({ password: newPassword, skip_password_checks: false }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const msg = (body as { errors?: Array<{ long_message?: string }> })?.errors?.[0]?.long_message ?? "Failed to update password";
    throw new ClerkApiError(msg, response.status);
  }
}

export async function signInWithEmailPassword(email: string, password: string): Promise<string> {
  const publishableKey = process.env.CLERK_PUBLISHABLE_KEY ?? "";
  const secretKey = process.env.CLERK_SECRET_KEY ?? "";

  if (!publishableKey || !secretKey) {
    throw new ClerkApiError("Clerk keys not configured", 500);
  }

  const fapiBase = publishableKey.startsWith("pk_live_")
    ? "https://clerk.yourdomain.com"
    : "https://clerk.dev";

  const signInRes = await fetch(`${CLERK_API_BASE}/sign_in_tokens`, {
    method: "POST",
    headers: clerkHeaders(),
    body: JSON.stringify({ user_id: await getUserIdByEmail(email) }),
  });

  if (!signInRes.ok) {
    throw new ClerkApiError("Invalid credentials", 401);
  }

  const { token } = (await signInRes.json()) as { token: string };
  return token;
}

async function getUserIdByEmail(email: string): Promise<string> {
  const user = await getClerkUserByEmail(email);
  if (!user) throw new ClerkApiError("User not found", 404);
  return user.id;
}

export async function verifyClerkPassword(clerkUserId: string, password: string): Promise<boolean> {
  const response = await fetch(`${CLERK_API_BASE}/users/${clerkUserId}/verify_password`, {
    method: "POST",
    headers: clerkHeaders(),
    body: JSON.stringify({ password }),
  });
  if (!response.ok) return false;
  const body = (await response.json()) as { verified: boolean };
  return body.verified === true;
}

export async function createPasswordResetToken(clerkUserId: string): Promise<string> {
  const response = await fetch(`${CLERK_API_BASE}/users/${clerkUserId}/reset_password`, {
    method: "POST",
    headers: clerkHeaders(),
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw new ClerkApiError("Failed to generate reset token", 500);
  }
  const body = (await response.json()) as { token?: string; created_session_id?: string };
  return body.token ?? body.created_session_id ?? "reset-token";
}

export class ClerkApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ClerkApiError";
  }
}
