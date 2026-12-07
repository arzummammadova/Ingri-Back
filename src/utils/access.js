import mongoose from "mongoose";
import User from "../models/authModel.js";
import Role from "../models/roleModel.js";
import Plan from "../models/planModel.js";
import { PERMISSIONS, sortPermissions } from "./permissions.js";

const TTL_MS = 15_000;
let cache = { at: 0, roles: null, plans: null };
let indexesReady;

export function invalidateAccessCache() {
  cache = { at: 0, roles: null, plans: null };
}

export function ensureUserIndexes() {
  if (!indexesReady) {
    indexesReady = User.ensureIndexes().catch((error) => {
      indexesReady = null;
      throw error;
    });
  }
  return indexesReady;
}

function causes(error) {
  return [error, error?.cause].filter(Boolean);
}

export function isDuplicateKey(error) {
  return causes(error).some((err) => err.code === 11000 || err.code === 11001);
}

function isBootstrapConflict(error) {
  return causes(error).some((err) => {
    if (err.code !== 11000 && err.code !== 11001) return false;
    if (err.keyPattern?.bootstrapAdmin || err.keyValue?.bootstrapAdmin === true) return true;
    return /bootstrapAdmin/.test(String(err.message || ""));
  });
}

export async function accessMaps() {
  if (cache.roles && cache.plans && Date.now() - cache.at < TTL_MS) {
    return { roles: cache.roles, plans: cache.plans };
  }
  const [roles, plans] = await Promise.all([Role.find().lean(), Plan.find().lean()]);
  const next = {
    at: Date.now(),
    roles: new Map(roles.map((role) => [role.slug, role])),
    plans: new Map(plans.map((plan) => [String(plan._id), plan])),
  };
  cache = next;
  return { roles: next.roles, plans: next.plans };
}

export function plainLimits(limits) {
  if (!limits || typeof limits !== "object") return {};
  const source = limits instanceof Map ? Object.fromEntries(limits) : limits;
  const out = {};
  for (const [key, value] of Object.entries(source)) {
    if (key.startsWith("$")) continue;
    if (value === null || (typeof value === "number" && Number.isFinite(value))) out[key] = value;
  }
  return out;
}

export function publicPlan(plan) {
  if (!plan) return null;
  return {
    id: String(plan._id),
    name: plan.name,
    slug: plan.slug,
    description: plan.description || "",
    price: plan.price,
    currency: plan.currency,
    billingPeriod: plan.billingPeriod,
    features: plan.features || [],
    limits: plainLimits(plan.limits),
    active: plan.active !== false,
    sortOrder: plan.sortOrder ?? 0,
    isDefault: Boolean(plan.isDefault),
  };
}

export function describeAccess(user, maps) {
  const roleSlug = user?.role || "user";
  const roleDoc = maps?.roles?.get(roleSlug);
  const extras = sortPermissions(user?.extraPermissions || []);
  const permissions = roleSlug === "admin" ? [...PERMISSIONS] : sortPermissions([...(roleDoc?.permissions || []), ...extras]);
  const planId = user?.plan?._id || user?.plan;
  const planDoc = planId ? maps?.plans?.get(String(planId)) : null;
  const rawExpiry = user?.planExpiresAt ? new Date(user.planExpiresAt) : null;
  const planExpiresAt = rawExpiry && !Number.isNaN(rawExpiry.getTime()) ? rawExpiry.toISOString() : null;
  const planExpired = Boolean(planExpiresAt && Date.parse(planExpiresAt) <= Date.now());
  const roleName = roleDoc?.name || (roleSlug === "admin" ? "Admin" : roleSlug === "user" ? "User" : roleSlug);
  return { roleName, permissions, extraPermissions: extras, plan: publicPlan(planDoc), planExpiresAt, planExpired };
}

export async function effectivePermissions(user) {
  if (!user) return [];
  if (user.role === "admin") return [...PERMISSIONS];
  const maps = await accessMaps();
  return describeAccess(user, maps).permissions;
}

export async function attachAccess(user) {
  if (!user) return user;
  const maps = await accessMaps();
  user.$locals = user.$locals || {};
  user.$locals.access = describeAccess(user, maps);
  return user;
}

export function adminUser(user, maps) {
  const access = describeAccess(user, maps);
  return {
    id: String(user._id),
    name: user.name,
    username: user.username || "",
    email: user.email,
    authProvider: user.authProvider || "local",
    role: user.role || "user",
    roleName: access.roleName,
    permissions: access.permissions,
    extraPermissions: access.extraPermissions,
    plan: access.plan,
    planExpiresAt: access.planExpiresAt,
    planExpired: access.planExpired,
    isVerified: Boolean(user.isVerified),
    level: user.activeLevel || user.level || "A1",
    xp: user.xp || 0,
    locale: user.locale || "az",
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function defaultPlanId() {
  const existing = await Plan.findOne({ slug: "free" }).select("_id");
  if (existing) return existing._id;
  const { ensureAccessControl } = await import("../seed/accessControl.js");
  await ensureAccessControl();
  const created = await Plan.findOne({ slug: "free" }).select("_id");
  return created?._id || null;
}

export async function findPlan(key) {
  const value = String(key || "").trim();
  if (!value) return null;
  if (mongoose.isValidObjectId(value) && value.length === 24) {
    const byId = await Plan.findById(value);
    if (byId) return byId;
  }
  return Plan.findOne({ slug: value.toLowerCase() });
}

/** Email and Google sign-up share this path. The winning insert on an empty users collection becomes admin. */
export async function createRegisteredUser(fields) {
  await ensureUserIndexes();
  const plan = fields.plan ?? (await defaultPlanId());
  const payload = { ...fields, plan };
  delete payload.role;
  delete payload.bootstrapAdmin;
  const isFirst = (await User.countDocuments()) === 0;
  if (!isFirst) return User.create({ ...payload, role: "user" });
  try {
    const user = await User.create({ ...payload, role: "admin", bootstrapAdmin: true });
    console.log(`[access] first registered account is admin (${user.email})`);
    return user;
  } catch (error) {
    if (!isBootstrapConflict(error)) throw error;
    return User.create({ ...payload, role: "user" });
  }
}

/** Promote an existing account when a database has users but no admin. */
export async function promoteToAdmin({ email } = {}) {
  const normalized = email ? String(email).trim().toLowerCase() : "";
  if (normalized) {
    const user = await User.findOne({ email: normalized });
    if (!user) return { ok: false, code: "NOT_FOUND" };
    const already = user.role === "admin";
    if (!already) {
      user.role = "admin";
      await user.save();
    }
    return { ok: true, email: user.email, already };
  }
  const existing = await User.findOne({ role: "admin" }).select("email").sort({ createdAt: 1, _id: 1 });
  if (existing) return { ok: true, email: existing.email, already: true };
  const oldest = await User.findOne().sort({ createdAt: 1, _id: 1 });
  if (!oldest) return { ok: false, code: "NO_USERS" };
  oldest.role = "admin";
  await oldest.save();
  return { ok: true, email: oldest.email, already: false };
}
