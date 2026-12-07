import mongoose from "mongoose";

/** One-off markers keyed by `_id` (e.g. "bootstrap-admin"); the unique _id makes claims race-safe. */
const systemFlagSchema = new mongoose.Schema(
  { _id: { type: String }, user: { type: mongoose.Schema.Types.ObjectId, ref: "User" } },
  { timestamps: true },
);

export default mongoose.models.SystemFlag || mongoose.model("SystemFlag", systemFlagSchema);
