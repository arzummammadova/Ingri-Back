import { requirePermission } from "./requirePermission.js";

/** Kept for existing routes: "admin" now means "may open the admin panel" (RBAC permission admin.access). */
export const isAdmin = requirePermission("admin.access");
