import { Router } from "express";
import {
  adminStats,
  createPlan,
  createRole,
  deletePlan,
  deleteRole,
  getUser,
  listPermissions,
  listPlansAdmin,
  listRoles,
  listUsers,
  setUserPermissions,
  setUserPlan,
  setUserRole,
  updatePlan,
  updateRole,
} from "../controllers/adminController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validate } from "../middleware/validate.js";
import {
  createPlanSchema,
  createRoleSchema,
  updatePlanSchema,
  updateRoleSchema,
  userPermissionsSchema,
  userPlanSchema,
  userRoleSchema,
} from "../validation/adminValidation.js";

const router = Router();
router.use(requireAuth, requirePermission("admin.access"));

router.get("/stats", requirePermission("stats.read"), adminStats);
router.get("/permissions", listPermissions);

router.get("/users", requirePermission("users.read"), listUsers);
router.get("/users/:id", requirePermission("users.read"), getUser);
router.patch("/users/:id/role", requirePermission("users.update"), validate(userRoleSchema), setUserRole);
router.patch("/users/:id/permissions", requirePermission("users.permissions"), validate(userPermissionsSchema), setUserPermissions);
router.patch("/users/:id/plan", requirePermission("users.update"), validate(userPlanSchema), setUserPlan);

router.get("/roles", requirePermission("roles.manage"), listRoles);
router.post("/roles", requirePermission("roles.manage"), validate(createRoleSchema), createRole);
router.patch("/roles/:id", requirePermission("roles.manage"), validate(updateRoleSchema), updateRole);
router.delete("/roles/:id", requirePermission("roles.manage"), deleteRole);

router.get("/plans", requirePermission("plans.manage"), listPlansAdmin);
router.post("/plans", requirePermission("plans.manage"), validate(createPlanSchema), createPlan);
router.patch("/plans/:id", requirePermission("plans.manage"), validate(updatePlanSchema), updatePlan);
router.delete("/plans/:id", requirePermission("plans.manage"), deletePlan);

export default router;
