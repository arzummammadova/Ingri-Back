/** Promote an admin without a UI.
 *  node src/seed/promoteAdmin.js [email]
 *  With an email, that account becomes admin.
 *  Without one, the oldest account is promoted when the database has no admin.
 */
import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();
if (!process.env.JWT_SECRET) process.env.JWT_SECRET = "promote-only";

const email = process.argv[2];
const { default: connectDB } = await import("../db/connectDB.js");
const { ensureAccessControl } = await import("./accessControl.js");
const { promoteToAdmin } = await import("../utils/access.js");

try {
  await connectDB();
  if (process.env.USING_MEMORY_DB === "1") {
    throw new Error("MONGO_URI is not reachable, so nothing was changed. Set MONGO_URI and run this again.");
  }
  await ensureAccessControl();
  const result = await promoteToAdmin({ email });
  if (!result.ok && result.code === "NOT_FOUND") {
    console.error(`No user with email ${String(email).trim().toLowerCase()}.`);
    process.exitCode = 1;
  } else if (!result.ok && result.code === "NO_USERS") {
    console.log("No users yet. The first account to register becomes admin.");
  } else if (result.already && !email) {
    console.log(`An admin already exists (${result.email}). Pass an email to promote someone else.`);
  } else if (result.already) {
    console.log(`${result.email} is already an admin.`);
  } else {
    console.log(`Promoted ${result.email} to admin.`);
  }
} catch (error) {
  console.error("[promote-admin]", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
