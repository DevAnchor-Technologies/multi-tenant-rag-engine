import { eq } from "drizzle-orm";
import { db, companyMembersTable, type Role } from "@workspace/db";

export interface TenantInfo {
  memberId: string;
  companyId: string;
  role: Role;
  email: string;
  name: string;
  mustChangePassword: boolean;
}

export async function resolveTenant(clerkUserId: string): Promise<TenantInfo | null> {
  const [member] = await db
    .select()
    .from(companyMembersTable)
    .where(eq(companyMembersTable.clerkUserId, clerkUserId));

  if (!member || !member.isActive) return null;

  return {
    memberId: member.id,
    companyId: member.companyId,
    role: member.role,
    email: member.email,
    name: member.name,
    mustChangePassword: member.mustChangePassword,
  };
}
