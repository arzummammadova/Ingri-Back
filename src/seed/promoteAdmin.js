/**
 * CLI: make an existing user admin (for databases that already had users before RBAC).
 *   npm run make-admin -- you@example.com      promote this email (or username)
 *   npm run make-admin                         promote the oldest user, only if there is no admin yet
 */
import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();
if (!process.env.JWT_SECRET) process.env.JWT_SECRET = "script-only";
const { default: connectDB } = await import("../db/connectDB.js");
const { default: User } = await import("../models/authModel.js");
const { default: SystemFlag } = await import("../models/systemFlagModel.js");
const { ensureRbacDefaults } = await import("../utils/rbac.js");

const who = (process.argv[2] || "").trim().toLowerCase();
try {
  await connectDB();
  if (process.env.USING_MEMORY_DB === "1") throw new Error("MONGO_URI not reachable (fell back to in-memory DB); nothing changed.");
  await ensureRbacDefaults();
  let user;
  if (who) {
    user = await User.findOne({ $or: [{ email: who }, { username: who }] });
    if (!user) throw new Error(`No user with email/username "${who}".`);
  } else {
    if (await User.exists({ role: "admin" })) throw new Error("An admin already exists. Pass an email to promote someone else.");
    user = await User.findOne().sort({ createdAt: 1, _id: 1 });
    if (!user) throw new Error("No users yet. The first account that registers becomes admin automatically.");
  }
  await User.updateOne({ _id: user._id }, { $set: { role: "admin" } });
  await SystemFlag.updateOne({ _id: "bootstrap-admin" }, { $setOnInsert: { user: user._id } }, { upsert: true });
  console.log(`[admin] ${user.email} (${user.username || user.name}) is now admin in ${mongoose.connection.name}`);
} catch (error) {
  console.error("[admin] failed:", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
