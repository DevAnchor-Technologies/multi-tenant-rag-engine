import { Router, type IRouter } from "express";
import multer from "multer";
import { eq, and } from "drizzle-orm";
import { db, documentsTable } from "@workspace/db";
import { DeleteDocumentParams } from "@workspace/api-zod";
import { requireAuth } from "../middlewares/requireAuth";
import { resolveTenant } from "../lib/tenant";
import { ObjectStorageService } from "../lib/objectStorage";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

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

router.post(
  "/v1/documents",
  requireAuth,
  upload.single("file"),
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

    if (!req.file) {
      res.status(400).json({ error: "A file is required" });
      return;
    }

    const fileBuffer = req.file.buffer;
    const contentType = req.file.mimetype || "application/octet-stream";
    const sizeBytes = req.file.size;
    const originalName = req.file.originalname || "document";
    const name = (req.body as { name?: string }).name?.trim() || originalName;

    const ext = originalName.includes(".")
      ? originalName.split(".").pop()!.toLowerCase()
      : contentType.split("/")[1] ?? "bin";

    let objectPath: string;
    try {
      objectPath = await objectStorageService.uploadFileBuffer(fileBuffer, contentType);
    } catch (err) {
      req.log.error({ err }, "Failed to upload file to object storage");
      res.status(500).json({ error: "Failed to store file" });
      return;
    }

    const downloadUrl = `/api/storage/objects${objectPath.slice("/objects".length)}`;

    const [doc] = await db
      .insert(documentsTable)
      .values({
        companyId: tenant.companyId,
        name,
        fileType: ext,
        sizeBytes,
        uploadedBy: tenant.email,
        downloadUrl,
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
  },
);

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
