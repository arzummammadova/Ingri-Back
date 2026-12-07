import mongoose from "mongoose";
import Plan from "../models/planModel.js";
import User from "../models/authModel.js";
import { invalidateAccessCache, isDuplicateKey, publicPlan } from "../utils/access.js";

function money(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function cleanFeatures(features) {
  return (features || []).map((item) => String(item).trim()).filter(Boolean);
}

function present(plan) {
  return publicPlan(typeof plan.toObject === "function" ? plan.toObject() : plan);
}

export async function listPublicPlans(_req, res, next) {
  try {
    const plans = await Plan.find({ active: true }).sort({ sortOrder: 1, price: 1, name: 1 }).lean();
    res.json({ items: plans.map(present) });
  } catch (error) {
    next(error);
  }
}

export async function listAdminPlans(_req, res, next) {
  try {
    const plans = await Plan.find().sort({ sortOrder: 1, price: 1, name: 1 }).lean();
    res.json({ items: plans.map(present) });
  } catch (error) {
    next(error);
  }
}

export async function createPlan(req, res, next) {
  try {
    const plan = await Plan.create({
      name: req.body.name,
      slug: req.body.slug,
      description: req.body.description || "",
      price: money(req.body.price),
      currency: req.body.currency,
      billingPeriod: req.body.billingPeriod,
      features: cleanFeatures(req.body.features),
      limits: req.body.limits || {},
      active: req.body.active !== false,
      sortOrder: req.body.sortOrder ?? 0,
      isDefault: false,
    });
    invalidateAccessCache();
    res.status(201).json({ plan: present(plan) });
  } catch (error) {
    if (isDuplicateKey(error)) return res.status(409).json({ code: "SLUG_TAKEN" });
    next(error);
  }
}

export async function updatePlan(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ code: "NOT_FOUND" });
    const plan = await Plan.findById(req.params.id);
    if (!plan) return res.status(404).json({ code: "NOT_FOUND" });
    if (plan.isDefault && req.body.slug && req.body.slug !== plan.slug) {
      return res.status(409).json({ code: "DEFAULT_PLAN" });
    }
    if (plan.isDefault && req.body.active === false) {
      return res.status(409).json({ code: "DEFAULT_PLAN" });
    }
    const fields = ["name", "slug", "description", "currency", "billingPeriod", "active", "sortOrder"];
    for (const field of fields) {
      if (req.body[field] !== undefined) plan[field] = req.body[field];
    }
    if (req.body.price !== undefined) plan.price = money(req.body.price);
    if (req.body.features !== undefined) plan.features = cleanFeatures(req.body.features);
    if (req.body.limits !== undefined) {
      plan.limits = req.body.limits;
      plan.markModified("limits");
    }
    await plan.save();
    invalidateAccessCache();
    res.json({ plan: present(plan) });
  } catch (error) {
    if (isDuplicateKey(error)) return res.status(409).json({ code: "SLUG_TAKEN" });
    next(error);
  }
}

export async function deletePlan(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ code: "NOT_FOUND" });
    const plan = await Plan.findById(req.params.id);
    if (!plan) return res.status(404).json({ code: "NOT_FOUND" });
    if (plan.isDefault) return res.status(409).json({ code: "DEFAULT_PLAN" });
    if (await User.exists({ plan: plan._id })) return res.status(409).json({ code: "PLAN_IN_USE" });
    await plan.deleteOne();
    invalidateAccessCache();
    res.json({ code: "PLAN_DELETED" });
  } catch (error) {
    next(error);
  }
}
