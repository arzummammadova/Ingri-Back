import Joi from "joi";
import { PERMISSIONS } from "../utils/permissions.js";

const slug = Joi.string()
  .trim()
  .lowercase()
  .pattern(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/)
  .min(2)
  .max(40);

const feature = Joi.string().trim().max(120);
const limits = Joi.object()
  .pattern(/^[a-z][A-Za-z0-9]{0,40}$/, Joi.number().min(0).max(1_000_000).allow(null))
  .max(20);

const permissionList = Joi.array().items(Joi.string().valid(...PERMISSIONS)).unique();

export const createPlanSchema = Joi.object({
  name: Joi.string().trim().min(1).max(80).required(),
  slug: slug.required(),
  description: Joi.string().trim().max(500).allow("").default(""),
  price: Joi.number().min(0).max(1_000_000).required(),
  currency: Joi.string().trim().uppercase().length(3).pattern(/^[A-Z]{3}$/).default("AZN"),
  billingPeriod: Joi.string().valid("month", "year", "once").default("month"),
  features: Joi.array().items(feature).max(30).default([]),
  limits: limits.default({}),
  active: Joi.boolean().default(true),
  sortOrder: Joi.number().integer().min(0).max(10_000).default(0),
});

export const updatePlanSchema = Joi.object({
  name: Joi.string().trim().min(1).max(80),
  slug,
  description: Joi.string().trim().max(500).allow(""),
  price: Joi.number().min(0).max(1_000_000),
  currency: Joi.string().trim().uppercase().length(3).pattern(/^[A-Z]{3}$/),
  billingPeriod: Joi.string().valid("month", "year", "once"),
  features: Joi.array().items(feature).max(30),
  limits,
  active: Joi.boolean(),
  sortOrder: Joi.number().integer().min(0).max(10_000),
}).min(1);

export const createRoleSchema = Joi.object({
  slug: slug.required(),
  name: Joi.string().trim().min(1).max(80).required(),
  description: Joi.string().trim().max(280).allow("").default(""),
  permissions: permissionList.default([]),
});

export const updateRoleSchema = Joi.object({
  name: Joi.string().trim().min(1).max(80),
  description: Joi.string().trim().max(280).allow(""),
  permissions: permissionList,
}).min(1);

export const updateUserRoleSchema = Joi.object({
  role: slug.required(),
});

export const updateUserPermissionsSchema = Joi.object({
  permissions: permissionList.required(),
});

export const assignPlanSchema = Joi.object({
  plan: Joi.string().trim().min(1).max(80).required(),
  expiresAt: Joi.date().iso().allow(null),
});
