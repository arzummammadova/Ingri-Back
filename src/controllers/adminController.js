import User from "../models/authModel.js";
import Podcast from "../models/podcastModel.js";
import Grammar from "../models/grammarModel.js";
import Listening from "../models/listeningModel.js";
import Word from "../models/wordModel.js";
import Plan from "../models/planModel.js";
import Role from "../models/roleModel.js";
import { ADMIN_ROLE, PERMISSIONS } from "../config/permissions.js";
import { HttpError } from "../utils/httpError.js";
import { publicUser } from "../utils/publicUser.js";
import { effectivePermissions, getDefaultPlan, getRole, listCachedRoles, publicPlan, reloadRbacCache, roleExists } from "../utils/rbac.js";
import { listUsersSchema, objectIdSchema } from "../validation/adminValidation.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function checkId(id) {
  if (objectIdSchema.validate(id).error) throw new HttpError(400, "VALIDATION");
}

/** Admin view of a user: the public profile plus RBAC/plan internals. */
function adminUser(user) {
  return {
    ...publicUser(user),
    permissionOverrides: { grant: user.permissions?.grant || [], revoke: user.permissions?.revoke || [] },
    assignedPlan: user.plan ? String(user.plan._id || user.plan) : null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/** The actor may only hand out permissions they hold themselves (admins hold all). */
function assertCanGrant(actor, permissions) {
  const own = new Set(effectivePermissions(actor));
  if (permissions.some((perm) => !own.has(perm))) throw new HttpError(403, "CANNOT_GRANT");
}

async function assertNotLastAdmin(user) {
  if (user.role !== ADMIN_ROLE) return;
  const admins = await User.countDocuments({ role: ADMIN_ROLE });
  if (admins <= 1) throw new HttpError(409, "LAST_ADMIN");
}

async function loadUser(id) {
  checkId(id);
  const user = await User.findById(id);
  if (!user) throw new HttpError(404, "NOT_FOUND");
  return user;
}

export async function adminStats(_req, res, next) {
  try {
    const [users, podcasts, grammar, listening, words, admins, plans] = await Promise.all([
      User.countDocuments(),
      Podcast.countDocuments(),
      Grammar.countDocuments(),
      Listening.countDocuments(),
      Word.countDocuments(),
      User.countDocuments({ role: ADMIN_ROLE }),
      Plan.countDocuments({ active: true }),
    ]);
    res.json({ users, podcasts, grammar, listening, words, admins, plans });
  } catch (error) {
    next(error);
  }
}

/** Permission catalogue + roles (for the admin UI). */
export async function listPermissions(_req, res) {
  res.json({ permissions: PERMISSIONS, roles: listCachedRoles().map(publicRole) });
}

function publicRole(role) {
  return {
    id: String(role._id),
    slug: role.slug,
    name: role.name,
    description: role.description || "",
    permissions: role.slug === ADMIN_ROLE ? [...PERMISSIONS] : role.permissions || [],
    system: Boolean(role.system),
  };
}

export async function listUsers(req, res, next) {
  try {
    const { error, value } = listUsersSchema.validate(req.query, { stripUnknown: true });
    if (error) throw new HttpError(400, "VALIDATION");
    const and = [];
    if (value.q) {
      const rx = new RegExp(escapeRegex(value.q), "i");
      and.push({ $or: [{ name: rx }, { username: rx }, { email: rx }] });
    }
    if (value.role) and.push({ role: value.role });
    if (value.plan) {
      const plan = await Plan.findOne(objectIdSchema.validate(value.plan).error ? { slug: value.plan } : { _id: value.plan }).lean();
      if (!plan) throw new HttpError(400, "UNKNOWN_PLAN");
      const now = new Date();
      if (plan.isDefault) {
        and.push({ $or: [{ plan: null }, { plan: plan._id }, { planExpiresAt: { $lt: now } }] });
      } else {
        and.push({ plan: plan._id }, { $or: [{ planExpiresAt: null }, { planExpiresAt: { $gte: now } }] });
      }
    }
    const filter = and.length ? { $and: and } : {};
    const field = { created: "createdAt", name: "name", email: "email", xp: "xp", lastActive: "lastActiveDate" }[value.sort];
    const dir = value.order === "asc" ? 1 : -1;
    const [items, total] = await Promise.all([
      User.find(filter).sort({ [field]: dir, _id: dir }).skip((value.page - 1) * value.limit).limit(value.limit),
      User.countDocuments(filter),
    ]);
    res.json({ items: items.map(adminUser), total, page: value.page, limit: value.limit, pages: Math.max(1, Math.ceil(total / value.limit)) });
  } catch (error) {
    next(error);
  }
}

export async function getUser(req, res, next) {
  try {
    res.json({ user: adminUser(await loadUser(req.params.id)) });
  } catch (error) {
    next(error);
  }
}

export async function setUserRole(req, res, next) {
  try {
    const user = await loadUser(req.params.id);
    const role = req.body.role;
    if (!roleExists(role)) throw new HttpError(400, "UNKNOWN_ROLE");
    if (user.role === role) return res.json({ user: adminUser(user) });
    // Only someone who holds every permission of the new role may hand it out (no self-escalation).
    assertCanGrant(req.user, role === ADMIN_ROLE ? PERMISSIONS : getRole(role)?.permissions || []);
    if (user.role === ADMIN_ROLE && !effectivePermissions(req.user).includes("roles.manage")) throw new HttpError(403, "FORBIDDEN");
    await assertNotLastAdmin(user);
    user.role = role;
    await user.save();
    res.json({ user: adminUser(user) });
  } catch (error) {
    next(error);
  }
}

export async function setUserPermissions(req, res, next) {
  try {
    const user = await loadUser(req.params.id);
    const { grant, revoke } = req.body;
    if (grant.some((perm) => revoke.includes(perm))) throw new HttpError(400, "VALIDATION");
    assertCanGrant(req.user, [...grant, ...revoke]);
    if (String(user._id) === String(req.user._id) && revoke.includes("users.permissions")) throw new HttpError(409, "SELF_LOCKOUT");
    user.permissions = { grant, revoke };
    await user.save();
    res.json({ user: adminUser(user) });
  } catch (error) {
    next(error);
  }
}

export async function setUserPlan(req, res, next) {
  try {
    const user = await loadUser(req.params.id);
    const { plan: ref, expiresAt } = req.body;
    if (ref === null) {
      user.plan = null;
      user.planExpiresAt = null;
      user.planAssignedAt = null;
    } else {
      const plan = await Plan.findOne(objectIdSchema.validate(ref).error ? { slug: ref } : { _id: ref });
      if (!plan) throw new HttpError(404, "UNKNOWN_PLAN");
      const isDefault = plan.isDefault || String(plan._id) === String(getDefaultPlan()?._id);
      user.plan = isDefault ? null : plan._id;
      user.planExpiresAt = isDefault ? null : expiresAt || null;
      user.planAssignedAt = isDefault ? null : new Date();
    }
    await user.save();
    res.json({ user: adminUser(user) });
  } catch (error) {
    next(error);
  }
}

/* ---------- roles ---------- */

export async function listRoles(_req, res, next) {
  try {
    const roles = await Role.find().sort({ system: -1, createdAt: 1 }).lean();
    const counts = await User.aggregate([{ $group: { _id: "$role", n: { $sum: 1 } } }]);
    const byRole = new Map(counts.map((row) => [row._id || "user", row.n]));
    res.json({ items: roles.map((role) => ({ ...publicRole(role), users: byRole.get(role.slug) || 0 })), permissions: PERMISSIONS });
  } catch (error) {
    next(error);
  }
}

export async function createRole(req, res, next) {
  try {
    if (await Role.exists({ slug: req.body.slug })) throw new HttpError(409, "SLUG_TAKEN");
    assertCanGrant(req.user, req.body.permissions);
    const role = await Role.create({ ...req.body, system: false });
    await reloadRbacCache();
    res.status(201).json({ role: publicRole(role) });
  } catch (error) {
    next(error);
  }
}

export async function updateRole(req, res, next) {
  try {
    checkId(req.params.id);
    const role = await Role.findById(req.params.id);
    if (!role) throw new HttpError(404, "NOT_FOUND");
    if (role.slug === ADMIN_ROLE && req.body.permissions) throw new HttpError(409, "ADMIN_ROLE_LOCKED");
    if (req.body.permissions) assertCanGrant(req.user, req.body.permissions);
    Object.assign(role, req.body);
    await role.save();
    await reloadRbacCache();
    res.json({ role: publicRole(role) });
  } catch (error) {
    next(error);
  }
}

export async function deleteRole(req, res, next) {
  try {
    checkId(req.params.id);
    const role = await Role.findById(req.params.id);
    if (!role) throw new HttpError(404, "NOT_FOUND");
    if (role.system) throw new HttpError(409, "SYSTEM_ROLE");
    if (await User.exists({ role: role.slug })) throw new HttpError(409, "ROLE_IN_USE");
    await role.deleteOne();
    await reloadRbacCache();
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
}

/* ---------- plans ---------- */

export async function listPlansAdmin(_req, res, next) {
  try {
    const plans = await Plan.find().sort({ sortOrder: 1, price: 1, createdAt: 1 }).lean();
    const now = new Date();
    const counts = await User.aggregate([
      { $match: { plan: { $ne: null }, $or: [{ planExpiresAt: null }, { planExpiresAt: { $gte: now } }] } },
      { $group: { _id: "$plan", n: { $sum: 1 } } },
    ]);
    const byPlan = new Map(counts.map((row) => [String(row._id), row.n]));
    const total = await User.estimatedDocumentCount();
    const paid = counts.reduce((sum, row) => sum + row.n, 0);
    res.json({
      items: plans.map((plan) => ({
        ...publicPlan(plan),
        users: plan.isDefault ? Math.max(0, total - paid) + (byPlan.get(String(plan._id)) || 0) : byPlan.get(String(plan._id)) || 0,
        createdAt: plan.createdAt,
        updatedAt: plan.updatedAt,
      })),
    });
  } catch (error) {
    next(error);
  }
}

async function makeOnlyDefault(plan) {
  await Plan.updateMany({ _id: { $ne: plan._id }, isDefault: true }, { $set: { isDefault: false } });
}

export async function createPlan(req, res, next) {
  try {
    if (await Plan.exists({ slug: req.body.slug })) throw new HttpError(409, "SLUG_TAKEN");
    const plan = await Plan.create({ ...req.body, active: req.body.isDefault ? true : req.body.active });
    if (plan.isDefault) await makeOnlyDefault(plan);
    await reloadRbacCache();
    res.status(201).json({ plan: publicPlan(plan) });
  } catch (error) {
    next(error);
  }
}

export async function updatePlan(req, res, next) {
  try {
    checkId(req.params.id);
    const plan = await Plan.findById(req.params.id);
    if (!plan) throw new HttpError(404, "NOT_FOUND");
    if (req.body.slug && req.body.slug !== plan.slug && (await Plan.exists({ slug: req.body.slug }))) throw new HttpError(409, "SLUG_TAKEN");
    // There must always be exactly one active default plan.
    if (plan.isDefault && (req.body.isDefault === false || req.body.active === false)) throw new HttpError(409, "DEFAULT_PLAN_REQUIRED");
    Object.assign(plan, req.body);
    if (plan.isDefault) plan.active = true;
    await plan.save();
    if (plan.isDefault) {
      await makeOnlyDefault(plan);
      // Users explicitly on the new default plan are just "default" users now.
      await User.updateMany({ plan: plan._id }, { $set: { plan: null, planExpiresAt: null, planAssignedAt: null } });
    }
    await reloadRbacCache();
    res.json({ plan: publicPlan(plan) });
  } catch (error) {
    next(error);
  }
}

export async function deletePlan(req, res, next) {
  try {
    checkId(req.params.id);
    const plan = await Plan.findById(req.params.id);
    if (!plan) throw new HttpError(404, "NOT_FOUND");
    if (plan.isDefault) throw new HttpError(409, "DEFAULT_PLAN_REQUIRED");
    if (await User.exists({ plan: plan._id })) throw new HttpError(409, "PLAN_IN_USE");
    await plan.deleteOne();
    await reloadRbacCache();
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
}
