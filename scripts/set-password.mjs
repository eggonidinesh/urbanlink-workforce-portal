// Lets you choose the password of a demo login. Development only. Started by SET-MY-PASSWORD.command.
import { createInterface } from "node:readline/promises";
import { admin, ok, stop } from "./client.mjs";

if (process.env.ALLOW_DEMO_DATA !== "yes") stop("This is only for the development database with demo data.");
const rl = createInterface({ input: process.stdin, output: process.stdout });
const email = ((await rl.question("Email (press Enter for dinesh.eggoni@example.com)\n> ")).trim() || "dinesh.eggoni@example.com").toLowerCase();
const [person] = await ok(admin.from("profiles").select("id").eq("email", email), "Could not read the database");
if (!person) stop(`There is no login for ${email}.`);
let password = "";
while (password.length < 8) {
  password = (await rl.question("\nType a new password, at least 8 characters, then press Enter\n> ")).trim();
  if (password.length < 8) console.log("That is too short.");
}
rl.close();
await ok(admin.auth.admin.updateUserById(person.id, { password }), "Could not save the password");
console.log(`\nSaved. Sign in at http://localhost:3000 with ${email} and your new password.\n`);
