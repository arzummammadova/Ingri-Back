import mongoose from "mongoose";
import { PERMISSIONS } from "../config/permissions.js";

const roleSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9-]{2,32}$/ },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, default: "", maxlength: 200 },
    permissions: { type: [{ type: String, enum: PERMISSIONS }], default: [] },
    /** System roles (admin, moderator, user) can't be deleted; admin always has every permission. */
    system: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export default mongoose.models.Role || mongoose.model("Role", roleSchema);
