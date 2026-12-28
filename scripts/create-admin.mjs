// Creates the first Super Admin and prints a one-time link for choosing a password.
//   npm run create-admin -- you@company.com
import { admin, ok, stop } from "./client.mjs";

const email = process.argv[2]?.trim().toLowerCase();
if (!email?.includes("@")) stop("Add your email:  npm run create-admin -- you@company.com");

const existing = await ok(admin.from("user_roles").select("profile_id").eq("role_key", "super_admin"), "Could not read the database");
if (existing.length) stop("A Super Admin already exists. Add more people inside the app.");

let result = await admin.auth.admin.generateLink({ type: "invite", email });
let type = "invite";
if (result.error) {
  type = "recovery";
  result = await admin.auth.admin.generateLink({ type, email });
}
if (result.error) stop(result.error.message);
await ok(admin.rpc("bootstrap_admin", { p_user: result.data.user.id }), "Could not grant the role");

const app = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
console.log(`\nSuper Admin created: ${email}\nStart the app, then open this link once to choose a password:\n\n${app}/auth/confirm?type=${type}&token_hash=${result.data.properties.hashed_token}\n`);
