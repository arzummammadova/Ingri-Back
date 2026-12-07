/**
 * RBAC catalogue. Permissions are plain strings; roles live in the `roles` collection
 * (system roles below are upserted on start) and a user can additionally be granted or
 * denied single permissions (`user.permissions.grant / revoke`).
 */
export const PERMISSIONS = [
  "admin.access", // open the admin panel
  "stats.read",
  "users.read",
  "users.update", // change a user's role / plan
  "users.permissions", // grant or revoke single permissions
  "roles.manage",
  "plans.manage",
  "content.manage",
];

export const SYSTEM_ROLES = [
  { slug: "admin", name: "Admin", description: "Full access", permissions: [...PERMISSIONS], system: true },
  {
    slug: "moderator",
    name: "Moderator",
    description: "Can see users and manage content",
    permissions: ["admin.access", "stats.read", "users.read", "content.manage"],
    system: true,
  },
  { slug: "user", name: "User", description: "Regular learner", permissions: [], system: true },
];

export const ADMIN_ROLE = "admin";
export const DEFAULT_ROLE = "user";
