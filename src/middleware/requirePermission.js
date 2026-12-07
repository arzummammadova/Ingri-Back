import { effectivePermissions } from "../utils/access.js";

async function permissionsOf(req) {
  if (!req.user) return null;
  const cached = req.user.$locals?.access?.permissions;
  if (Array.isArray(cached)) return cached;
  return effectivePermissions(req.user);
}

function gate(check) {
  return async (req, res, next) => {
    try {
      const permissions = await permissionsOf(req);
      if (!permissions) return res.status(401).json({ code: "UNAUTHENTICATED" });
      if (!check(permissions)) return res.status(403).json({ code: "FORBIDDEN" });
      next();
    } catch (error) {
      next(error);
    }
  };
}

/** Every named permission is required. */
export function requirePermission(...required) {
  const needed = required.flat();
  return gate((permissions) => needed.every((item) => permissions.includes(item)));
}

/** At least one named permission is required. */
export function requireAnyPermission(...required) {
  const needed = required.flat();
  return gate((permissions) => needed.some((item) => permissions.includes(item)));
}
