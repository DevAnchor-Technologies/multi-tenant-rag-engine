export const APP_NAME = "DocuQuery";
export const APP_DESCRIPTION = "Enterprise Document Intelligence Platform";
export const APP_VERSION = "1.0.0";

export const ROLES = {
  OWNER: "owner",
  ADMIN: "admin",
  MEMBER: "member",
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

export const ROLE_PERMISSIONS = {
  canUploadDocuments: (role: Role) =>
    role === ROLES.OWNER || role === ROLES.ADMIN,
  canDeleteDocuments: (role: Role) =>
    role === ROLES.OWNER || role === ROLES.ADMIN,
  canManageMembers: (role: Role) =>
    role === ROLES.OWNER || role === ROLES.ADMIN,
  canQuery: (_role: Role) => true,
  canViewDocuments: (_role: Role) => true,
};
