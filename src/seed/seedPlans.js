import Plan from "../models/planModel.js";
import { ensureRbacDefaults } from "../utils/rbac.js";

/** Example paid plan (inactive until an admin turns it on and sets the real price). */
const EXTRA_PLANS = [
  {
    slug: "pro",
    name: "Pro",
    description: "For learners who want more",
    price: 9.9,
    currency: "AZN",
    billingPeriod: "month",
    features: ["Everything in Free", "Unlimited Ingri chat", "Priority support"],
    active: false,
    sortOrder: 10,
    isDefault: false,
  },
];

/** Idempotent: system roles + default free plan + example plans; existing admin edits are kept. */
export async function seedPlansAndRoles() {
  await ensureRbacDefaults();
  for (const plan of EXTRA_PLANS) {
    await Plan.updateOne({ slug: plan.slug }, { $setOnInsert: plan }, { upsert: true });
  }
  console.log(`[seed] roles + plans ready (${await Plan.countDocuments()} plans)`);
}
