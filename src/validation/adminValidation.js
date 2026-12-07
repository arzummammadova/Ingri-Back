import Joi from "joi";
import { PERMISSIONS } from "../config/permissions.js";
import { BILLING_PERIODS } from "../models/planModel.js";

export const objectIdSchema = Joi.string().hex().length(24);
const permission = Joi.string().valid(...PERMISSIONS);
const roleSlug = Joi.string().trim().lowercase().pattern(/^[a-z0-9-]{2,32}$/);

export const listUsersSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  q: Joi.string().trim().max(80).allow(""),
  role: roleSlug.allow(""),
  plan: Joi.string().trim().max(40).allow(""),
  sort: Joi.string().valid("created", "name", "email", "xp", "lastActive").default("created"),
  order: Joi.string().valid("asc", "desc").default("desc"),
});

export const userRoleSchema = Joi.object({ role: roleSlug.required() });

export const userPermissionsSchema = Joi.object({
  grant: Joi.array().items(permission).unique().max(PERMISSIONS.length).default([]),
  revoke: Joi.array().items(permission).unique().max(PERMISSIONS.length).default([]),
});

export const userPlanSchema = Joi.object({
  /** plan id or slug; null = back to the default plan */
  plan: Joi.alternatives(objectIdSchema, Joi.string().trim().lowercase().pattern(/^[a-z0-9-]{2,40}$/)).allow(null).required(),
  expiresAt: Joi.date().iso().greater("now").allow(null).default(null),
});

export const createRoleSchema = Joi.object({
  slug: roleSlug.required(),
  name: Joi.string().trim().min(1).max(60).required(),
  description: Joi.string().trim().max(200).allow("").default(""),
  permissions: Joi.array().items(permission).unique().default([]),
});

export const updateRoleSchema = Joi.object({
  name: Joi.string().trim().min(1).max(60),
  description: Joi.string().trim().max(200).allow(""),
  permissions: Joi.array().items(permission).unique(),
}).min(1);

const planFields = {
  name: Joi.string().trim().min(1).max(60),
  slug: Joi.string().trim().lowercase().pattern(/^[a-z0-9-]{2,40}$/),
  description: Joi.string().trim().max(300).allow(""),
  price: Joi.number().min(0).max(1000000).precision(2),
  currency: Joi.string().trim().uppercase().length(3),
  billingPeriod: Joi.string().valid(...BILLING_PERIODS),
  features: Joi.array().items(Joi.string().trim().min(1).max(120)).max(30),
  active: Joi.boolean(),
  sortOrder: Joi.number().integer().min(-1000).max(1000),
  isDefault: Joi.boolean(),
};

export const createPlanSchema = Joi.object({
  ...planFields,
  name: planFields.name.required(),
  slug: planFields.slug.required(),
  price: planFields.price.default(0),
  currency: planFields.currency.default("AZN"),
  billingPeriod: planFields.billingPeriod.default("month"),
  features: planFields.features.default([]),
  active: planFields.active.default(true),
  sortOrder: planFields.sortOrder.default(0),
  isDefault: planFields.isDefault.default(false),
  description: planFields.description.default(""),
});

export const updatePlanSchema = Joi.object(planFields).min(1);
