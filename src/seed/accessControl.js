import Role from "../models/roleModel.js";
import Plan from "../models/planModel.js";
import User from "../models/authModel.js";
import { PERMISSIONS } from "../utils/permissions.js";
import { ensureUserIndexes, invalidateAccessCache } from "../utils/access.js";

const DEFAULT_PLANS = [
  {
    slug: "free",
    name: "Free",
    description: "Core lessons and daily practice.",
    price: 0,
    currency: "AZN",
    billingPeriod: "month",
    features: ["Core lessons", "Placement test", "Daily practice"],
    limits: { chatMessagesPerDay: 20 },
    active: true,
    sortOrder: 0,
    isDefault: true,
  },
];

async function upsertRole(slug, { set, insert }) {
  await Role.updateOne({ slug }, { $set: set, $setOnInsert: insert }, { upsert: true });
}

/** Idempotent roles, the free plan, and a backfill so existing accounts reference that plan. */
export async function ensureAccessControl() {
  await Promise.all([ensureUserIndexes(), Role.ensureIndexes(), Plan.ensureIndexes()]);
  await upsertRole("admin", {
    set: { permissions: [...PERMISSIONS], system: true },
    insert: { name: "Admin", description: "Full access to users, plans, roles, and stats." },
  });
  await upsertRole("user", {
    set: { system: true },
    insert: { name: "User", description: "Standard learner.", permissions: [] },
  });
  for (const plan of DEFAULT_PLANS) {
    const { slug, isDefault, ...rest } = plan;
    const update = { $setOnInsert: rest };
    if (slug === "free") update.$set = { isDefault: true };
    else if (isDefault !== undefined) update.$setOnInsert.isDefault = isDefault;
    await Plan.updateOne({ slug }, update, { upsert: true });
  }
  await Plan.updateMany({ slug: { $ne: "free" }, isDefault: true }, { $set: { isDefault: false } });
  const free = await Plan.findOne({ slug: "free" }).select("_id");
  if (free) {
    const result = await User.updateMany({ plan: null }, { $set: { plan: free._id } });
    if (result.modifiedCount) console.log(`[access] free plan assigned to ${result.modifiedCount} existing users`);
  }
  invalidateAccessCache();
}
