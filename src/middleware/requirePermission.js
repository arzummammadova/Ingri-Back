import { hasPermission } from "../utils/rbac.js";

/** requirePermission("users.read") or requirePermission(["a", "b"]) – the user needs every listed permission. Use after requireAuth. */
export function requirePermission(...required) {
  const list = required.flat();
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ code: "UNAUTHENTICATED" });
    if (!list.every((perm) => hasPermission(req.user, perm))) return res.status(403).json({ code: "FORBIDDEN" });
    next();
  };
}

/** Any one of the listed permissions is enough. */
export function requireAnyPermission(...required) {
  const list = required.flat();
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ code: "UNAUTHENTICATED" });
    if (!list.some((perm) => hasPermission(req.user, perm))) return res.status(403).json({ code: "FORBIDDEN" });
    next();
  };
}
