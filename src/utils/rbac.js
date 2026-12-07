import mongoose from "mongoose";
import Role from "../models/roleModel.js";
import Plan from "../models/planModel.js";
import SystemFlag from "../models/systemFlagModel.js";
import { ADMIN_ROLE, DEFAULT_ROLE, PERMISSIONS, SYSTEM_ROLES } from "../config/permissions.js";

/**
 * Roles and plans are tiny, read on every /me, so they are cached in memory and
 * reloaded after every admin change (and every minute, in case another instance changed them).
 */
const cache = { roles: new Map(), plans: new Map(), defaultPlan: null, loadedAt: 0 };
const REFRESH_MS = 60 * 1000;

export const DEFAULT_PLAN = {
  slug: "free",
  name: "Free",
  description: "Everything you need to start learning",
  price: 0,
  currency: "AZN",
  billingPeriod: "free",
  features: ["All levels A1–C2", "Podcasts, grammar, listening, speaking", "Flashcards and notes"],
  active: true,
  sortOrder: 0,
  isDefault: true,
};

export async function reloadRbacCache() {
  const [roles, plans] = await Promise.all([Role.find().lean(), Plan.find().lean()]);
  cache.roles = new Map(roles.map((role) => [role.slug, role]));
  cache.plans = new Map(plans.map((plan) => [String(plan._id), plan]));
  cache.defaultPlan = plans.find((plan) => plan.isDefault) || null;
  cache.loadedAt = Date.now();
}

function refreshInBackground() {
  if (Date.now() - cache.loadedAt < REFRESH_MS || mongoose.connection.readyState !== 1) return;
  cache.loadedAt = Date.now();
  reloadRbacCache().catch((error) => console.warn("[rbac] cache refresh failed:", error.message));
}

/** Upserts system roles and the default free plan without touching admin edits. */
export async function ensureRbacDefaults() {
  for (const role of SYSTEM_ROLES) {
    const { permissions, ...rest } = role;
    await Role.updateOne({ slug: role.slug }, { $setOnInsert: { ...rest, permissions } }, { upsert: true });
  }
  // The admin role always carries every permission (new permissions included).
  await Role.updateOne({ slug: ADMIN_ROLE }, { $set: { permissions: [...PERMISSIONS], system: true } });
  if (!(await Plan.exists({ isDefault: true }))) {
    await Plan.updateOne({ slug: DEFAULT_PLAN.slug }, { $set: { isDefault: true }, $setOnInsert: (({ isDefault, ...rest }) => rest)(DEFAULT_PLAN) }, { upsert: true });
  }
  await reloadRbacCache();
}

export function getRole(slug) {
  refreshInBackground();
  return cache.roles.get(slug) || null;
}

export function listCachedRoles() {
  return [...cache.roles.values()];
}

export function roleExists(slug) {
  return cache.roles.has(slug);
}

/** role permissions + granted − revoked. Admins always get everything. */
export function effectivePermissions(user) {
  if (!user) return [];
  const slug = user.role || DEFAULT_ROLE;
  if (slug === ADMIN_ROLE) return [...PERMISSIONS];
  const base = getRole(slug)?.permissions || [];
  const grant = user.permissions?.grant || [];
  const revoke = new Set(user.permissions?.revoke || []);
  return [...new Set([...base, ...grant])].filter((perm) => !revoke.has(perm) && PERMISSIONS.includes(perm));
}

export function hasPermission(user, permission) {
  return effectivePermissions(user).includes(permission);
}

export function getDefaultPlan() {
  refreshInBackground();
  return cache.defaultPlan;
}

export function getCachedPlan(id) {
  return id ? cache.plans.get(String(id?._id || id)) || null : null;
}

export function publicPlan(plan) {
  if (!plan) return null;
  return {
    id: String(plan._id),
    name: plan.name,
    slug: plan.slug,
    description: plan.description || "",
    price: plan.price || 0,
    currency: plan.currency || "AZN",
    billingPeriod: plan.billingPeriod,
    features: plan.features || [],
    active: Boolean(plan.active),
    sortOrder: plan.sortOrder || 0,
    isDefault: Boolean(plan.isDefault),
  };
}

/** The plan a user is on right now: the assigned one while it is valid, otherwise the default plan. */
export function currentPlan(user) {
  const assigned = getCachedPlan(user?.plan);
  const expired = user?.planExpiresAt && new Date(user.planExpiresAt).getTime() < Date.now();
  const plan = assigned && !expired ? assigned : getDefaultPlan();
  if (!plan) return null;
  return {
    ...publicPlan(plan),
    expiresAt: plan === assigned && user.planExpiresAt ? new Date(user.planExpiresAt).toISOString() : null,
    assignedAt: plan === assigned && user.planAssignedAt ? new Date(user.planAssignedAt).toISOString() : null,
  };
}

/**
 * Makes the very first account on an installation an admin.
 * Race-safe: only the oldest user can claim, and the claim is a unique `_id` insert,
 * so two simultaneous first sign-ups (email + Google) can never both become admin.
 */
export async function promoteIfFirstUser(user) {
  try {
    const User = mongoose.model("User");
    if (await User.exists({ role: ADMIN_ROLE, _id: { $ne: user._id } })) return user;
    const first = await User.findOne().sort({ createdAt: 1, _id: 1 }).select("_id").lean();
    if (!first || String(first._id) !== String(user._id)) return user;
    await SystemFlag.create({ _id: "bootstrap-admin", user: user._id });
    await User.updateOne({ _id: user._id }, { $set: { role: ADMIN_ROLE } });
    user.role = ADMIN_ROLE;
    console.log(`[rbac] first user ${user.email} is now admin`);
  } catch (error) {
    if (error?.code !== 11000) console.warn("[rbac] first-user promotion failed:", error.message);
  }
  return user;
}
