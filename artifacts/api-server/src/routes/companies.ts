import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import {
  db,
  companiesTable,
  companyMembersTable,
  joinRequestsTable,
} from "@workspace/db";
import {
  CreateCompanyBody,
  AddMemberBody,
  RemoveMemberParams,
  CreateJoinRequestBody,
  ReviewJoinRequestParams,
  ReviewJoinRequestBody,
} from "@workspace/api-zod";
import { requireAuth } from "../middlewares/requireAuth";
import { resolveTenant } from "../lib/tenant";
import { createClerkUser, getClerkUserByEmail, ClerkApiError } from "../lib/clerk";

const router: IRouter = Router();

type AuthReq = typeof import("express").request & { clerkUserId: string };

function getClerkUserId(req: Parameters<typeof requireAuth>[0]): string {
  return (req as unknown as { clerkUserId: string }).clerkUserId;
}

router.post("/v1/companies", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);

  const existingMember = await db
    .select()
    .from(companyMembersTable)
    .where(eq(companyMembersTable.clerkUserId, clerkUserId));

  if (existingMember.length > 0) {
    res.status(409).json({ error: "Already a member of a company" });
    return;
  }

  const parsed = CreateCompanyBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { name, slug, owner_email, owner_name } = parsed.data;

  const slugConflict = await db
    .select()
    .from(companiesTable)
    .where(eq(companiesTable.slug, slug));
  if (slugConflict.length > 0) {
    res.status(409).json({ error: "Company slug already taken" });
    return;
  }

  const [company] = await db
    .insert(companiesTable)
    .values({ name, slug, isActive: true })
    .returning();

  await db.insert(companyMembersTable).values({
    companyId: company!.id,
    clerkUserId,
    email: owner_email,
    name: owner_name,
    role: "owner",
    isActive: true,
    mustChangePassword: false,
  });

  res.status(201).json({
    id: company!.id,
    name: company!.name,
    slug: company!.slug,
    is_active: company!.isActive,
    created_at: company!.createdAt,
  });
});

router.get("/v1/companies/me", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);
  const tenant = await resolveTenant(clerkUserId);

  if (!tenant) {
    res.status(403).json({ error: "Not a member of any company" });
    return;
  }

  const [company] = await db
    .select()
    .from(companiesTable)
    .where(eq(companiesTable.id, tenant.companyId));

  if (!company) {
    res.status(404).json({ error: "Company not found" });
    return;
  }

  res.json({
    id: company.id,
    name: company.name,
    slug: company.slug,
    is_active: company.isActive,
    created_at: company.createdAt,
  });
});

router.get("/v1/companies/me/members", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);
  const tenant = await resolveTenant(clerkUserId);

  if (!tenant) {
    res.status(403).json({ error: "Not a member of any company" });
    return;
  }

  const members = await db
    .select()
    .from(companyMembersTable)
    .where(eq(companyMembersTable.companyId, tenant.companyId));

  res.json(
    members.map((m) => ({
      id: m.id,
      company_id: m.companyId,
      clerk_user_id: m.clerkUserId,
      email: m.email,
      name: m.name,
      role: m.role,
      is_active: m.isActive,
      joined_at: m.joinedAt,
    })),
  );
});

router.post("/v1/companies/me/members", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);
  const tenant = await resolveTenant(clerkUserId);

  if (!tenant) {
    res.status(403).json({ error: "Not a member of any company" });
    return;
  }

  if (tenant.role !== "owner" && tenant.role !== "admin") {
    res.status(403).json({ error: "Insufficient permissions" });
    return;
  }

  const parsed = AddMemberBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { email, name, password, role } = parsed.data;

  if (!email || !name || !password) {
    res.status(400).json({ error: "email, name, and password are required" });
    return;
  }

  let clerkId: string | null = null;
  let mustChangePassword = false;

  try {
    const clerkUser = await createClerkUser({
      email,
      password,
      firstName: name,
    });
    clerkId = clerkUser.id;
    mustChangePassword = true;
  } catch (err) {
    if (err instanceof ClerkApiError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    throw err;
  }

  const [member] = await db
    .insert(companyMembersTable)
    .values({
      companyId: tenant.companyId,
      clerkUserId: clerkId,
      email,
      name,
      role: role ?? "member",
      isActive: true,
      mustChangePassword,
    })
    .returning();

  res.status(201).json({
    id: member!.id,
    company_id: member!.companyId,
    clerk_user_id: member!.clerkUserId,
    email: member!.email,
    name: member!.name,
    role: member!.role,
    is_active: member!.isActive,
    joined_at: member!.joinedAt,
  });
});

router.delete("/v1/companies/me/members/:memberId", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);
  const tenant = await resolveTenant(clerkUserId);

  if (!tenant) {
    res.status(403).json({ error: "Not a member of any company" });
    return;
  }

  if (tenant.role !== "owner" && tenant.role !== "admin") {
    res.status(403).json({ error: "Insufficient permissions" });
    return;
  }

  const params = RemoveMemberParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(companyMembersTable)
    .where(
      and(
        eq(companyMembersTable.id, params.data.memberId),
        eq(companyMembersTable.companyId, tenant.companyId),
      ),
    )
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Member not found" });
    return;
  }

  res.sendStatus(204);
});

router.post("/v1/companies/join-requests", async (req, res): Promise<void> => {
  const parsed = CreateJoinRequestBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { company_slug, name, email, password } = parsed.data;

  const [company] = await db
    .select()
    .from(companiesTable)
    .where(eq(companiesTable.slug, company_slug));

  if (!company) {
    res.status(404).json({ error: "Company not found" });
    return;
  }

  const existingMember = await db
    .select()
    .from(companyMembersTable)
    .where(eq(companyMembersTable.email, email));
  if (existingMember.length > 0) {
    res.status(409).json({ error: "Email already registered as a member" });
    return;
  }

  const existingRequest = await db
    .select()
    .from(joinRequestsTable)
    .where(
      and(
        eq(joinRequestsTable.companyId, company.id),
        eq(joinRequestsTable.email, email),
        eq(joinRequestsTable.status, "pending"),
      ),
    );
  if (existingRequest.length > 0) {
    res.status(409).json({ error: "Join request already pending" });
    return;
  }

  let clerkUserId: string | null = null;
  try {
    const existingClerkUser = await getClerkUserByEmail(email);
    if (existingClerkUser) {
      clerkUserId = existingClerkUser.id;
    } else {
      const clerkUser = await createClerkUser({ email, password, firstName: name });
      clerkUserId = clerkUser.id;
    }
  } catch (err) {
    if (err instanceof ClerkApiError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    throw err;
  }

  const [joinRequest] = await db
    .insert(joinRequestsTable)
    .values({
      companyId: company.id,
      name,
      email,
      clerkUserId,
      status: "pending",
    })
    .returning();

  res.status(201).json({
    id: joinRequest!.id,
    company_id: joinRequest!.companyId,
    name: joinRequest!.name,
    email: joinRequest!.email,
    status: joinRequest!.status,
    requested_at: joinRequest!.requestedAt,
    reviewed_at: joinRequest!.reviewedAt,
  });
});

router.get("/v1/companies/me/join-requests", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);
  const tenant = await resolveTenant(clerkUserId);

  if (!tenant) {
    res.status(403).json({ error: "Not a member of any company" });
    return;
  }

  if (tenant.role !== "owner" && tenant.role !== "admin") {
    res.status(403).json({ error: "Insufficient permissions" });
    return;
  }

  const requests = await db
    .select()
    .from(joinRequestsTable)
    .where(eq(joinRequestsTable.companyId, tenant.companyId));

  res.json(
    requests.map((r) => ({
      id: r.id,
      company_id: r.companyId,
      name: r.name,
      email: r.email,
      status: r.status,
      requested_at: r.requestedAt,
      reviewed_at: r.reviewedAt,
    })),
  );
});

router.post(
  "/v1/companies/me/join-requests/:requestId/review",
  requireAuth,
  async (req, res): Promise<void> => {
    const clerkUserId = getClerkUserId(req);
    const tenant = await resolveTenant(clerkUserId);

    if (!tenant) {
      res.status(403).json({ error: "Not a member of any company" });
      return;
    }

    if (tenant.role !== "owner" && tenant.role !== "admin") {
      res.status(403).json({ error: "Insufficient permissions" });
      return;
    }

    const params = ReviewJoinRequestParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    const body = ReviewJoinRequestBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: body.error.message });
      return;
    }

    const [joinRequest] = await db
      .select()
      .from(joinRequestsTable)
      .where(
        and(
          eq(joinRequestsTable.id, params.data.requestId),
          eq(joinRequestsTable.companyId, tenant.companyId),
        ),
      );

    if (!joinRequest) {
      res.status(404).json({ error: "Join request not found" });
      return;
    }

    const { action } = body.data;

    if (action === "approve") {
      await db.insert(companyMembersTable).values({
        companyId: tenant.companyId,
        clerkUserId: joinRequest.clerkUserId,
        email: joinRequest.email,
        name: joinRequest.name,
        role: "member",
        isActive: true,
        mustChangePassword: false,
      });
    }

    await db
      .update(joinRequestsTable)
      .set({
        status: action === "approve" ? "approved" : "declined",
        reviewedAt: new Date(),
      })
      .where(eq(joinRequestsTable.id, joinRequest.id));

    res.json({ detail: `Join request ${action}d` });
  },
);

export default router;
