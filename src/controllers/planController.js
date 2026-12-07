import Plan from "../models/planModel.js";
import { publicPlan } from "../utils/rbac.js";

/** Public: active plans for the pricing page. */
export async function listPublicPlans(_req, res, next) {
  try {
    const plans = await Plan.find({ active: true }).sort({ sortOrder: 1, price: 1, createdAt: 1 }).lean();
    res.json({ items: plans.map(publicPlan) });
  } catch (error) {
    next(error);
  }
}
