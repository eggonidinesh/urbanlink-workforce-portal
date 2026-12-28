import { createClient } from "@supabase/supabase-js";

export const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;

export function stop(message) {
  console.error(`\nSTOPPED: ${message}\n`);
  process.exit(1);
}
if (!url || !publishable || !secret) {
  stop("Fill in the three Supabase values in .env.local first. See \"Set up Supabase\" in README.md.");
}
const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const admin = createClient(url, secret, options);
export const visitor = () => createClient(url, publishable, options);

export async function ok(query, what) {
  const { data, error } = await query;
  if (error) {
    stop(`${what}: ${error.message}${/find the table|schema cache|find the function/i.test(error.message) ? "\nThe database tables are missing. Run supabase/setup.sql in the Supabase SQL Editor first." : ""}`);
  }
  return data;
}
