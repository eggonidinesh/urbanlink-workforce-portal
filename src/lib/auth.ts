import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Permission } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";

export type Me = {
  user_id: string;
  email: string;
  employee_id: string | null;
  name: string;
  role: string | null;
  permissions: Permission[];
  unread: number;
  company_name: string;
  logo_path: string | null;
  time_zone: string;
  setup_done: boolean;
};

/** The signed-in person, or null. Looked up once per request. */
export const getMe = cache(async (): Promise<Me | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return null;
  const { data, error } = await supabase.rpc("me");
  if (error) throw new Error(`Could not load your account: ${error.message}`);
  return data as Me | null;
});

export const can = (me: Me, ...anyOf: Permission[]) =>
  anyOf.some((p) => me.permissions.includes(p));

/** For pages: requires a login and, optionally, any one of the permissions. */
export async function requireMe(...anyOf: Permission[]): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/login?reason=inactive");
  if (anyOf.length && !can(me, ...anyOf)) redirect("/no-access");
  return me;
}

/** For server actions and API routes: throws instead of redirecting. */
export async function assertMe(...anyOf: Permission[]): Promise<Me> {
  const me = await getMe();
  if (!me) throw new UserError("Your session has ended. Sign in again.");
  if (anyOf.length && !can(me, ...anyOf)) {
    throw new UserError("You don't have permission to do this.");
  }
  return me;
}

/** An error whose message is safe and useful to show to the user. */
export class UserError extends Error {}
