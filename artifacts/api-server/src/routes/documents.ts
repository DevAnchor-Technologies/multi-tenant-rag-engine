import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, documentsTable } from "@workspace/db";
import {
  UploadDocumentBody,
  DeleteDocumentParams,
} from "@workspace/api-zod";
import { requireAuth } from "../middlewares/requireAuth";
import { resolveTenant } from "../lib/tenant";

const router: IRouter = Router();

function getClerkUserId(req: Parameters<typeof requireAuth>[0]): string {
  return (req as unknown as { clerkUserId: string }).clerkUserId;
}

router.get("/v1/documents", requireAuth, async (req, res): Promise<void> => {
  const clerkUserId = getClerkUserId(req);
  const tenant = await resolveTenant(clerkUserId);

  if (!tenant) {
    res.status(403).json({ error: "Not a member of any company" });
    return;
  }

  const docs = await db
    .select()
    .from(documentsTable)
    .where(eq(documentsTable.companyId, tenant.companyId));

  res.json(
    docs.map((d) => ({
      id: d.id,
      name: d.name,
      file_type: d.fileType,
      size_bytes: d.sizeBytes,
      uploaded_by: d.uploadedBy,
      download_url: d.downloadUrl,
      created_at: d.createdAt,
    })),
  );
});

router.post("/v1/documents", requireAuth, async (req, res): Promise<void> => {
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

  const parsed = UploadDocumentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { name, file_type, size_bytes, download_url } = parsed.data;

  const [doc] = await db
    .insert(documentsTable)
    .values({
      companyId: tenant.companyId,
      name,
      fileType: file_type,
      sizeBytes: size_bytes,
      uploadedBy: tenant.email,
      downloadUrl: download_url ?? null,
    })
    .returning();

  res.status(201).json({
    id: doc!.id,
    name: doc!.name,
    file_type: doc!.fileType,
    size_bytes: doc!.sizeBytes,
    uploaded_by: doc!.uploadedBy,
    download_url: doc!.downloadUrl,
    created_at: doc!.createdAt,
  });
});

router.delete("/v1/documents/:documentId", requireAuth, async (req, res): Promise<void> => {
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

  const params = DeleteDocumentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(documentsTable)
    .where(
      and(
        eq(documentsTable.id, params.data.documentId),
        eq(documentsTable.companyId, tenant.companyId),
      ),
    )
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
