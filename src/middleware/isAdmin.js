export { requireAnyPermission, requirePermission } from "./requirePermission.js";

/** Role slug is `admin`. Prefer requirePermission("…") on routes. */
export function isAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ code: "FORBIDDEN" });
  }
  next();
}
