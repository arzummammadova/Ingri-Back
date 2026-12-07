import mongoose from "mongoose";
import User from "../models/authModel.js";
import Role from "../models/roleModel.js";
import Podcast from "../models/podcastModel.js";
import Grammar from "../models/grammarModel.js";
import Listening from "../models/listeningModel.js";
import Word from "../models/wordModel.js";
import { escapeRegex, MAX_LIMIT } from "../utils/listQuery.js";
import { sortPermissions } from "../utils/permissions.js";
import { accessMaps, adminUser, findPlan } from "../utils/access.js";

const ROLE_SLUG = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

export async function adminStats(_req, res, next) {
  try {
    const [users, podcasts, grammar, listening, words] = await Promise.all([
      User.countDocuments(),
      Podcast.countDocuments(),
      Grammar.countDocuments(),
      Listening.countDocuments(),
      Word.countDocuments(),
    ]);
    res.json({ users, podcasts, grammar, listening, words });
  } catch (error) {
    next(error);
  }
}

async function loadUser(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return User.findById(id);
}

async function respondUser(res, user) {
  const maps = await accessMaps();
  res.json({ user: adminUser(typeof user.toObject === "function" ? user.toObject() : user, maps) });
}

export async function listUsers(req, res, next) {
  try {
    const limit = Math.min(MAX_LIMIT, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const filter = {};
    const q = String(req.query.q || "").trim().slice(0, 60);
    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      filter.$or = [{ name: rx }, { username: rx }, { email: rx }];
    }
    const role = String(req.query.role || "").trim().toLowerCase();
    if (role && role !== "all") {
      if (!ROLE_SLUG.test(role)) {
        return res.status(400).json({ code: "VALIDATION", details: [{ path: "role", type: "string.pattern.base" }] });
      }
      filter.role = role;
    }
    const planKey = String(req.query.plan || "").trim();
    if (planKey && planKey !== "all") {
      const plan = await findPlan(planKey);
      if (!plan) return res.json({ items: [], total: 0, page, pages: 1, limit });
      filter.plan = plan._id;
    }
    const sort = String(req.query.sort || "newest");
    if (sort !== "newest" && sort !== "oldest") {
      return res.status(400).json({ code: "VALIDATION", details: [{ path: "sort", type: "any.only" }] });
    }
    const [rows, total] = await Promise.all([
      User.find(filter)
        .sort(sort === "oldest" ? { createdAt: 1, _id: 1 } : { createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);
    const maps = await accessMaps();
    res.json({
      items: rows.map((user) => adminUser(user, maps)),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      limit,
    });
  } catch (error) {
    next(error);
  }
}

export async function getUser(req, res, next) {
  try {
    const user = await loadUser(req.params.id);
    if (!user) return res.status(404).json({ code: "NOT_FOUND" });
    await respondUser(res, user);
  } catch (error) {
    next(error);
  }
}

export async function updateUserRole(req, res, next) {
  try {
    const user = await loadUser(req.params.id);
    if (!user) return res.status(404).json({ code: "NOT_FOUND" });
    const role = await Role.findOne({ slug: req.body.role });
    if (!role) return res.status(400).json({ code: "UNKNOWN_ROLE" });
    if (user.role === "admin" && role.slug !== "admin") {
      const others = await User.countDocuments({ role: "admin", _id: { $ne: user._id } });
      if (!others) return res.status(409).json({ code: "LAST_ADMIN" });
    }
    user.role = role.slug;
    await user.save();
    await respondUser(res, user);
  } catch (error) {
    next(error);
  }
}

export async function updateUserPermissions(req, res, next) {
  try {
    const user = await loadUser(req.params.id);
    if (!user) return res.status(404).json({ code: "NOT_FOUND" });
    user.extraPermissions = sortPermissions(req.body.permissions);
    await user.save();
    await respondUser(res, user);
  } catch (error) {
    next(error);
  }
}

export async function assignUserPlan(req, res, next) {
  try {
    const user = await loadUser(req.params.id);
    if (!user) return res.status(404).json({ code: "NOT_FOUND" });
    const plan = await findPlan(req.body.plan);
    if (!plan) return res.status(400).json({ code: "UNKNOWN_PLAN" });
    user.plan = plan._id;
    user.planExpiresAt = req.body.expiresAt ? new Date(req.body.expiresAt) : null;
    await user.save();
    await respondUser(res, user);
  } catch (error) {
    next(error);
  }
}
