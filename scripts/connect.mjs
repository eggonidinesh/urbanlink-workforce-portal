// Asks for the Supabase keys, checks them and writes .env.local. Started by START-HERE.command.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { createClient } from "@supabase/supabase-js";

const FILE = ".env.local";
const current = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
if (/^NEXT_PUBLIC_SUPABASE_URL=\S+/m.test(current)) process.exit(0);

const rl = createInterface({ input: process.stdin, output: process.stdout });
async function ask(question, test, hint) {
  for (;;) {
    const value = (await rl.question(`${question}\n> `)).trim().replace(/^["']|["']$/g, "");
    if (test.test(value)) return value;
    console.log(`\nThat doesn't look right. ${hint}\n`);
  }
}

console.log(`
CONNECT YOUR DATABASE
Have your Supabase project open in the browser. Copy the publishable key
and the secret key from Project Settings > API Keys. They are saved only on this computer, in .env.local. Don't paste them in a chat.
`);
const saved = existsSync("supabase/project-url.txt") ? readFileSync("supabase/project-url.txt", "utf8").trim() : "";
if (saved) console.log(`Project: ${saved}\n`);
let env;
for (;;) {
  const url = saved || (await ask("Project URL", /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/, "It looks like https://abcdefgh.supabase.co")).replace(/\/$/, "");
  const publishable = await ask("Paste the PUBLISHABLE key, then press Enter", /^(sb_publishable_|eyJ)\S+$/, "It starts with sb_publishable_");
  const secret = await ask("\nPaste the SECRET key, then press Enter", /^(sb_secret_|eyJ)\S+$/, "It starts with sb_secret_");
  console.log("\nChecking...");
  const { error } = await createClient(url, secret, { auth: { persistSession: false } }).from("company_settings").select("id").single();
  if (!error) { env = { url, publishable, secret }; break; }
  if (/schema cache|does not exist|find the table/i.test(error.message)) {
    console.log("\nThe keys work, but the tables aren't there yet.\nIn Supabase, open SQL Editor, paste everything from supabase/setup.sql and press Run.");
    await rl.question("Press Enter when that is done, then enter the keys again. ");
  } else console.log(`\nCould not connect: ${error.message}\nCheck the keys and try again.\n`);
}
const demo = /^1/.test(await ask("\nConnected. What should the database start with?\n  1  Invented demo people and timesheets, to try the app\n  2  Nothing, to set up your real company", /^[12]$/, "Type 1 or 2."));
const DRAFT = ".env.setup.local"; // becomes .env.local only if everything works
writeFileSync(DRAFT, `NEXT_PUBLIC_SUPABASE_URL=${env.url}
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${env.publishable}
SUPABASE_SECRET_KEY=${env.secret}
CRON_SECRET=${randomBytes(24).toString("hex")}
APP_URL=http://localhost:3000
${demo ? `ALLOW_DEMO_DATA=yes\nDEMO_PASSWORD=demo-${randomBytes(5).toString("hex")}\n` : ""}`, { mode: 0o600 });
const email = demo ? "" : await ask("\nYour email, for the first Super Admin", /^\S+@\S+\.\S+$/, "Enter an email address.");
rl.close();
const result = spawnSync(process.execPath, [`--env-file=${DRAFT}`, ...(demo ? ["scripts/seed-demo.mjs"] : ["scripts/create-admin.mjs", email])], { stdio: "inherit" });
if (result.status === 0) renameSync(DRAFT, FILE);
else rmSync(DRAFT, { force: true });
process.exit(result.status ?? 1);
