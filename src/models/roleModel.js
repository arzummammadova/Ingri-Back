import mongoose from "mongoose";

const roleSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 40,
      match: /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/,
    },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: "", maxlength: 280 },
    permissions: { type: [String], default: [] },
    system: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export default mongoose.models.Role || mongoose.model("Role", roleSchema);
