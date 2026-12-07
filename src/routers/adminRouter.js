import { Router } from "express";
import {
  adminStats,
  assignUserPlan,
  getUser,
  listUsers,
  updateUserPermissions,
  updateUserRole,
} from "../controllers/adminController.js";
import { createPlan, deletePlan, listAdminPlans, updatePlan } from "../controllers/planController.js";
import { createRole, deleteRole, listPermissions, listRoles, updateRole } from "../controllers/roleController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requireAnyPermission, requirePermission } from "../middleware/requirePermission.js";
import { adminLimiter } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import {
  assignPlanSchema,
  createPlanSchema,
  createRoleSchema,
  updatePlanSchema,
  updateRoleSchema,
  updateUserPermissionsSchema,
  updateUserRoleSchema,
} from "../validation/adminValidation.js";

const router = Router();

router.use(adminLimiter, requireAuth);

router.get("/stats", requirePermission("stats.read"), adminStats);

router.get("/users", requirePermission("users.read"), listUsers);
router.get("/users/:id", requirePermission("users.read"), getUser);
router.patch("/users/:id/role", requirePermission("users.update"), validate(updateUserRoleSchema), updateUserRole);
router.put("/users/:id/permissions", requirePermission("users.update"), validate(updateUserPermissionsSchema), updateUserPermissions);
router.put("/users/:id/plan", requirePermission("users.update"), validate(assignPlanSchema), assignUserPlan);

router.get("/permissions", requireAnyPermission("users.read", "roles.manage"), listPermissions);
router.get("/roles", requireAnyPermission("users.read", "roles.manage"), listRoles);
router.post("/roles", requirePermission("roles.manage"), validate(createRoleSchema), createRole);
router.patch("/roles/:slug", requirePermission("roles.manage"), validate(updateRoleSchema), updateRole);
router.delete("/roles/:slug", requirePermission("roles.manage"), deleteRole);

router.get("/plans", requireAnyPermission("plans.manage", "users.read", "users.update"), listAdminPlans);
router.post("/plans", requirePermission("plans.manage"), validate(createPlanSchema), createPlan);
router.patch("/plans/:id", requirePermission("plans.manage"), validate(updatePlanSchema), updatePlan);
router.delete("/plans/:id", requirePermission("plans.manage"), deletePlan);

export default router;
