import Role from "../models/roleModel.js";
import User from "../models/authModel.js";
import { PERMISSIONS, sortPermissions } from "../utils/permissions.js";
import { invalidateAccessCache, isDuplicateKey } from "../utils/access.js";

function samePermissions(left, right) {
  const a = sortPermissions(left);
  const b = sortPermissions(right);
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

function presentRole(role, userCount = 0) {
  return {
    id: String(role._id),
    slug: role.slug,
    name: role.name,
    description: role.description || "",
    permissions: role.slug === "admin" ? [...PERMISSIONS] : sortPermissions(role.permissions || []),
    system: Boolean(role.system),
    userCount,
  };
}

export async function listPermissions(_req, res) {
  res.json({ permissions: [...PERMISSIONS] });
}

export async function listRoles(_req, res, next) {
  try {
    const roles = await Role.find().sort({ system: -1, slug: 1 }).lean();
    const counts = await User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]);
    const bySlug = new Map(counts.map((row) => [row._id, row.count]));
    res.json({ items: roles.map((role) => presentRole(role, bySlug.get(role.slug) || 0)) });
  } catch (error) {
    next(error);
  }
}

export async function createRole(req, res, next) {
  try {
    const role = await Role.create({
      slug: req.body.slug,
      name: req.body.name,
      description: req.body.description || "",
      permissions: sortPermissions(req.body.permissions || []),
      system: false,
    });
    invalidateAccessCache();
    res.status(201).json({ role: presentRole(role) });
  } catch (error) {
    if (isDuplicateKey(error)) return res.status(409).json({ code: "SLUG_TAKEN" });
    next(error);
  }
}

export async function updateRole(req, res, next) {
  try {
    const role = await Role.findOne({ slug: String(req.params.slug || "").toLowerCase() });
    if (!role) return res.status(404).json({ code: "NOT_FOUND" });
    if (role.slug === "admin" && req.body.permissions && !samePermissions(req.body.permissions, PERMISSIONS)) {
      return res.status(409).json({ code: "SYSTEM_ROLE" });
    }
    if (req.body.name !== undefined) role.name = req.body.name;
    if (req.body.description !== undefined) role.description = req.body.description;
    if (req.body.permissions && role.slug !== "admin") role.permissions = sortPermissions(req.body.permissions);
    await role.save();
    invalidateAccessCache();
    const userCount = await User.countDocuments({ role: role.slug });
    res.json({ role: presentRole(role, userCount) });
  } catch (error) {
    next(error);
  }
}

export async function deleteRole(req, res, next) {
  try {
    const role = await Role.findOne({ slug: String(req.params.slug || "").toLowerCase() });
    if (!role) return res.status(404).json({ code: "NOT_FOUND" });
    if (role.system) return res.status(409).json({ code: "SYSTEM_ROLE" });
    if (await User.exists({ role: role.slug })) return res.status(409).json({ code: "ROLE_IN_USE" });
    await role.deleteOne();
    invalidateAccessCache();
    res.json({ code: "ROLE_DELETED" });
  } catch (error) {
    next(error);
  }
}
