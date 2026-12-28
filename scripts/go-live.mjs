// Publishes the app on Vercel with the database in .env.local. Started by GO-LIVE.command.
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";

const vercel = (args, options = {}) =>
  spawnSync("npx", ["--yes", "vercel@latest", ...args], { encoding: "utf8", stdio: "inherit", ...options });
const stop = (message) => { console.error(`\nSTOPPED: ${message}\nTell Claude what this says.\n`); process.exit(1); };

// Only these leave this computer. The demo password and local settings stay here.
const NAMES = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "CRON_SECRET"];
for (const name of NAMES) if (!process.env[name]) stop(`${name} is missing. Open START-HERE.command first.`);

console.log(`
PUT THE WORKFORCE PORTAL ONLINE

  - Anyone with the link can open the sign-in page. Only people with a login get in.
  - It uses the same practice database as this Mac: ${process.env.NEXT_PUBLIC_SUPABASE_URL}
  - Your database keys are copied to YOUR Vercel account, nowhere else.
`);
const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = (await rl.question("Type yes and press Enter to go live\n> ")).trim().toLowerCase();
rl.close();
if (answer !== "yes") { console.log("\nCancelled. Nothing was published.\n"); process.exit(0); }

console.log("\n1/4  Signing in to Vercel. Your browser may open: sign up or sign in, then come back here.\n");
if (vercel(["whoami"], { stdio: "ignore" }).status !== 0 && vercel(["login"]).status !== 0) stop("Vercel sign-in did not finish.");

console.log("\n2/4  Creating the project...\n");
if (vercel(["link", "--yes"]).status !== 0 && vercel(["link"]).status !== 0) stop("The Vercel project could not be created.");

console.log("\n3/4  Saving the settings...");
for (const name of NAMES) {
  const type = name.startsWith("NEXT_PUBLIC_") ? "config" : "secret";
  // The value goes in through stdin, so it never shows on screen or in the command history.
  const r = vercel(["env", "add", name, "--environment", "production", "--type", type, "--force", "--yes"], { input: process.env[name], stdio: ["pipe", "pipe", "pipe"] });
  if (r.status !== 0) stop(`${name} could not be saved. ${(r.stderr ?? "").replaceAll(process.env[name], "(hidden)").trim().split("\n").at(-1)}`);
  console.log(`     ${name} saved`);
}

console.log("\n4/4  Publishing. This takes a minute or two...\n");
const deploy = vercel(["deploy", "--prod", "--yes"], { stdio: ["inherit", "pipe", "pipe"] });
const output = `${deploy.stdout ?? ""}\n${deploy.stderr ?? ""}`;
if (deploy.status !== 0) stop(`Publishing failed.\n${output.trim().split("\n").slice(-15).join("\n")}`);

// Several addresses are printed. Show the one that opens without a Vercel account.
const found = [...new Set(["https://urbanlink-workforce-portal.vercel.app", ...(output.match(/https:\/\/[a-z0-9-]+\.vercel\.app/g) ?? [])])];
const works = [];
for (let attempt = 0; attempt < 12 && !works.length; attempt++) {   // a new address can take a moment to answer
  if (attempt) await new Promise((resolve) => setTimeout(resolve, 5000));
  for (const url of found) {
    const page = await fetch(`${url}/login`).then(async (r) => (r.ok ? r.text() : "")).catch(() => "");
    if (page.includes("Sign in to Workforce Portal")) works.push(url);
  }
}
const best = works.sort((a, b) => a.length - b.length)[0];
if (!best) stop(`It was published, but the public address could not be confirmed. Addresses: ${found.join(", ")}`);
console.log(`\n====================================================\n\n  YOUR APP IS LIVE:\n\n  ${best}\n\n====================================================\n`);
