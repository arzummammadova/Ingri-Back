/** Permission catalog. Effective access is the role's list plus a user's extra grants.
 *  The `admin` role always has every permission.
 *  `content.manage` is reserved for future content-admin routes.
 */
export const PERMISSIONS = Object.freeze([
  "users.read",
  "users.update",
  "plans.manage",
  "content.manage",
  "roles.manage",
  "stats.read",
]);

const ORDER = new Map(PERMISSIONS.map((name, index) => [name, index]));

/** Drops unknown names and returns catalog order. */
export function sortPermissions(list) {
  const seen = new Set();
  for (const item of list || []) {
    if (ORDER.has(item)) seen.add(item);
  }
  return [...seen].sort((a, b) => ORDER.get(a) - ORDER.get(b));
}
