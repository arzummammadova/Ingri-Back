import mongoose from "mongoose";

const planSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 40,
      match: /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/,
    },
    description: { type: String, default: "", maxlength: 500 },
    price: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, uppercase: true, trim: true, default: "AZN", match: /^[A-Z]{3}$/ },
    billingPeriod: { type: String, enum: ["month", "year", "once"], default: "month" },
    features: { type: [String], default: [] },
    /** Numeric caps for the client. A missing key means unlimited. Not enforced by other routes. */
    limits: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    active: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    /** The seeded free plan. It cannot be deactivated or deleted. */
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

planSchema.index({ active: 1, sortOrder: 1 });

export default mongoose.models.Plan || mongoose.model("Plan", planSchema);
