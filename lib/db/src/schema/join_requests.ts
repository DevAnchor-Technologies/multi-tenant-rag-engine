import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { companiesTable } from "./companies";

export const joinRequestStatusEnum = ["pending", "approved", "declined"] as const;
export type JoinRequestStatus = (typeof joinRequestStatusEnum)[number];

export const joinRequestsTable = pgTable("join_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: uuid("company_id")
    .notNull()
    .references(() => companiesTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email").notNull(),
  clerkUserId: text("clerk_user_id"),
  status: text("status").$type<JoinRequestStatus>().notNull().default("pending"),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
});

export const insertJoinRequestSchema = createInsertSchema(joinRequestsTable).omit({ id: true, requestedAt: true });
export type InsertJoinRequest = z.infer<typeof insertJoinRequestSchema>;
export type JoinRequest = typeof joinRequestsTable.$inferSelect;
