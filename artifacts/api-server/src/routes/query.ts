import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, chatSessionsTable, chatMessagesTable } from "@workspace/db";
import { QueryDocumentsBody, GetChatSessionParams } from "@workspace/api-zod";
import { requireAuth } from "../middlewares/requireAuth";
import { resolveTenant } from "../lib/tenant";

const router: IRouter = Router();

function getClerkUserId(req: Parameters<typeof requireAuth>[0]): string {
  return (req as unknown as { clerkUserId: string }).clerkUserId;
}

router.post("/v1/query", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);
  const tenant = await resolveTenant(clerkUserId);

  if (!tenant) {
    res.status(403).json({ error: "Not a member of any company" });
    return;
  }

  const parsed = QueryDocumentsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { query, session_id } = parsed.data;

  let sessionId = session_id ?? null;

  if (sessionId) {
    const [existing] = await db
      .select()
      .from(chatSessionsTable)
      .where(
        and(
          eq(chatSessionsTable.id, sessionId),
          eq(chatSessionsTable.companyId, tenant.companyId),
          eq(chatSessionsTable.memberId, tenant.memberId),
        ),
      );
    if (!existing) {
      sessionId = null;
    }
  }

  if (!sessionId) {
    const title = query.length > 60 ? query.slice(0, 60) + "…" : query;
    const [session] = await db
      .insert(chatSessionsTable)
      .values({
        companyId: tenant.companyId,
        memberId: tenant.memberId,
        title,
        messageCount: 0,
      })
      .returning();
    sessionId = session!.id;
  }

  await db.insert(chatMessagesTable).values({
    sessionId,
    role: "user",
    content: query,
    sources: null,
  });

  const stubAnswer = `This is a placeholder answer for: "${query}". RAG integration is coming soon.`;

  await db.insert(chatMessagesTable).values({
    sessionId,
    role: "assistant",
    content: stubAnswer,
    sources: [],
  });

  const messageCount = await db
    .select()
    .from(chatMessagesTable)
    .where(eq(chatMessagesTable.sessionId, sessionId));

  await db
    .update(chatSessionsTable)
    .set({ messageCount: messageCount.length })
    .where(eq(chatSessionsTable.id, sessionId));

  res.json({
    session_id: sessionId,
    answer: stubAnswer,
    sources: [],
  });
});

router.get("/v1/query/history", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);
  const tenant = await resolveTenant(clerkUserId);

  if (!tenant) {
    res.status(403).json({ error: "Not a member of any company" });
    return;
  }

  const sessions = await db
    .select()
    .from(chatSessionsTable)
    .where(
      and(
        eq(chatSessionsTable.companyId, tenant.companyId),
        eq(chatSessionsTable.memberId, tenant.memberId),
      ),
    );

  res.json(
    sessions.map((s) => ({
      id: s.id,
      title: s.title,
      created_at: s.createdAt,
      message_count: s.messageCount,
    })),
  );
});

router.get("/v1/query/history/:sessionId", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);
  const tenant = await resolveTenant(clerkUserId);

  if (!tenant) {
    res.status(403).json({ error: "Not a member of any company" });
    return;
  }

  const params = GetChatSessionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [session] = await db
    .select()
    .from(chatSessionsTable)
    .where(
      and(
        eq(chatSessionsTable.id, params.data.sessionId),
        eq(chatSessionsTable.companyId, tenant.companyId),
        eq(chatSessionsTable.memberId, tenant.memberId),
      ),
    );

  if (!session) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  const messages = await db
    .select()
    .from(chatMessagesTable)
    .where(eq(chatMessagesTable.sessionId, session.id));

  res.json({
    id: session.id,
    title: session.title,
    created_at: session.createdAt,
    messages: messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      sources: m.sources ?? [],
      created_at: m.createdAt,
    })),
  });
});

export default router;
