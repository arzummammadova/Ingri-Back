import mongoose from "mongoose";

export const BILLING_PERIODS = ["free", "month", "year", "lifetime"];

const planSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9-]{2,40}$/ },
    description: { type: String, default: "", maxlength: 300 },
    price: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: "AZN", uppercase: true, trim: true, maxlength: 3 },
    billingPeriod: { type: String, enum: BILLING_PERIODS, default: "month" },
    features: { type: [{ type: String, trim: true, maxlength: 120 }], default: [] },
    active: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    /** The plan every user falls back to (no plan assigned or the assigned one expired). Exactly one. */
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export default mongoose.models.Plan || mongoose.model("Plan", planSchema);
